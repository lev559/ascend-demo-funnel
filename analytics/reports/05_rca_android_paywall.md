# Memo 5. Root-cause analysis: "paywall conversion jumped" (Sep 22–24)

*Simulated data and a simulated incident, written up the way an analytics team would. Queries: [`analytics/sql/06_daily_anomaly.sql`](../sql/06_daily_anomaly.sql), [`08_data_quality.sql`](../sql/08_data_quality.sql). Charts: `scripts/rca_charts.py`.*

## Summary

* **What people saw:** paywall conversion on the daily dashboard rose to 22% and 26% on Sep 23–24, against a usual 7–20%, in the middle of the paywall-model test.
* **What actually happened:** nothing changed for users. An Android web release stopped sending `paywall_viewed` for about 54 hours. The denominator shrank and purchases didn't, so conversion looked better.
* **Impact:** no lost revenue. About 43 Android paywall views are missing. September's Android paywall conversion reads 13.5% instead of 12.4%. The running A/B test was not affected, because its exposure event comes from the feature-flag SDK, not from `paywall_viewed`.
* **What we found on the way:** the monitoring rule fired on Sep 22 and 24 but **missed Sep 23**, the worst day, because a day with zero events produced no row at all. Fixed.
* **What changes:** a sequence check (checkout without a paywall view) runs daily; the tracking-plan validator runs on Android and iOS user agents before each release; daily metrics fill empty days with zeros.

![Symptom](img/rca_symptom.png)

## Timeline (UTC)

| When | What |
|---|---|
| Sep 22, ~10:00 | Android web release goes out. `paywall_viewed` stops for Android visitors. |
| Sep 23, morning | Daily alert: "paywall reach after commitment, Android" at 47% vs 100% baseline (z = −10). |
| Sep 23 | First hypothesis in the team channel: the annual-trial arm is winning. Ruled out by the steps below. |
| Sep 24, morning | No alert for Sep 23 (0% reach). Second alert fires for Sep 24 data later. |
| Sep 24, 16:00 | Fix released. Events return. |
| Sep 25 | Root cause confirmed, this memo, backfill decision. |

## How the investigation went

**1. Is the numerator real?** Subscriptions come from the Stripe webhook, server-side, so ad blockers and front-end bugs can't touch them. Sep 22–24 had 6, 6 and 10 subscriptions, inside the normal daily range. Revenue was normal too. So the change is in the denominator.

**2. Where did paywall views go?** Split by platform, channel and country. Only one cut moves: **Android**. iOS paywall views are exactly equal to commitments every day, as they always are (the paywall is the next screen). On Android, commitments stay at 18–21 a day while paywall views fall to 9, 0 and 6.

![Android](img/rca_android.png)

**3. Did users actually reach the paywall?** Yes. The step after it, `checkout_started`, is normal on Android (5, 2 and 6 devices). Nine Android devices started a checkout without a recorded paywall view, which is impossible in the product and happened on no other day in six months. Users saw the paywall; the event didn't fire.

**4. What else could explain it?** Ruled out one by one:

| Hypothesis | Check | Result |
|---|---|---|
| The paywall test's annual-trial arm is converting better | Conversion by arm, with test exposures (not paywall events) as the denominator | Both arms 13–15% vs 10–11% in the two weeks before. On 151 exposures that is within noise (p ≈ 0.24), and the arms move together, so the test is not the explanation |
| A traffic mix shift toward higher-intent channels | Channel mix of commitments Sep 22–24 vs prior 2 weeks | Slightly more Google (18% vs 12%). Worth about a point of conversion, not a doubling, and it would show on iOS too |
| Mixpanel ingestion delay | Compare raw export with the board, re-query 48 h later | Same counts |
| Ad blocker change on Android Chrome | Other client events (commitment, checkout) from the same devices | Present, so the SDK was loading |

**5. Root cause.** *Simulated scenario:* the release lazy-loaded the paywall screen on Android. The tracking call ran in the component's first render, before the flag SDK resolved the paywall model, and the guard `if (!model) return` skipped it. iOS loaded the chunk from cache and was unaffected.

## Impact

| | Reported | Corrected |
|---|---|---|
| Android paywall viewers, September | 520 | 563 |
| Android paywall → subscription, September | 13.5% | 12.4% |
| iOS paywall → subscription, September | 10.8% | 10.8% |
| Revenue, subscriptions, refunds | not affected | |
| Paywall-model A/B test | not affected: exposures are logged by the flag SDK (58 Android exposures on Sep 22–24) | |

The corrected Android rate still sits above iOS, but the gap halves, from 2.7 to 1.6 points. Anyone reading the September dashboard would have over-stated the Android lead.

**Backfill:** not done. Inserting synthetic events would make the raw data lie about what was tracked. Instead, the three days are annotated on the Mixpanel boards, and conversion reports for September use commitments as the denominator for Android.

## Why it took two days

* The alert fired on day 1, but the first reading was optimistic: a conversion jump during a paywall test looks like good news, and nobody checked the denominator.
* The alert **did not fire on day 2**. `alerts.py` grouped events by day; a day with no paywall views had no row, the rate became missing instead of 0, and missing values never trigger. The worst day of the incident was silent. Fixed by re-indexing every daily series to the full calendar with zeros. Re-running the rule on the six months now flags Sep 22, 23 and 24 and still nothing else.

## Actions

| Action | Owner | Status |
|---|---|---|
| Fill empty days with 0 in every daily metric (`alerts.py`) | Analytics | Done |
| Daily sequence check: checkouts without a paywall view (`08_data_quality.sql`) | Analytics | Done |
| Run the tracking-plan validator on a Playwright walk with Android and iOS user agents in CI, block the release on missing required events | Web | Planned |
| Track the paywall view after the model resolves, and send the model as a property | Web | Done in the fix |
| Rule for reading dashboards during tests: a metric jump on one platform is checked against the step before and after before anyone calls a winner | Analytics + Growth | Added to the experiment playbook |

## Lessons

1. **A ratio moves for two reasons.** Before celebrating a conversion jump, check the denominator. Server-side numerators (payments) are the anchor.
2. **Adjacent steps are the best control.** The step before and after the broken one tell you, within minutes, whether users or events disappeared.
3. **Monitoring has bugs too.** The silent day was found only because the investigation went through the raw data by hand.
