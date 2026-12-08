"""Subscription payment cohorts for the case page (/case/cohorts). Simulated data v3.

  python3 scripts/cohorts_v3.py  -> public/case/cohorts.json

One record per subscription: acquisition and product dimensions, plus its orders in sequence
(1 = first order, a $0 trial start counts as order 1; 2 = first renewal or trial conversion, ...).
Order status: approved, refunded (30-day guarantee), failed (renewal payment that never recovered).
The page aggregates these into a cohort-week x order-number matrix with filters in the browser.
"""
import json, os
from datetime import datetime, timezone

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "data", "v3")
profiles = {}
for line in open(os.path.join(SRC, "profiles.ndjson")):
    r = json.loads(line); profiles[r["$distinct_id"]] = r["$set"]

subs, logins, refunds, failed, ended = {}, {}, {}, {}, {}
for line in open(os.path.join(SRC, "events.ndjson")):
    d = json.loads(line); e = d["event"]; p = d["properties"]
    if e not in ("subscription_started", "trial_converted", "subscription_renewed", "payment_failed", "subscription_ended", "refund_issued", "app_login"):
        continue
    dev, t = p.get("$device_id"), p["time"]
    if e == "app_login": logins.setdefault(dev, t); continue
    if e == "refund_issued": refunds[dev] = p; continue
    sid = p.get("subscription_id")
    if e == "subscription_started":
        prof = profiles.get(p.get("$user_id"), {})
        subs[sid] = {"dev": dev, "t0": t, "plan": p["plan"], "trial": p["trial"], "intro": p["intro"], "paywall": p["paywall_model"],
                     "source": p["channel"], "campaign": p["utm_campaign"], "angle": p["angle"], "country": p["mp_country_code"],
                     "platform": p["$os"].lower(), "age": prof.get("age_band", "unknown"), "coach": prof.get("coach", "unknown"),
                     "reason": prof.get("reason", "unknown"), "orders": [[t, p["revenue"], "approved"]]}
    elif e in ("trial_converted", "subscription_renewed"):
        subs[sid]["orders"].append([t, p["revenue"], "approved"])
    elif e == "payment_failed": failed.setdefault(sid, []).append(t)
    elif e == "subscription_ended": ended[sid] = t

rows = []
for sid, s in subs.items():
    orders = sorted(s["orders"])
    if s["dev"] in refunds:                      # the sim refunds the first charge only
        orders[0][2] = "refunded"
    for ft in failed.get(sid, []):               # a failed attempt with no renewal after it = lost order
        if not any(o[0] > ft for o in orders):
            orders.append([ft, 0.0, "failed"])
    lg = logins.get(s["dev"])
    week = datetime.fromtimestamp(s["t0"], timezone.utc).isocalendar()
    rows.append({
        "w": f"{week[0]} W{week[1]:02d}",
        "src": s["source"], "cmp": s["campaign"], "ang": s["angle"], "plan": s["plan"],
        "trial": "trial" if s["trial"] else "no trial", "pw": s["paywall"], "cc": s["country"], "age": s["age"],
        "pf": s["platform"], "coach": s["coach"], "rsn": s["reason"],
        "l1": "yes" if lg and lg - s["t0"] < 86400 else "no", "l7": "yes" if lg and lg - s["t0"] < 7 * 86400 else "no",
        "o": [[round(o[1], 2), o[2][0]] for o in orders],   # [revenue, status a/r/f] in order sequence
    })
meta = {"generated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "subscriptions": len(rows),
        "note": "Simulated data (Quietly v3, Jun–Nov 2026). Not real users."}
json.dump({"meta": meta, "rows": rows}, open(os.path.join(ROOT, "public", "case", "cohorts.json"), "w"), separators=(",", ":"), ensure_ascii=False)
print(len(rows), "subscriptions ->", os.path.getsize(os.path.join(ROOT, "public", "case", "cohorts.json")) // 1024, "KB")
