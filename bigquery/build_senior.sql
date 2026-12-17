-- Quietly: senior layer on top of build.sql (run build.sql first). Re-runnable.
-- Adds: LTV forecast with a range, a metric tree with the dollar value of each lever,
-- decisions with expected impact, and experiment power (MDE).
-- Simulated data (Quietly v3, Jun 1 – Nov 22 2026). Not real users.

-- ───────────────────────── LTV forecast ─────────────────────────
-- Retention-based projection by plan, not curve fitting (the observed curve thins out fast:
-- only 40-66 subscribers are left past day 112, and plan mix shifts with age).
-- For each plan: cycle length L (7/28/30/84/365 days), renewal price, first-cycle value
-- (first charge + trial conversion + upsell - refunds), q1 = share that renews once,
-- q = share that renews again after that (pooled over later cycles). All estimated only on
-- subscriptions old enough to have had the chance.
-- LTV_plan(d) = first value + price * q1 * (1 - q^n) / (1 - q), n = renewals due by day d.
-- Range: q1 and q at the ends of their 95% binomial intervals. Channel LTV = plan mix x plan LTV,
-- at today's mix (Oct-Nov cohorts) and, for comparison, the Jun-Aug mix before the annual trial.
-- Annual plans renew on day 365+, outside this 364-day window: their year-2 renewal is not counted.
-- Backtest: the model sits next to the observed curve where both exist.
CREATE OR REPLACE TABLE quietly.mart_ltv_plan_params AS
WITH len AS (
  SELECT * FROM UNNEST([
    STRUCT('1w' AS plan, 7 AS cycle_days), STRUCT('4w', 28), STRUCT('4w_back', 28),
    STRUCT('month', 30), STRUCT('12w', 84), STRUCT('year', 365)])),
sub AS (
  SELECT s.subscription_id, s.plan, s.age_days, l.cycle_days,
         1 + COALESCE(r.renewals, 0) AS periods_paid
  FROM quietly.mart_subscriptions s
  JOIN len l ON l.plan = s.plan
  LEFT JOIN (SELECT subscription_id, COUNT(*) AS renewals FROM quietly.stg_events
             WHERE event = 'subscription_renewed' GROUP BY 1) r ON r.subscription_id = s.subscription_id),
ks AS (SELECT k FROM UNNEST(GENERATE_ARRAY(1, 60)) AS k),
-- at cycle k: who was paying in period k and was old enough to renew into k+1
risk AS (
  SELECT s.plan, k.k,
         COUNTIF(s.periods_paid >= k.k) AS at_risk,
         COUNTIF(s.periods_paid >= k.k + 1) AS renewed
  FROM sub s JOIN ks k ON s.age_days >= s.cycle_days * k.k + 3
  GROUP BY 1, 2),
q AS (
  SELECT plan,
         SAFE_DIVIDE(SUM(IF(k = 1, renewed, 0)), SUM(IF(k = 1, at_risk, 0))) AS q1,
         SUM(IF(k = 1, at_risk, 0)) AS n1,
         SAFE_DIVIDE(SUM(IF(k >= 2, renewed, 0)), SUM(IF(k >= 2, at_risk, 0))) AS q,
         SUM(IF(k >= 2, at_risk, 0)) AS n
  FROM risk GROUP BY 1),
price AS (
  SELECT s.plan, AVG(f.usd) AS price
  FROM quietly.fct_money f JOIN quietly.stg_subscriptions s USING (subscription_id)
  WHERE f.event = 'subscription_renewed' GROUP BY 1),
firstv AS (
  SELECT s.plan, AVG(COALESCE(m.v, 0)) AS first_value
  FROM sub s
  LEFT JOIN (SELECT f.subscription_id, SUM(f.usd) AS v
             FROM quietly.fct_money f JOIN sub s2 USING (subscription_id)
             WHERE f.day_since_start < s2.cycle_days GROUP BY 1) m USING (subscription_id)
  WHERE s.age_days >= LEAST(s.cycle_days, 14)
  GROUP BY 1)
