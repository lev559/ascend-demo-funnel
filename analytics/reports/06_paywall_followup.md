# Memo 6. We shipped the annual trial, then reversed it: the hybrid paywall follow-up

*Simulated data, November 23 – December 16, 2026. Unit = paywall viewer, 50/50 by GrowthBook hash. Numbers from `scripts/analyse_dec.py` → `followup.json`; 12-month model in `bigquery/build_senior.sql` (`mart_ltv_forecast`, `mart_followup`).*

## TL;DR

* **The annual trial (Memo 1) looked like a win on the wrong metric.** Subscriptions and CAC per subscriber improved because a $0 trial start counts as a subscriber. The 12-month LTV model showed LTV per subscriber falling from ~$77 (June–August mix) to ~$46 (October mix), and no paid channel paying back within a year.
* **Follow-up test: hybrid paywall vs annual trial.** The hybrid shows a 4-week plan first, with the annual plan (no trial) and 1-week / 12-week options beside it.
* **Primary metric: expected 12-month revenue per paywall viewer.** $6.55 → $9.16, **+40% [−3.5%, +83.5%], p = 0.07.** Fewer people subscribe (15.6% → 11.8%, p = 0.08) and cash in the first 9 days is lower, but each subscriber is worth ~$78 instead of ~$42 over 12 months.
* **Decision: ship the hybrid with a 10% holdout and confirm in January.** The interval includes zero, so this is a judgement call made on a pre-registered metric, with the downside capped by the holdout. Expected impact ≈ **+$5.2k per month** at current paywall traffic.

## Read-out

| Metric | Annual trial (C) | Hybrid (T) | Lift | 95% CI | p |
|---|---|---|---|---|---|
| Paywall viewers | 500 | 493 | SRM p = 0.82 | | |
| Subscribed | 15.6% | 11.8% | −24.6% | [−52%, +3%] | 0.08 |
| Cash in 9 days per viewer | $4.13 | $3.08 | −25.5% | [−67%, +16%] | 0.23 |
| **12-month revenue per viewer (primary)** | **$6.55** | **$9.16** | **+40%** | **[−3.5%, +83.5%]** | **0.07** |
| 12-month LTV per subscriber | $41.96 | $77.90 | | | |
| Annual share of new subscribers | 64% | 29% | | | |

12-month value = each subscriber's plan × the renewal probabilities and prices estimated from June–November cohorts (`mart_ltv_plan_params`). The model was backtested on the same plan mix: error −1.6% on Meta and −1.1% on TikTok, but +12% on Google and −15% on organic, where cohorts are smaller.

## What changes downstream

| Channel | 12-month LTV, October mix | 12-month LTV after fix | Payback after fix |
|---|---|---|---|
| Meta | $45.82 | $77.89 | ~84 days |
| TikTok | $49.46 | $77.89 | ~56 days |
| Google | $45.07 | $77.89 | ~84 days |

## What we changed in how we test

* **Primary metric for paywall tests is now revenue per paywall viewer over 12 months**, not subscription rate. A $0 start is not a customer.
* **Power is computed before launch** (`mart_test_power`): at ~70 paywall viewers a day the minimum detectable effect on this metric is ~35%, so a test needs ~6 months for 80% power. We accepted p = 0.07 knowingly and protect the decision with a holdout instead of waiting half a year.
* **Re-check in January:** holdout revenue per viewer, refunds, and 4-week renewals of the first hybrid cohort.
