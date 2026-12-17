"""Flat tables for the Looker Studio dashboard (via Google Sheets IMPORTDATA from the live site).

  python3 scripts/bi_export.py -> public/case/bi/{funnel_daily,channel_daily,subscriptions}.csv

Grains: funnel_daily = day x channel x os x country (unique devices per step, so sums across days
over-count returning devices slightly); channel_daily = day x channel with ad spend; subscriptions = one row each.
Simulated data (Quietly v3).
"""
import duckdb, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); os.chdir(ROOT)
c = duckdb.connect(); c.execute(open("analytics/sql/00_views.sql").read())
OUT = "public/case/bi"
MONEY = "('subscription_started','trial_converted','subscription_renewed','upsell_purchased')"

c.sql(f"""COPY (
  SELECT strftime(ts::date, '%Y-%m-%d') AS date, coalesce(channel, 'organic') AS channel, os, country,
    count(DISTINCT device) FILTER (WHERE event = 'landing_viewed')       AS visitors,
    count(DISTINCT device) FILTER (WHERE event = 'quiz_started')         AS quiz_starts,
    count(DISTINCT device) FILTER (WHERE event = 'email_submitted')      AS emails,
    count(DISTINCT device) FILTER (WHERE event = 'paywall_viewed')       AS paywall_viewers,
    count(DISTINCT device) FILTER (WHERE event = 'checkout_started')     AS checkouts,
    count(*)               FILTER (WHERE event = 'subscription_started') AS subscriptions
  FROM events GROUP BY ALL ORDER BY 1, 2, 3, 4
) TO '{OUT}/funnel_daily.csv' (HEADER)""")

c.sql(f"""COPY (
  WITH rev AS (
    SELECT ts::date AS d, coalesce(channel, 'organic') AS channel,
      count(DISTINCT device) FILTER (WHERE event = 'landing_viewed') AS visitors,
      count(*) FILTER (WHERE event = 'subscription_started') AS subscriptions,
      coalesce(sum(revenue) FILTER (WHERE event IN {MONEY}), 0) AS gross_revenue,
      coalesce(sum(amount) FILTER (WHERE event = 'refund_issued'), 0) AS refunds
    FROM events GROUP BY ALL),
  sp AS (SELECT date AS d, channel, sum(spend_usd) AS spend FROM ad_spend GROUP BY ALL)
  SELECT strftime(d, '%Y-%m-%d') AS date, channel, visitors, subscriptions,
         round(gross_revenue, 2) AS gross_revenue, round(refunds, 2) AS refunds,
         round(gross_revenue - refunds, 2) AS net_revenue, round(coalesce(spend, 0), 2) AS spend
  FROM rev LEFT JOIN sp USING (d, channel) ORDER BY 1, 2
) TO '{OUT}/channel_daily.csv' (HEADER)""")

c.sql(f"""COPY (
  WITH m AS (
    SELECT s.subscription_id,
      sum(CASE WHEN e.event = 'refund_issued' THEN -e.amount WHEN e.event IN {MONEY} THEN e.revenue ELSE 0 END) AS ltv_to_date,
      count(*) FILTER (WHERE e.event = 'subscription_renewed') AS renewals,
      bool_or(e.event = 'subscription_renewed' AND e.period = 2) AS renewed_p2,
      bool_or(e.event IN ('coach_session_started','plan_step_completed','checkin_answered') AND e.ts < s.started_at + INTERVAL 72 HOUR) AS activated_72h,
      bool_or(e.event = 'subscription_ended') AS ended,
      bool_or(e.event = 'refund_issued') AS refunded
    FROM subscriptions s JOIN events e ON e.device = s.device AND e.ts >= s.started_at
    GROUP BY 1)
  SELECT s.subscription_id, strftime(s.started_at::date, '%Y-%m-%d') AS start_date, strftime(s.started_at, '%Y-%m') AS cohort_month,
         coalesce(s.channel, 'organic') AS channel, s.angle, s.os, s.country, s.plan, s.trial, s.paywall_model,
         round(s.first_charge, 2) AS first_charge, round(m.ltv_to_date, 2) AS ltv_to_date, m.renewals,
         CASE WHEN s.started_at + INTERVAL 28 DAY < (SELECT max(ts) FROM events) THEN (CASE WHEN m.renewed_p2 THEN 1 ELSE 0 END) END AS renewed_p2,
         CASE WHEN s.started_at + INTERVAL 28 DAY < (SELECT max(ts) FROM events) THEN 1 ELSE 0 END AS eligible_p2,
         CASE WHEN m.activated_72h THEN 'yes' ELSE 'no' END AS activated_72h,
         CASE WHEN m.refunded THEN 'refunded' WHEN m.ended THEN 'ended' ELSE 'active' END AS status
  FROM subscriptions s JOIN m USING (subscription_id) ORDER BY 2
) TO '{OUT}/subscriptions.csv' (HEADER)""")
for f in sorted(os.listdir(OUT)):
    n = sum(1 for _ in open(f"{OUT}/{f}")) - 1
    print(f, n, "rows", os.path.getsize(f"{OUT}/{f}") // 1024, "KB")