SELECT l.plan, l.cycle_days, ROUND(fv.first_value, 2) AS first_value, ROUND(COALESCE(p.price, 0), 2) AS renewal_price,
       ROUND(COALESCE(q.q1, 0), 3) AS q1, COALESCE(q.n1, 0) AS n1,
       ROUND(IF(q.n1 > 0, GREATEST(q.q1 - 1.96 * SQRT(q.q1 * (1 - q.q1) / q.n1), 0), 0), 3) AS q1_low,
       ROUND(IF(q.n1 > 0, LEAST(q.q1 + 1.96 * SQRT(q.q1 * (1 - q.q1) / q.n1), 0.99), 0), 3) AS q1_high,
       ROUND(COALESCE(q.q, 0), 3) AS q, COALESCE(q.n, 0) AS n,
       ROUND(IF(q.n > 0, GREATEST(q.q - 1.96 * SQRT(q.q * (1 - q.q) / q.n), 0), 0), 3) AS q_low,
       ROUND(IF(q.n > 0, LEAST(q.q + 1.96 * SQRT(q.q * (1 - q.q) / q.n), 0.95), 0), 3) AS q_high
FROM len l
JOIN firstv fv USING (plan)
LEFT JOIN price p USING (plan)
LEFT JOIN q USING (plan);

CREATE OR REPLACE TABLE quietly.mart_ltv_forecast AS
WITH days AS (SELECT d AS day FROM UNNEST(GENERATE_ARRAY(0, 364, 7)) AS d),
pl AS (
  SELECT p.*, d.day, DIV(d.day, p.cycle_days) AS n_due FROM quietly.mart_ltv_plan_params p CROSS JOIN days d),
plan_ltv AS (
  SELECT plan, day,
         first_value + renewal_price * q1 * IF(q >= 1, n_due, SAFE_DIVIDE(1 - POW(q, n_due), 1 - q)) AS base,
         first_value + renewal_price * q1_low * IF(q_low >= 1, n_due, SAFE_DIVIDE(1 - POW(q_low, n_due), 1 - q_low)) AS low,
         first_value + renewal_price * q1_high * IF(q_high >= 1, n_due, SAFE_DIVIDE(1 - POW(q_high, n_due), 1 - q_high)) AS high
  FROM pl),
-- plan mix today (Oct-Nov cohorts, after the annual trial went live in September)
-- and before it (Jun-Aug cohorts), per channel
mix AS (
  SELECT channel, plan, COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY channel) AS share
  FROM quietly.mart_subscriptions WHERE cohort_month >= '2026-10' GROUP BY 1, 2),
mix_old AS (
  SELECT channel, plan, COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY channel) AS share
  FROM quietly.mart_subscriptions WHERE cohort_month <= '2026-08' GROUP BY 1, 2),
ch AS (
  SELECT m.channel, p.day, SUM(m.share * p.base) AS base, SUM(m.share * p.low) AS low, SUM(m.share * p.high) AS high
  FROM mix m JOIN plan_ltv p USING (plan) GROUP BY 1, 2),
ch_old AS (
  SELECT m.channel, p.day, SUM(m.share * p.base) AS base_old
  FROM mix_old m JOIN plan_ltv p USING (plan) GROUP BY 1, 2),
-- after the fix: plan mix of the hybrid paywall arm in the Nov 23 - Dec 7 follow-up test
-- (scripts/analyse_dec.py; one mix for all channels, the test is too small to split)
mix_hybrid AS (
  SELECT * FROM UNNEST([STRUCT('4w' AS plan, 0.483 AS share), STRUCT('year', 0.293), STRUCT('12w', 0.086),
                        STRUCT('1w', 0.069), STRUCT('4w_back', 0.069)])),
ch_hybrid AS (
  SELECT p.day, SUM(m.share * p.base) AS base_hybrid
  FROM mix_hybrid m JOIN plan_ltv p USING (plan) GROUP BY 1),
-- backtest: the same plan model, but weighted by the plan mix of subscribers old enough to be in the
-- observed curve at that day (young annual-trial subscribers drop out of the observed curve first)
mix_aged AS (
  SELECT s.channel, d.day, s.plan, COUNT(*) AS n
  FROM quietly.mart_subscriptions s JOIN days d ON s.age_days >= d.day
  GROUP BY 1, 2, 3),
