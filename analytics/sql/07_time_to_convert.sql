-- Q7. How long from landing to paying? Percentiles in minutes, by entry device OS.
WITH firsts AS (
  SELECT device, os,
         min(ts) FILTER (WHERE event = 'landing_viewed')       AS landed,
         min(ts) FILTER (WHERE event = 'subscription_started') AS paid
  FROM events GROUP BY ALL
)
SELECT os, count(*) AS subscribers,
       round(quantile_cont(date_diff('second', landed, paid) / 60.0, 0.25), 1) AS p25_min,
       round(median(date_diff('second', landed, paid) / 60.0), 1)              AS median_min,
       round(quantile_cont(date_diff('second', landed, paid) / 60.0, 0.75), 1) AS p75_min,
       round(100.0 * count(*) FILTER (WHERE paid - landed > INTERVAL 1 DAY) / count(*), 1) AS paid_after_1_day_pct
FROM firsts WHERE paid IS NOT NULL AND landed IS NOT NULL
GROUP BY os ORDER BY os;
