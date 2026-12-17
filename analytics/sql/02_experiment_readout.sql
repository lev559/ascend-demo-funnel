-- Q2. Experiment read-out: chat-length (2 vs 4 coach turns), Aug 3–31.
-- Unit = device at first exposure. Checks sample ratio first, then the leading indicator
-- (email given) and revenue per visitor within 30 days of exposure.
WITH exposure AS (
  SELECT device, variation_value AS arm, min(ts) AS exposed_at
  FROM events
  WHERE event = '$experiment_started' AND "Experiment name" = 'chat-length'
  GROUP BY ALL
),
outcomes AS (
  SELECT x.device, x.arm,
         max(e.event = 'email_submitted')::int AS gave_email,
         coalesce(sum(e.revenue) FILTER (WHERE e.ts < x.exposed_at + INTERVAL 30 DAY
                  AND e.event IN ('subscription_started', 'trial_converted', 'subscription_renewed', 'upsell_purchased')), 0) AS rev_d30
  FROM exposure x
  LEFT JOIN events e ON e.device = x.device AND e.ts >= x.exposed_at
  GROUP BY ALL
),
arms AS (
  SELECT arm, count(*) AS n, avg(gave_email) AS email_rate,
         avg(rev_d30) AS rpv, var_samp(rev_d30) AS rpv_var
  FROM outcomes GROUP BY arm
)
SELECT arm, n,
       -- sample ratio mismatch: chi-square vs 50/50 (1 df; > 3.84 means p < 0.05)
       round(sum(power(n - (SELECT sum(n) FROM arms) / 2.0, 2) / ((SELECT sum(n) FROM arms) / 2.0)) OVER (), 2) AS srm_chi2,
       round(100 * email_rate, 1) AS email_pct,
       round(rpv, 3) AS revenue_per_visitor,
       round(1.96 * sqrt(rpv_var / n), 3) AS rpv_ci95_half_width
FROM arms ORDER BY arm;