bt AS (
  SELECT m.channel, m.day, SUM(m.n * p.base) / SUM(m.n) AS model_same_mix
  FROM mix_aged m JOIN plan_ltv p ON p.plan = m.plan AND p.day = m.day
  GROUP BY 1, 2)
SELECT c.channel, c.day, u.cac,
       ROUND(o.ltv, 2) AS ltv_observed,
       ROUND(IF(o.ltv IS NULL, NULL, bt.model_same_mix), 2) AS ltv_model_same_mix,
       ROUND(c.base, 2) AS ltv_base, ROUND(c.low, 2) AS ltv_low, ROUND(c.high, 2) AS ltv_high,
       ROUND(co.base_old, 2) AS ltv_base_jun_aug_mix,
       ROUND(hy.base_hybrid, 2) AS ltv_base_after_fix
FROM ch c
LEFT JOIN ch_old co ON co.channel = c.channel AND co.day = c.day
LEFT JOIN ch_hybrid hy ON hy.day = c.day
LEFT JOIN quietly.mart_ltv_curve o ON o.channel = c.channel AND o.day = c.day
LEFT JOIN bt ON bt.channel = c.channel AND bt.day = c.day
LEFT JOIN quietly.mart_unit_economics u ON u.channel = c.channel;

-- one row per channel: forecast at 6 and 12 months, payback, and the backtest error
CREATE OR REPLACE TABLE quietly.mart_ltv_forecast_summary AS
WITH last_obs AS (
  SELECT channel, MAX(day) AS d FROM quietly.mart_ltv_forecast WHERE ltv_observed IS NOT NULL GROUP BY 1),
bt AS (
  SELECT f.channel, f.day AS days_observed, f.ltv_observed, f.ltv_model_same_mix AS model_at_last
  FROM quietly.mart_ltv_forecast f JOIN last_obs l ON l.channel = f.channel AND l.d = f.day)
SELECT f.channel,
       ANY_VALUE(f.cac) AS cac,
       ANY_VALUE(bt.days_observed) AS days_observed,
       ANY_VALUE(bt.ltv_observed) AS ltv_observed_last,
       ANY_VALUE(bt.model_at_last) AS model_at_last,
       ROUND(100 * SAFE_DIVIDE(ANY_VALUE(bt.model_at_last) - ANY_VALUE(bt.ltv_observed), ANY_VALUE(bt.ltv_observed)), 1) AS backtest_error_pct,
       MAX(IF(f.day = 182, f.ltv_low, NULL)) AS ltv_182_low,
       MAX(IF(f.day = 182, f.ltv_base, NULL)) AS ltv_182_base,
       MAX(IF(f.day = 182, f.ltv_high, NULL)) AS ltv_182_high,
       MAX(IF(f.day = 364, f.ltv_low, NULL)) AS ltv_364_low,
       MAX(IF(f.day = 364, f.ltv_base, NULL)) AS ltv_364_base,
       MAX(IF(f.day = 364, f.ltv_high, NULL)) AS ltv_364_high,
       MAX(IF(f.day = 364, f.ltv_base_jun_aug_mix, NULL)) AS ltv_364_base_jun_aug_mix,
       MAX(IF(f.day = 364, f.ltv_base_after_fix, NULL)) AS ltv_364_after_fix,
       ROUND(SAFE_DIVIDE(MAX(IF(f.day = 364, f.ltv_base_after_fix, NULL)), ANY_VALUE(f.cac)), 2) AS ltv364_to_cac_after_fix,
       MIN(IF(f.ltv_base_after_fix >= f.cac, f.day, NULL)) AS payback_day_after_fix,
       ROUND(SAFE_DIVIDE(MAX(IF(f.day = 364, f.ltv_base, NULL)), ANY_VALUE(f.cac)), 2) AS ltv364_to_cac,
       MIN(IF(f.ltv_base >= f.cac, f.day, NULL)) AS payback_day_base,
       MIN(IF(f.ltv_low >= f.cac, f.day, NULL)) AS payback_day_pessimistic
FROM quietly.mart_ltv_forecast f JOIN bt USING (channel)
GROUP BY f.channel;

