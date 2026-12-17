"""Raw tables for BigQuery (upload once in the console, dataset `quietly_raw`).

  python3 scripts/bq_export.py -> data/v3/bq/{events.parquet, ad_spend.csv, profiles.parquet}

Same data as the Mixpanel export, flattened: snake_case columns, ts in UTC. Simulated data (Quietly v3).
"""
import duckdb, os, json
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); os.chdir(ROOT)
OUT = "data/v3/bq"; os.makedirs(OUT, exist_ok=True)
c = duckdb.connect()
c.sql(f"""COPY (
  SELECT to_timestamp(time) AS ts, event, device AS device_id, "user" AS user_id, platform, channel, angle, os, country,
         exp_entry_mode, exp_quiz_length, exp_chat_length, exp_paywall_model, exp_upsell_offer,
         "Experiment name" AS experiment_name, variation_value AS experiment_variant,
         revenue, amount, plan, mode, reason, CAST(period AS BIGINT) AS period, CAST(trial AS BOOLEAN) AS trial, which, how,
         subscription_id, paywall_model, variant, CAST(intro AS BOOLEAN) AS intro
  FROM read_parquet('data/v3/events.parquet') ORDER BY ts
) TO '{OUT}/events.parquet' (FORMAT parquet, COMPRESSION snappy)""")
c.sql(f"COPY (SELECT * FROM read_csv('data/v3/ad_spend.csv', header=true)) TO '{OUT}/ad_spend.csv' (HEADER)")
rows = []
for line in open("data/v3/profiles.ndjson"):
    r = json.loads(line); s = r["$set"]; rows.append({"user_id": r["$distinct_id"], **{k.lstrip("$"): v for k, v in s.items()}})
import pandas as pd
pd.DataFrame(rows).to_parquet(f"{OUT}/profiles.parquet", index=False)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f"{OUT}/{f}") // 1024, "KB")
print(c.sql(f"select count(*), min(ts)::varchar, max(ts)::varchar from '{OUT}/events.parquet'").fetchall())
