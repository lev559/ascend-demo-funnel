-- Quietly: BigQuery model for the Looker Studio dashboard.
-- Raw tables (uploaded once): quietly_raw.events, quietly_raw.ad_spend, quietly_raw.profiles.
-- Run this whole script in the BigQuery console (dataset `quietly` must exist). Re-runnable.
-- Layers: stg_* = cleaned views, fct_* = facts, mart_* = one table per dashboard page.
-- Simulated data (Quietly v3, Jun 1 – Nov 22 2026). Not real users.

-- ───────────────────────── staging ─────────────────────────
CREATE OR REPLACE VIEW quietly.stg_events AS
SELECT ts, DATE(ts) AS event_date, event, device_id, user_id, platform,
       COALESCE(channel, 'organic') AS channel, angle, os, country,
       experiment_name, experiment_variant, revenue, amount, plan, mode, period,
       trial, subscription_id, paywall_model, intro
FROM quietly_raw.events;

CREATE OR REPLACE VIEW quietly.stg_subscriptions AS
SELECT subscription_id, device_id, user_id, ts AS started_at, DATE(ts) AS start_date,
       FORMAT_DATE('%Y-%m', DATE(ts)) AS cohort_month, channel, angle, os, country,
       plan, trial, intro, paywall_model, revenue AS first_charge
FROM quietly.stg_events
WHERE event = 'subscription_started';

-- every money movement, signed, tied to its subscription (one subscription per device in this product)
CREATE OR REPLACE TABLE quietly.fct_money AS
SELECT s.subscription_id, s.channel, e.ts, e.event,
       DATE_DIFF(DATE(e.ts), s.start_date, DAY) AS day_since_start,
       CASE WHEN e.event = 'refund_issued' THEN -e.amount ELSE e.revenue END AS usd
FROM quietly.stg_subscriptions s
JOIN quietly.stg_events e ON e.device_id = s.device_id AND e.ts >= s.started_at
WHERE e.event IN ('subscription_started', 'trial_converted', 'subscription_renewed', 'upsell_purchased', 'refund_issued');

-- ───────────────────────── page 1–2: overview, funnel ─────────────────────────
CREATE OR REPLACE TABLE quietly.mart_funnel_daily AS
SELECT event_date AS date, channel, os, country, angle,
       COUNT(DISTINCT IF(event = 'landing_viewed', device_id, NULL))   AS visitors,
       COUNT(DISTINCT IF(event = 'quiz_started', device_id, NULL))     AS quiz_starts,
       COUNT(DISTINCT IF(event = 'email_submitted', device_id, NULL))  AS emails,
       COUNT(DISTINCT IF(event = 'paywall_viewed', device_id, NULL))   AS paywall_viewers,
       COUNT(DISTINCT IF(event = 'checkout_started', device_id, NULL)) AS checkouts,
       COUNTIF(event = 'subscription_started')                         AS subscriptions
FROM quietly.stg_events
WHERE platform IN ('web', 'server')
GROUP BY 1, 2, 3, 4, 5;

CREATE OR REPLACE TABLE quietly.mart_channel_daily AS
WITH f AS (
  SELECT event_date AS date, channel,
         COUNT(DISTINCT IF(event = 'landing_viewed', device_id, NULL)) AS visitors,
         COUNTIF(event = 'subscription_started') AS subscriptions
  FROM quietly.stg_events GROUP BY 1, 2),
m AS (
  SELECT DATE(ts) AS date, channel,
         SUM(IF(usd > 0, usd, 0)) AS gross_revenue, -SUM(IF(usd < 0, usd, 0)) AS refunds
  FROM quietly.fct_money GROUP BY 1, 2),
sp AS (SELECT date, channel, utm_campaign, spend_usd FROM quietly_raw.ad_spend),
sp_day AS (SELECT date, channel, SUM(spend_usd) AS spend FROM sp GROUP BY 1, 2)
SELECT f.date, f.channel, f.visitors, f.subscriptions,
       ROUND(COALESCE(m.gross_revenue, 0), 2) AS gross_revenue,
       ROUND(COALESCE(m.refunds, 0), 2) AS refunds,
       ROUND(COALESCE(m.gross_revenue, 0) - COALESCE(m.refunds, 0), 2) AS net_revenue,
       ROUND(COALESCE(sp_day.spend, 0), 2) AS spend