-- ───────────────────────── metric tree and levers ─────────────────────────
-- North star: net revenue per 1,000 visitors, valued at 90-day LTV.
-- Tree: visitors x quiz start x email x paywall reach x checkout x payment success = subscribers;
--       subscribers x LTV 90 = net revenue. Each lever: what +1 point (or -1 point for refunds)
--       is worth per month at the current run rate, holding everything else fixed.
CREATE OR REPLACE TABLE quietly.mart_levers AS
WITH f AS (
  SELECT SUM(visitors) AS v, SUM(quiz_starts) AS q, SUM(emails) AS e, SUM(paywall_viewers) AS p,
         SUM(checkouts) AS c, SUM(subscriptions) AS s,
         DATE_DIFF(MAX(date), MIN(date), DAY) + 1 AS days
  FROM quietly.mart_funnel_daily),
l AS (
  SELECT AVG(IF(age_days >= 90, ltv_d90, NULL)) AS ltv90,
         AVG(IF(age_days >= 90 AND renewed_p2 = 1, ltv_d90 - first_charge, NULL)) AS renew_value,
         SAFE_DIVIDE(SUM(renewed_p2), SUM(eligible_p2)) AS p2,
         SAFE_DIVIDE(COUNTIF(status = 'refunded'), COUNT(*)) AS refund_rate,
         AVG(first_charge) AS first_charge
  FROM quietly.mart_subscriptions),
base AS (
  SELECT f.*, l.*, 30 * f.v / f.days AS v_month, 30 * f.s / f.days AS s_month,
         30 * f.s / f.days * l.ltv90 AS rev_month
  FROM f CROSS JOIN l),
lever_rows AS (
  SELECT 1 AS ord, 'Quiz start rate' AS lever, 'Acquisition funnel' AS stage, q / v AS current_rate, rev_month * 0.01 / (q / v) AS usd_per_point FROM base UNION ALL
  SELECT 2, 'Email rate', 'Acquisition funnel', e / q, rev_month * 0.01 / (e / q) FROM base UNION ALL
  SELECT 3, 'Paywall reach', 'Acquisition funnel', p / e, rev_month * 0.01 / (p / e) FROM base UNION ALL
  SELECT 4, 'Checkout rate', 'Monetisation', c / p, rev_month * 0.01 / (c / p) FROM base UNION ALL
  SELECT 5, 'Payment success', 'Monetisation', s / c, rev_month * 0.01 / (s / c) FROM base UNION ALL
  SELECT 6, 'Renewal into period 2', 'Retention', p2, s_month * 0.01 * renew_value FROM base UNION ALL
  SELECT 7, 'Refund rate (1 point lower)', 'Revenue quality', refund_rate, s_month * 0.01 * first_charge FROM base)
SELECT r.ord, r.lever, r.stage, ROUND(r.current_rate, 4) AS current_rate,
       ROUND(r.usd_per_point, 0) AS usd_per_month_per_point,
       ROUND(b.rev_month, 0) AS net_revenue_month, ROUND(b.v_month, 0) AS visitors_month,
       ROUND(b.s_month, 1) AS subscribers_month, ROUND(b.ltv90, 2) AS ltv90,
       ROUND(1000 * b.s / b.v * b.ltv90, 2) AS north_star_rev_per_1000_visitors
FROM lever_rows r CROSS JOIN base b;

-- ───────────────────────── experiment power ─────────────────────────
-- Minimum detectable effect at 80% power, alpha 0.05 two-sided, for the sample each test had,
-- and how many weeks the paywall-model test would need to detect the lift it observed.
CREATE OR REPLACE TABLE quietly.mart_test_power AS
WITH t AS (
  SELECT test, metric_label, n_c, n_t, metric_control_pct / 100 AS p, metric_lift_pct, metric_p,
         DATE_DIFF(end_date, start_date, DAY) + 1 AS days
  FROM quietly.mart_experiments)
