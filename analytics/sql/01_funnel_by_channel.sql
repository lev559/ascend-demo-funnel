-- Q1. Where does each channel lose people? Step-by-step funnel, unique devices.
-- A device counts at a step if it ever reached it (steps are ordered, not time-bounded).
WITH steps AS (
  SELECT device, channel,
         max(event = 'landing_viewed')::int        AS s1_landing,
         max(event = 'quiz_started')::int          AS s2_quiz,
         max(event = 'email_submitted')::int       AS s3_email,
         max(event = 'paywall_viewed')::int        AS s4_paywall,
         max(event = 'checkout_started')::int      AS s5_checkout,
         max(event = 'subscription_started')::int  AS s6_subscribed
  FROM events
  GROUP BY device, channel
)
SELECT channel,
       sum(s1_landing)                                              AS visitors,
       round(100.0 * sum(s2_quiz)       / sum(s1_landing), 1)       AS quiz_pct,
       round(100.0 * sum(s3_email)      / sum(s2_quiz), 1)          AS email_of_quiz_pct,
       round(100.0 * sum(s4_paywall)    / sum(s3_email), 1)         AS paywall_of_email_pct,
       round(100.0 * sum(s5_checkout)   / sum(s4_paywall), 1)       AS checkout_of_paywall_pct,
       round(100.0 * sum(s6_subscribed) / sum(s5_checkout), 1)      AS paid_of_checkout_pct,
       round(100.0 * sum(s6_subscribed) / sum(s1_landing), 2)       AS visitor_to_sub_pct
FROM steps
WHERE channel IN ('meta', 'tiktok', 'google')
GROUP BY channel
ORDER BY visitors DESC;
