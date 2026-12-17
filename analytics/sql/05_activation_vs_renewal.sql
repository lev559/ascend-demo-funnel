-- Q5. Does starting in the app early predict renewal?
-- Activation = any coaching action within 72 h. 4-week plans without trial, subscriptions at least 28 days old.
WITH subs AS (SELECT subscription_id, device, started_at FROM subscriptions WHERE plan = '4w' AND NOT trial),
act AS (
  SELECT s.subscription_id,
         bool_or(e.event IN ('coach_session_started', 'plan_step_completed', 'checkin_answered')
                 AND e.ts < s.started_at + INTERVAL 72 HOUR) AS activated
  FROM subs s LEFT JOIN events e ON e.device = s.device
  GROUP BY 1
),
ren AS (SELECT DISTINCT subscription_id FROM events WHERE event = 'subscription_renewed' AND period = 2),
data_end AS (SELECT max(ts) AS t FROM events)
SELECT CASE WHEN coalesce(a.activated, false) THEN 'activated in 72 h' ELSE 'not activated' END AS segment,
       count(*) AS subscribers,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS share_pct,
       round(100.0 * count(r.subscription_id) / count(*), 1) AS renewed_p2_pct
FROM subs s JOIN act a USING (subscription_id) LEFT JOIN ren r USING (subscription_id)
WHERE s.started_at + INTERVAL 28 DAY < (SELECT t FROM data_end)
GROUP BY 1 ORDER BY 1;
