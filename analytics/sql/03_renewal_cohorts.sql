-- Q3. Do later cohorts renew better? Renewal into period 2 and 3 by start month (4-week plans only).
-- Only cohorts old enough to have reached the period are counted (right-censoring).
WITH subs AS (
  SELECT subscription_id, date_trunc('month', started_at) AS cohort, started_at
  FROM subscriptions WHERE plan = '4w' AND NOT trial
),
paid AS (
  SELECT subscription_id, max(period) AS last_period
  FROM events WHERE event = 'subscription_renewed' GROUP BY 1
),
data_end AS (SELECT max(ts) AS t FROM events)
SELECT strftime(cohort, '%Y-%m') AS cohort,
       count(*) AS subscribers,
       round(100.0 * count(*) FILTER (WHERE last_period >= 2) /
             nullif(count(*) FILTER (WHERE started_at + INTERVAL 28 DAY  < (SELECT t FROM data_end)), 0), 1) AS renewed_p2_pct,
       round(100.0 * count(*) FILTER (WHERE last_period >= 3) /
             nullif(count(*) FILTER (WHERE started_at + INTERVAL 56 DAY  < (SELECT t FROM data_end)), 0), 1) AS renewed_p3_pct,
       count(*) FILTER (WHERE started_at + INTERVAL 56 DAY >= (SELECT t FROM data_end)) AS too_young_for_p3
FROM subs LEFT JOIN paid USING (subscription_id)
GROUP BY cohort ORDER BY cohort;
