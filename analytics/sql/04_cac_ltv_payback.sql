-- Q4. Which channel earns back its cost? CAC and net revenue per subscriber by channel.
-- Ad spend joined to signed money movements (charges minus refunds). Paid channels only.
WITH spend AS (SELECT channel, sum(spend_usd) AS spend FROM ad_spend GROUP BY 1),
subs AS (SELECT subscription_id, device, channel, started_at FROM subscriptions),
cash AS (   -- every money movement, signed, by days since subscription start
  SELECT s.channel, s.subscription_id,
         date_diff('day', s.started_at, e.ts) AS day,
         CASE WHEN e.event = 'refund_issued' THEN -e.amount ELSE e.revenue END AS usd
  FROM subs s JOIN events e ON e.device = s.device
  WHERE e.event IN ('subscription_started', 'trial_converted', 'subscription_renewed', 'upsell_purchased', 'refund_issued')
),
per_channel AS (
  SELECT channel, count(DISTINCT subscription_id) AS subscribers,
         sum(usd) FILTER (WHERE day <= 30)  AS rev_d30,
         sum(usd) FILTER (WHERE day <= 90)  AS rev_d90
  FROM cash GROUP BY 1
)
SELECT p.channel, p.subscribers,
       round(s.spend / p.subscribers, 2)  AS cac,
       round(p.rev_d30 / p.subscribers, 2) AS ltv_d30,
       round(p.rev_d90 / p.subscribers, 2) AS ltv_d90_to_date,  -- younger cohorts haven't reached day 90: a floor
       round(p.rev_d90 / s.spend, 2)       AS roas_d90_to_date
FROM per_channel p JOIN spend s USING (channel)
ORDER BY cac;