FROM f
LEFT JOIN m USING (date, channel)
LEFT JOIN sp_day USING (date, channel);

-- ───────────────────────── page 3–4: unit economics, retention ─────────────────────────
CREATE OR REPLACE TABLE quietly.mart_subscriptions AS
WITH data_end AS (SELECT MAX(event_date) AS d FROM quietly.stg_events),
money AS (
  SELECT subscription_id,
         SUM(usd) AS ltv_to_date,
         SUM(IF(day_since_start <= 30, usd, 0)) AS ltv_d30,
         SUM(IF(day_since_start <= 90, usd, 0)) AS ltv_d90,
         COUNTIF(event = 'subscription_renewed') AS renewals,
         LOGICAL_OR(event = 'refund_issued') AS refunded
  FROM quietly.fct_money GROUP BY 1),
behaviour AS (
  SELECT s.subscription_id,
         LOGICAL_OR(e.event IN ('coach_session_started', 'plan_step_completed', 'checkin_answered')
                    AND e.ts < TIMESTAMP_ADD(s.started_at, INTERVAL 72 HOUR)) AS activated_72h,
         LOGICAL_OR(e.event = 'subscription_renewed' AND e.period = 2) AS renewed_p2,
         LOGICAL_OR(e.event = 'subscription_ended') AS ended,
         COUNTIF(e.event = 'coach_session_started' AND e.ts < TIMESTAMP_ADD(s.started_at, INTERVAL 14 DAY)) AS sessions_14d
  FROM quietly.stg_subscriptions s
  JOIN quietly.stg_events e ON e.device_id = s.device_id AND e.ts >= s.started_at
  GROUP BY 1)
SELECT s.subscription_id, s.start_date, s.cohort_month, s.channel, s.angle, s.os, s.country,
       s.plan, s.trial, s.paywall_model, p.coach, p.reason, p.age_band,
       ROUND(s.first_charge, 2) AS first_charge,
       DATE_DIFF((SELECT d FROM data_end), s.start_date, DAY) AS age_days,
       ROUND(m.ltv_to_date, 2) AS ltv_to_date,
       ROUND(m.ltv_d30, 2) AS ltv_d30,
       ROUND(m.ltv_d90, 2) AS ltv_d90,
       m.renewals,
       IF(b.activated_72h, 'yes', 'no') AS activated_72h,
       b.sessions_14d,
       IF(DATE_DIFF((SELECT d FROM data_end), s.start_date, DAY) > 28, 1, 0) AS eligible_p2,
       IF(b.renewed_p2, 1, 0) AS renewed_p2,
       CASE WHEN m.refunded THEN 'refunded' WHEN b.ended THEN 'ended' ELSE 'active' END AS status
FROM quietly.stg_subscriptions s
JOIN money m USING (subscription_id)
JOIN behaviour b USING (subscription_id)
LEFT JOIN quietly_raw.profiles p ON p.user_id = s.user_id;

