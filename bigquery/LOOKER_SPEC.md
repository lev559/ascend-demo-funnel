# Looker Studio dashboard: build spec

Report name: **Quietly · Subscription analytics (simulated data)**. Theme: light, accent `#257de0` (same palette as the memo charts: `#257de0`, `#f47230`, `#00b894`, grey `#666666`). Every page has the header strip: title, “Simulated data, Jun–Nov 2026”, date range control, filters for channel, OS, country (applied to the whole report where the source has the field).

## Data sources (BigQuery, project → dataset `quietly`)

| Source | Table | Used on |
|---|---|---|
| Channel daily | `mart_channel_daily` | 1 Overview, 3 Unit economics |
| Funnel daily | `mart_funnel_daily` | 1 Overview, 2 Funnel |
| Subscriptions | `mart_subscriptions` | 3 Unit economics, 4 Retention |
| LTV curve | `mart_ltv_curve` | 3 Unit economics |
| Unit economics | `mart_unit_economics` | 3 Unit economics |
| Retention | `mart_retention` | 4 Retention |
| Experiments | `mart_experiments` | 5 Experiments |
| Monitoring | `mart_monitoring` | 6 Monitoring |

## Calculated fields (defined once in the data source, with a description)

**Channel daily**
- `Paid subscriptions` = `SUM(CASE WHEN channel != "organic" THEN subscriptions ELSE 0 END)`
- `CAC` = `SUM(spend) / Paid subscriptions` · USD · “Ad spend per paid-channel subscriber”
- `ROAS to date` = `SUM(net_revenue) / SUM(spend)` · “Net revenue booked in the period divided by spend in the period”
- `Visitor → subscriber` = `SUM(subscriptions) / SUM(visitors)` · percent
- `Refund rate` = `SUM(refunds) / SUM(gross_revenue)` · percent

**Funnel daily**
- `Quiz start rate` = `SUM(quiz_starts) / SUM(visitors)`
- `Email rate` = `SUM(emails) / SUM(quiz_starts)`
- `Paywall reach` = `SUM(paywall_viewers) / SUM(emails)`
- `Checkout rate` = `SUM(checkouts) / SUM(paywall_viewers)`
- `Payment success` = `SUM(subscriptions) / SUM(checkouts)`

**Subscriptions**
- `Renewal into period 2` = `SUM(renewed_p2) / SUM(eligible_p2)` · “Only subscriptions older than 28 days”
- `LTV to date` = `AVG(ltv_to_date)`

**Retention**
- `Still paying` = `SUM(paying) / SUM(eligible)`

## Parameters (what-if on page 3)

- `CPV change, %` (number, −50 to +50, default 0)
- `Conversion change, %` (number, −50 to +50, default 0)
- `What-if CAC` = `SUM(spend) * (1 + CPV change, % / 100) / (Paid subscriptions * (1 + Conversion change, % / 100))`

## Pages

### 1. Overview
- Scorecards with comparison to the previous period: Visitors, Subscriptions, Visitor → subscriber, Net revenue, Ad spend, CAC, ROAS to date.
- Time series: subscriptions (bars) and net revenue (line) by week.
- Stacked area: ad spend by channel by week.
- Table by channel with heatmap columns: visitors, subscriptions, conversion, spend, CAC, ROAS.
- Text box: what the data is and a link back to the case.

### 2. Funnel
- Bar chart: unique devices per step (visitors → quiz → email → paywall → checkout → subscribed), filterable.
- Table: step rates by channel (Quiz start rate … Payment success), conditional formatting.
- Same table by OS, with a note on the Sep 22–24 Android incident (paywall reach looks low, see page 6).
- Drill-down: channel → angle; date: day → week → month.

### 3. Unit economics
- Line chart from `mart_ltv_curve`: LTV by day since start per channel, with CAC per channel as a dashed reference series.
- Table from `mart_unit_economics`: CAC, LTV day 30, LTV day 90, payback day (first day LTV ≥ CAC; empty = not yet).
- What-if box: the two parameters as inputs, scorecards for CAC and What-if CAC by channel.
- Bar: LTV to date by first-charge type (trial / intro / full price) and by plan.

### 4. Retention
- Pivot table with heatmap: cohort month (rows) × period 1–6 (columns), `Still paying`. Note: recent cohorts have not reached later periods yet; empty cells are not churn.
- Bar: Renewal into period 2 by `activated_72h` (yes / no), and by channel.
- Bar: status mix (active / ended / refunded) by cohort month.

### 5. Experiments
- Table from `mart_experiments`: test, dates, n control / treatment, SRM p (red if < 0.01), primary metric control → treatment, lift, p, revenue per visitor lift and p, plus the decision (from memo 1).
- Bar: primary-metric lift per test, coloured by significance.
- Text: method notes (sequential tests, leading indicator as primary metric, 5% holdout after shipping).

### 6. Monitoring
- Control: metric selector (single select).
- Time series: daily value vs baseline (same weekday, previous 4 weeks), with alert days highlighted.
- Table: alert days with incident annotation. Expected rows: Android paywall reach Sep 22–24, AI fallback Oct 6–7.
- Text: the rule and the memo 5 link.

## Sharing
- Report: “Anyone with the link can view” only after Lev's OK.
- Data credentials: owner's credentials (viewers don't need BigQuery access).
- Embed: File → Embed report → enable, used by `/case/bi`.