SELECT test, metric_label, n_c + n_t AS n_total, metric_lift_pct,
       ROUND(100 * 2.8 * SQRT(2 * p * (1 - p) / ((n_c + n_t) / 2)) / p, 1) AS mde_relative_pct,
       ROUND(metric_p, 4) AS metric_p,
       -- n per arm for the observed lift: (1.96 + 0.84)^2 * 2 p (1-p) / delta^2
       CAST(CEIL(7.84 * 2 * p * (1 - p) / POW(p * metric_lift_pct / 100, 2)) AS INT64) AS n_per_arm_for_observed_lift,
       ROUND(CEIL(7.84 * 2 * p * (1 - p) / POW(p * metric_lift_pct / 100, 2)) * 2 / ((n_c + n_t) / days) / 7, 1) AS weeks_needed_at_this_traffic,
       CASE WHEN metric_p < 0.05 THEN 'Powered: result stands'
            WHEN ABS(metric_lift_pct) < 100 * 2.8 * SQRT(2 * p * (1 - p) / ((n_c + n_t) / 2)) / p THEN 'Underpowered: observed lift is below MDE'
            ELSE 'Not significant' END AS verdict
FROM t;

-- ───────────────────────── follow-up test (Nov 23 - Dec 7) ─────────────────────────
-- Annual trial (shipped in October) vs hybrid paywall (4-week plan as default, annual trial next to it).
-- Read-out from scripts/analyse_dec.py on data/v3_dec (simulated); unit = paywall viewer.
-- value_12m = expected 12-month revenue from the plan model above (0 if no purchase).
CREATE OR REPLACE TABLE quietly.mart_followup AS
SELECT * FROM UNNEST([
  STRUCT(1 AS ord, 'Subscribed (incl. $0 trial starts)' AS metric, 'share' AS unit, 0.156 AS control, 0.1176 AS treatment, -24.6 AS lift_pct, -52.0 AS ci_low_pct, 2.8 AS ci_high_pct, 0.078 AS p),
  STRUCT(2, 'Cash in first 9 days per viewer', 'usd', 4.13, 3.08, -25.5, -67.0, 16.1, 0.230),
  STRUCT(3, 'Expected 12-month revenue per viewer (decision metric)', 'usd', 6.55, 9.16, 40.0, -3.5, 83.5, 0.071),
  STRUCT(4, '12-month LTV per subscriber', 'usd', 41.96, 77.90, 85.6, NULL, NULL, NULL),
  STRUCT(5, 'Annual-trial share of new subscribers', 'share', 0.641, 0.293, -54.3, NULL, NULL, NULL)]);