-- cumulative net revenue per subscriber by day since start, counting only subscribers
-- old enough to have reached that day (so young cohorts don't drag the curve down)
CREATE OR REPLACE TABLE quietly.mart_ltv_curve AS
WITH days AS (SELECT day FROM UNNEST(GENERATE_ARRAY(0, 180)) AS day),
subs AS (SELECT subscription_id, channel, age_days FROM quietly.mart_subscriptions),
cum AS (
  SELECT s.channel, d.day, s.subscription_id, COALESCE(SUM(f.usd), 0) AS cum_usd
  FROM subs s
  JOIN days d ON d.day <= s.age_days
  LEFT JOIN quietly.fct_money f ON f.subscription_id = s.subscription_id AND f.day_since_start <= d.day
  GROUP BY 1, 2, 3),
spend AS (SELECT channel, SUM(spend_usd) AS spend FROM quietly_raw.ad_spend GROUP BY 1),
n AS (SELECT channel, COUNT(*) AS subscribers FROM subs GROUP BY 1)
SELECT c.channel, c.day, COUNT(*) AS subscribers_at_day,
       ROUND(AVG(c.cum_usd), 2) AS ltv,
       ROUND(SAFE_DIVIDE(sp.spend, n.subscribers), 2) AS cac
FROM cum c JOIN n USING (channel) LEFT JOIN spend sp USING (channel)
GROUP BY c.channel, c.day, sp.spend, n.subscribers
HAVING COUNT(*) >= 30;   -- hide days where too few subscribers are left to average

-- one row per channel: the numbers the unit-economics table needs, payback precomputed
CREATE OR REPLACE TABLE quietly.mart_unit_economics AS
SELECT channel,
       ANY_VALUE(cac) AS cac,
       MAX(IF(day = 30, ltv, NULL)) AS ltv_d30,
       MAX(IF(day = 90, ltv, NULL)) AS ltv_d90,
       MAX(ltv) AS ltv_latest,
       MAX(day) AS days_observed,
       MIN(IF(ltv >= cac, day, NULL)) AS payback_day
FROM quietly.mart_ltv_curve
GROUP BY channel;

-- share of each start-month cohort still paying in period N (4-week plans; period 1 = first charge)
CREATE OR REPLACE TABLE quietly.mart_retention AS
WITH data_end AS (SELECT MAX(event_date) AS d FROM quietly.stg_events),
subs AS (
  SELECT subscription_id, cohort_month, channel, start_date, activated_72h
  FROM quietly.mart_subscriptions WHERE plan IN ('4w', '4w_back') AND NOT trial),
paid AS (
  SELECT subscription_id, 1 AS period FROM subs
  UNION ALL
  SELECT subscription_id, period FROM quietly.stg_events
  WHERE event = 'subscription_renewed' AND subscription_id IN (SELECT subscription_id FROM subs)),
periods AS (SELECT p AS period FROM UNNEST(GENERATE_ARRAY(1, 6)) AS p)
SELECT s.cohort_month, s.channel, s.activated_72h, pr.period,
       COUNT(*) AS eligible,
       COUNTIF(pd.subscription_id IS NOT NULL) AS paying
FROM subs s
CROSS JOIN periods pr
LEFT JOIN paid pd ON pd.subscription_id = s.subscription_id AND pd.period = pr.period
WHERE DATE_ADD(s.start_date, INTERVAL 28 * (pr.period - 1) DAY) <= (SELECT d FROM data_end)
GROUP BY 1, 2, 3, 4;

-- ───────────────────────── page 5: experiments ─────────────────────────
-- One row per test x arm. Primary metric per test is pre-registered (memo 1). p-values use a
-- normal approximation: Phi(z) via the Abramowitz–Stegun formula, since BigQuery has no erf().
CREATE OR REPLACE TABLE quietly.mart_experiments AS
WITH cfg AS (
  SELECT * FROM UNNEST([
    STRUCT('entry-mode' AS test, 'write' AS control, 'tap' AS treatment, DATE '2026-06-01' AS start_d, DATE '2026-06-29' AS end_d, 'situation_written' AS metric_event, 'Situation submitted' AS metric_label),
    STRUCT('quiz-length', 'short', 'long', DATE '2026-07-01', DATE '2026-07-29', 'paywall_viewed', 'Paywall reached'),
    STRUCT('chat-length', '2', '4', DATE '2026-08-03', DATE '2026-08-31', 'email_submitted', 'Email given'),
    STRUCT('paywall-model', 'weekly', 'annual_trial', DATE '2026-09-01', DATE '2026-10-13', 'subscription_started', 'Subscribed'),
    STRUCT('upsell-offer', 'single', 'bundle', DATE '2026-10-14', DATE '2026-11-18', 'upsell_purchased', 'Bought upsell')])),
exposure AS (
  SELECT c.test, e.device_id, e.experiment_variant AS arm, MIN(e.ts) AS exposed_at
  FROM quietly.stg_events e JOIN cfg c ON e.experiment_name = c.test
  WHERE e.event = '$experiment_started' AND DATE(e.ts) BETWEEN c.start_d AND c.end_d
  GROUP BY 1, 2, 3),
unit AS (
  SELECT x.test, x.arm, x.device_id,
         MAX(IF(e.event = c.metric_event, 1, 0)) AS converted,
         SUM(IF(e.event IN ('subscription_started', 'trial_converted', 'subscription_renewed', 'upsell_purchased')
                AND e.ts < TIMESTAMP_ADD(x.exposed_at, INTERVAL 30 DAY), e.revenue, 0)) AS rev_d30
  FROM exposure x JOIN cfg c USING (test)
  LEFT JOIN quietly.stg_events e ON e.device_id = x.device_id AND e.ts >= x.exposed_at
  GROUP BY 1, 2, 3),
arms AS (
  SELECT test, arm, COUNT(*) AS n, AVG(converted) AS rate, AVG(rev_d30) AS rpv, VARIANCE(rev_d30) AS rpv_var
  FROM unit GROUP BY 1, 2),
pairs AS (
  SELECT c.test, c.metric_label, c.start_d, c.end_d,
         a.n AS n_c, a.rate AS p_c, a.rpv AS rpv_c, a.rpv_var AS v_c,
         b.n AS n_t, b.rate AS p_t, b.rpv AS rpv_t, b.rpv_var AS v_t
  FROM cfg c
  JOIN arms a ON a.test = c.test AND a.arm = c.control
  JOIN arms b ON b.test = c.test AND b.arm = c.treatment),
stats AS (
  SELECT *,
         POW(n_c - (n_c + n_t) / 2, 2) / ((n_c + n_t) / 2) + POW(n_t - (n_c + n_t) / 2, 2) / ((n_c + n_t) / 2) AS srm_chi2,
         (p_t - p_c) / SQRT(((p_c * n_c + p_t * n_t) / (n_c + n_t)) * (1 - (p_c * n_c + p_t * n_t) / (n_c + n_t)) * (1 / n_c + 1 / n_t)) AS z_metric,
         SAFE_DIVIDE(rpv_t - rpv_c, SQRT(v_c / n_c + v_t / n_t)) AS z_rpv
  FROM pairs),
-- two-sided p from |z|: 2 * (1 - Phi(|z|)), Abramowitz–Stegun 26.2.17
p AS (
  SELECT *,
         ABS(z_metric) AS az1, SQRT(srm_chi2) AS az2, ABS(COALESCE(z_rpv, 0)) AS az3
  FROM stats),
tail AS (
  SELECT *,
         EXP(-az1 * az1 / 2) / SQRT(2 * ACOS(-1)) * (0.319381530 * (1 / (1 + 0.2316419 * az1)) - 0.356563782 * POW(1 / (1 + 0.2316419 * az1), 2) + 1.781477937 * POW(1 / (1 + 0.2316419 * az1), 3) - 1.821255978 * POW(1 / (1 + 0.2316419 * az1), 4) + 1.330274429 * POW(1 / (1 + 0.2316419 * az1), 5)) AS q1,
         EXP(-az2 * az2 / 2) / SQRT(2 * ACOS(-1)) * (0.319381530 * (1 / (1 + 0.2316419 * az2)) - 0.356563782 * POW(1 / (1 + 0.2316419 * az2), 2) + 1.781477937 * POW(1 / (1 + 0.2316419 * az2), 3) - 1.821255978 * POW(1 / (1 + 0.2316419 * az2), 4) + 1.330274429 * POW(1 / (1 + 0.2316419 * az2), 5)) AS q2,
         EXP(-az3 * az3 / 2) / SQRT(2 * ACOS(-1)) * (0.319381530 * (1 / (1 + 0.2316419 * az3)) - 0.356563782 * POW(1 / (1 + 0.2316419 * az3), 2) + 1.781477937 * POW(1 / (1 + 0.2316419 * az3), 3) - 1.821255978 * POW(1 / (1 + 0.2316419 * az3), 4) + 1.330274429 * POW(1 / (1 + 0.2316419 * az3), 5)) AS q3
  FROM p)
SELECT test, metric_label, start_d AS start_date, end_d AS end_date,
       n_c, n_t,
       ROUND(srm_chi2, 2) AS srm_chi2, ROUND(2 * q2, 3) AS srm_p,
       ROUND(100 * p_c, 1) AS metric_control_pct, ROUND(100 * p_t, 1) AS metric_treatment_pct,
       ROUND(100 * (p_t / p_c - 1), 1) AS metric_lift_pct, ROUND(2 * q1, 4) AS metric_p,
       ROUND(rpv_c, 3) AS rpv_control, ROUND(rpv_t, 3) AS rpv_treatment,
       ROUND(100 * SAFE_DIVIDE(rpv_t - rpv_c, rpv_c), 1) AS rpv_lift_pct, ROUND(2 * q3, 3) AS rpv_p
FROM tail;

-- ───────────────────────── page 6: monitoring ─────────────────────────
-- Daily health metrics against the mean of the same weekday over the previous 4 weeks.
-- Every day is present (calendar join), so a day with zero events is a 0, not a missing row (memo 5).
CREATE OR REPLACE TABLE quietly.mart_monitoring AS
WITH cal AS (
  SELECT d AS date FROM UNNEST(GENERATE_DATE_ARRAY(
    (SELECT MIN(event_date) FROM quietly.stg_events), (SELECT MAX(event_date) FROM quietly.stg_events))) AS d),
web AS (SELECT * FROM quietly.stg_events WHERE platform = 'web'),
raw AS (
  SELECT 'Paywall reach after commitment, Android' AS metric, event_date AS date,
         COUNT(DISTINCT IF(event = 'paywall_viewed', device_id, NULL)) AS num,
         COUNT(DISTINCT IF(event = 'commitment_signed', device_id, NULL)) AS den
  FROM web WHERE os = 'Android' GROUP BY 2
  UNION ALL
  SELECT 'Paywall reach after commitment, iOS', event_date,
         COUNT(DISTINCT IF(event = 'paywall_viewed', device_id, NULL)),
         COUNT(DISTINCT IF(event = 'commitment_signed', device_id, NULL))
  FROM web WHERE os = 'iOS' GROUP BY 2
  UNION ALL
  SELECT 'AI fallback rate', event_date, COUNTIF(mode = 'fallback'), COUNT(*)
  FROM web WHERE event IN ('coach_questions_generated', 'coach_message_shown', 'plan_generated') GROUP BY 2
  UNION ALL
  SELECT 'Quiz start rate', event_date,
         COUNT(DISTINCT IF(event = 'quiz_started', device_id, NULL)),
         COUNT(DISTINCT IF(event = 'landing_viewed', device_id, NULL))
  FROM web GROUP BY 2),
-- which direction is bad: a guardrail only alerts when it moves the wrong way
metrics AS (
  SELECT * FROM UNNEST([
    STRUCT('Paywall reach after commitment, Android' AS metric, -1 AS bad_direction),
    STRUCT('Paywall reach after commitment, iOS', -1),
    STRUCT('AI fallback rate', 1),
    STRUCT('Quiz start rate', -1)])),
filled AS (
  SELECT m.metric, m.bad_direction, c.date, COALESCE(r.num, 0) AS num, COALESCE(r.den, 0) AS den,
         SAFE_DIVIDE(COALESCE(r.num, 0), r.den) AS value
  FROM metrics m CROSS JOIN cal c LEFT JOIN raw r USING (metric, date)),
based AS (
  SELECT *,
         AVG(value) OVER (PARTITION BY metric, EXTRACT(DAYOFWEEK FROM date) ORDER BY date
                          ROWS BETWEEN 4 PRECEDING AND 1 PRECEDING) AS baseline,
         COUNT(value) OVER (PARTITION BY metric, EXTRACT(DAYOFWEEK FROM date) ORDER BY date
                            ROWS BETWEEN 4 PRECEDING AND 1 PRECEDING) AS weeks_of_history
  FROM filled),
incidents AS (
  SELECT * FROM UNNEST([
    STRUCT(DATE '2026-09-22' AS start_d, DATE '2026-09-24' AS end_d, 'Android paywall event missing (memo 5)' AS incident),
    STRUCT(DATE '2026-10-06', DATE '2026-10-07', 'AI model provider outage')]))
SELECT b.metric, b.date, b.num, b.den, ROUND(b.value, 4) AS value, ROUND(b.baseline, 4) AS baseline,
       -- flag: at least 3 weeks of history, enough volume, and more than 4 binomial standard errors
       -- away from baseline in the bad direction, so quiet days with few events don't fire
       IF(b.weeks_of_history >= 3 AND b.den >= 8
          AND b.bad_direction * (COALESCE(b.value, 0) - b.baseline) > 4 * SQRT(GREATEST(b.baseline * (1 - b.baseline), 0.01) / b.den),
          1, 0) AS alert,
       i.incident
FROM based b
LEFT JOIN incidents i ON b.date BETWEEN i.start_d AND i.end_d;
