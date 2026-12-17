# BigQuery layer for the Looker Studio dashboard

Raw export → SQL model → BI, the way an analytics team sets it up. Simulated data (Quietly v3).

```
quietly_raw (uploaded)        quietly (built by build.sql)
  events      ─┐                stg_events, stg_subscriptions   views: cleaned, typed
  ad_spend    ─┼──────────────▶ fct_money                       every charge and refund, signed
  profiles    ─┘                mart_funnel_daily               page 2 Funnel
                                mart_channel_daily              page 1 Overview (with ad spend)
                                mart_subscriptions              pages 3–4, one row per subscription
                                mart_ltv_curve                  page 3 Unit economics
                                mart_unit_economics             page 3, payback per channel
                                mart_retention                  page 4 Retention
                                mart_experiments                page 5 Experiments (SRM, lift, p)
                                mart_monitoring                 page 6 Monitoring (alerts, incidents)
```

## Rebuild

1. `python3 scripts/bq_export.py` writes the raw files to `data/v3/bq/`.
2. BigQuery sandbox (free, no billing): create datasets `quietly_raw` and `quietly`, location EU.
3. Upload `events.parquet`, `ad_spend.csv` (auto-detect schema, header row) and `profiles.parquet` as tables `events`, `ad_spend`, `profiles` in `quietly_raw`.
4. Run `build.sql` in the console. It is re-runnable; all tables are `CREATE OR REPLACE`.

Sandbox tables expire after 60 days unless billing is enabled; re-run steps 3–4 to restore them.

## Testing

`build.sql` is checked locally before every change (`python3 scripts/bq_test.py`): each statement is transpiled from BigQuery SQL to DuckDB with sqlglot and run on the same files. Results match the memos: experiment read-outs (memo 1), CAC and payback (memo 2), activation vs renewal (memo 3), and the monitoring flags exactly the two incidents (memos 4–5).
