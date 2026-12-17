-- Views over the raw export (simulated Quietly v3 data, Jun 1 – Nov 22 2026).
-- events: one row per Mixpanel event, flattened. ts is UTC.
CREATE OR REPLACE VIEW events AS
SELECT * EXCLUDE (ts), to_timestamp(time) AT TIME ZONE 'UTC' AS ts
FROM read_parquet('data/v3/events.parquet');

CREATE OR REPLACE VIEW ad_spend AS
SELECT * FROM read_csv('data/v3/ad_spend.csv', header = true);

-- one row per subscription with acquisition context
CREATE OR REPLACE VIEW subscriptions AS
SELECT subscription_id, device, "user", ts AS started_at, channel, angle, os, country,
       plan, trial, intro, paywall_model, revenue AS first_charge
FROM events WHERE event = 'subscription_started';
