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

## Senior layer: `build_senior.sql` (run after `build.sql`)

| Table | What it holds | Report page |
|---|---|---|
| `mart_ltv_plan_params` | Per plan: cycle length, first-cycle value, renewal price, chance of first renewal (q1) and of each later renewal (q), with 95% intervals | 7 |
| `mart_ltv_forecast` | LTV by day 0–364 per channel: observed, model on the same plan mix (backtest), forecast at today's plan mix (base / low / high), forecast at the Jun–Aug mix, forecast after the hybrid-paywall fix | 7 |
| `mart_ltv_forecast_summary` | One row per channel: backtest error, LTV at 6 and 12 months with range, LTV/CAC, payback day, and the same after the fix | 7 |
| `mart_levers` | Metric tree and the $ per month of +1 point on each lever; north star = net revenue per 1,000 visitors (90-day LTV) | 0 |
| `mart_test_power` | Minimum detectable effect per test and weeks needed to detect the observed lift | 0 |
| `mart_followup` | Read-out of the December follow-up test (hybrid paywall vs annual trial), from `scripts/analyse_dec.py` | 5, 7 |
| `mart_decisions` | Ranked decisions with evidence, $ per month, risk and stop rule | 0 |

Key finding: since October 58% of new subscribers take the annual trial. At that plan mix the 12-month LTV forecast is ~$46 vs ~$77 on the Jun–Aug mix, so Meta and Google no longer pay back within a year (annual plans' year-2 renewal is outside the window). Backtest: the model lands within 2% of the observed curve for Meta and TikTok, +12% for Google.

Follow-up (December, simulated): a hybrid paywall beat the annual trial on 12-month revenue per paywall viewer, $6.55 → $9.16 (+40% [−3.5%, +83.5%], p = 0.07). At the hybrid mix the 12-month LTV returns to ~$78 and payback to ~56 days on TikTok and ~84 on Meta and Google. See `analytics/reports/06_paywall_followup.md`.