-- ───────────────────────── decisions ─────────────────────────
-- Each row: a decision the data supports, its monthly impact in $ at the simulated run rate (row 0: 12-month
-- value of one month's subscribers), the risk,
-- and the guardrail metric that would stop it.
CREATE OR REPLACE TABLE quietly.mart_decisions AS
WITH ch AS (
  SELECT channel, SUM(spend) AS spend, SUM(subscriptions) AS subs,
         DATE_DIFF(MAX(date), MIN(date), DAY) + 1 AS days
  FROM quietly.mart_channel_daily GROUP BY 1),
u AS (SELECT channel, cac, ltv_d90 FROM quietly.mart_unit_economics),
lv AS (SELECT * FROM quietly.mart_levers),
shift AS (
  SELECT 0.2 * 30 * g.spend / g.days AS moved,
         0.2 * 30 * g.spend / g.days / ut.cac * ut.ltv_d90 - 0.2 * 30 * g.spend / g.days / ug.cac * ug.ltv_d90 AS gain
  FROM ch g JOIN u ug ON ug.channel = 'google'
  JOIN u ut ON ut.channel = 'tiktok'
  WHERE g.channel = 'google'),
act AS (
  SELECT (MAX(IF(activated_72h = 'yes', p2, NULL)) - MAX(IF(activated_72h = 'no', p2, NULL))) AS gap
  FROM (SELECT activated_72h, SAFE_DIVIDE(SUM(renewed_p2), SUM(eligible_p2)) AS p2 FROM quietly.mart_subscriptions GROUP BY 1)),
ren AS (SELECT usd_per_month_per_point FROM lv WHERE lever = 'Renewal into period 2'),
pw AS (SELECT usd_per_month_per_point FROM lv WHERE lever = 'Paywall reach'),
quiz AS (SELECT metric_lift_pct FROM quietly.mart_experiments WHERE test = 'quiz-length'),
pm AS (SELECT weeks_needed_at_this_traffic AS w FROM quietly.mart_test_power WHERE test = 'paywall-model'),
mixgap AS (
  SELECT SUM(c.subs * (f.ltv_364_base_jun_aug_mix - f.ltv_364_base)) / SUM(c.subs) AS gap,
         SUM(c.subs * f.ltv_364_base) / SUM(c.subs) AS now_ltv,
         SUM(c.subs * f.ltv_364_base_jun_aug_mix) / SUM(c.subs) AS old_ltv
  FROM quietly.mart_ltv_forecast_summary f JOIN ch c USING (channel)),
share AS (
  SELECT AVG(IF(plan = 'year', 1, 0)) AS s FROM quietly.mart_subscriptions WHERE cohort_month >= '2026-10')
SELECT 0 AS ord, 'Done: annual trial replaced by a hybrid paywall (4-week default, annual next to it)' AS decision,
       FORMAT('The 12-month model showed the annual trial (%d%% of new subscribers since October) cut 12-month LTV to $%d vs $%d before. Follow-up test Nov 23 - Dec 7, ~1,000 paywall viewers: expected 12-month revenue per viewer +40%% [-4%%, +84%%], p = 0.07. LTV per subscriber $42 -> $78. Shipped with a 10%% holdout. Figure = extra 12-month revenue per month of paywall viewers.',
              CAST(ROUND(100 * share.s) AS INT64), CAST(ROUND(mixgap.now_ltv) AS INT64), CAST(ROUND(mixgap.old_ltv) AS INT64)) AS evidence,
       ROUND((SELECT treatment - control FROM quietly.mart_followup WHERE ord = 3) * 993 / 15 * 30, 0) AS usd_per_month,
       'The interval still includes zero: subscriptions (counting $0 trials) dropped, so the result rests on the plan model' AS risk,
       'Holdout: 30-day revenue per paywall viewer in January; roll back if the hybrid arm is lower' AS guardrail
FROM mixgap CROSS JOIN share UNION ALL
SELECT 1 AS ord, 'Move 20% of Google budget to TikTok' AS decision,
       FORMAT('TikTok CAC $43 vs Google $57, similar 90-day LTV; payback 64 vs 125 days. Moves ~$%d a month.', CAST(shift.moved AS INT64)) AS evidence,
       ROUND(shift.gain, 0) AS usd_per_month,
       'TikTok saturates: CAC rises as spend grows' AS risk,
       'TikTok weekly CAC; stop if above $50 for 2 weeks' AS guardrail
FROM shift UNION ALL
SELECT 2, 'Lifecycle emails to get coaching started in 72 h',
       FORMAT('Activated subscribers renew into period 2 at +%d points (correlation). +10 points of activation x gap x value of renewal.', CAST(ROUND(100 * act.gap) AS INT64)),
       ROUND(0.10 * 100 * act.gap * ren.usd_per_month_per_point, 0),
       'Upper bound: the gap is partly selection, not cause',
       '5% holdout; renewal into period 2 in holdout vs treated'
FROM act CROSS JOIN ren UNION ALL
SELECT 3, 'Keep the short quiz (do not ship the long one)',
       FORMAT('Long quiz cut paywall reach by %s%% (p = 0.007). Revenue protected, not added.', CAST(quiz.metric_lift_pct AS STRING)),
       ROUND(ABS(quiz.metric_lift_pct) * pw.usd_per_month_per_point * 0.01 * 100 * (SELECT current_rate FROM lv WHERE lever = 'Paywall reach'), 0),
       'None: this is the status quo',
       'Paywall reach after commitment'
FROM quiz CROSS JOIN pw UNION ALL
SELECT 4, 'Change the primary metric of paywall tests to revenue per viewer',
       FORMAT('The September test was judged on subscriptions, which count $0 annual-trial starts. +16.8%% (p = 0.19) would have needed ~%s weeks to confirm, and it was the wrong metric anyway.', CAST(pm.w AS STRING)),
       NULL,
       'Revenue metrics are noisier: tests need 2-3x the sample',
       'Pre-register revenue per viewer (30 days) as primary, subscriptions as secondary'
FROM pm UNION ALL
SELECT 5, 'Alert on missing events, not only on drops',
       'Sep 22-24 Android paywall event was not sent; September Android conversion read 13.5% instead of 12.4%.',
       NULL,
       'Alert fatigue if thresholds are too tight',
       'Alert precision: share of alerts that were real';
