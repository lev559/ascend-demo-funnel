-- Q8. Can the dashboard be trusted? Data-quality checks run before every read-out.
-- Each row should be 0, except the deprecated client purchase event (it ran during its migration window)
-- and the sequence break, which is the Sep 22–24 Android tracking incident (memo 5).
SELECT 'subscriptions without a landing view' AS check_name,
       count(*) AS problems
FROM subscriptions s
WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.device = s.device AND e.event = 'landing_viewed')
UNION ALL
SELECT 'duplicate subscription_started per subscription_id',
       count(*) - count(DISTINCT subscription_id) FROM subscriptions
UNION ALL
SELECT 'renewals with no start event',
       count(*) FROM events r
WHERE r.event = 'subscription_renewed'
  AND r.subscription_id NOT IN (SELECT subscription_id FROM subscriptions)
UNION ALL
SELECT 'web events missing channel super property',
       count(*) FROM events WHERE platform = 'web' AND channel IS NULL
UNION ALL
SELECT 'deprecated purchase_completed (client) events',
       count(*) FROM events WHERE event = 'purchase_completed'
UNION ALL
SELECT 'refunds larger than the first charge',
       count(*) FROM events r JOIN subscriptions s USING (device)
WHERE r.event = 'refund_issued' AND r.amount > s.first_charge + 0.01
UNION ALL
SELECT 'checkouts with no paywall view (sequence break)',
       count(DISTINCT c.device) FROM events c
WHERE c.event = 'checkout_started' AND c.platform = 'web'
  AND NOT EXISTS (SELECT 1 FROM events p WHERE p.device = c.device AND p.event = 'paywall_viewed');
