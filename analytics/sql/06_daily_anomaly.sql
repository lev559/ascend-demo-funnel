-- Q6. Which days did paywall tracking break? Daily paywall reach by OS against its weekday baseline.
-- The alert rule in SQL: reach after commitment vs the median of the same weekday over the previous 4 weeks; flags days 20% below.
WITH daily AS (
  SELECT ts::date AS day, os,
         count(DISTINCT device) FILTER (WHERE event = 'commitment_signed') AS committed,
         count(DISTINCT device) FILTER (WHERE event = 'paywall_viewed')    AS paywall
  FROM events WHERE platform = 'web'
  GROUP BY ALL
),
rated AS (
  SELECT *, paywall / nullif(committed, 0) AS reach FROM daily WHERE committed >= 10
),
with_base AS (
  SELECT d.day, d.os, d.committed, d.reach,
         (SELECT median(b.reach) FROM rated b
          WHERE b.os = d.os AND b.day IN (d.day - 7, d.day - 14, d.day - 21, d.day - 28)) AS baseline
  FROM rated d
)
SELECT day, os, committed, round(100 * reach, 1) AS reach_pct, round(100 * baseline, 1) AS baseline_pct
FROM with_base
WHERE reach < baseline * 0.8          -- simple rule: 20% below the weekday baseline
ORDER BY day, os;
