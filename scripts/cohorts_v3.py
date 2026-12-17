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
acts, upsells = {}, set()   # device -> coaching action times; devices that bought the upsell
ACT = ("coach_session_started", "plan_step_completed", "checkin_answered")
for line in open(os.path.join(SRC, "events.ndjson")):
    d = json.loads(line); e = d["event"]; p = d["properties"]
    if e not in ("subscription_started", "trial_converted", "subscription_renewed", "payment_failed", "subscription_ended", "refund_issued", "app_login",
                 "upsell_purchased") + ACT:
        continue
    dev, t = p.get("$device_id"), p["time"]
    if e in ACT: acts.setdefault(dev, []).append((t, e)); continue
    if e == "upsell_purchased": upsells.add(dev); continue
    if e == "app_login": logins.setdefault(dev, t); continue
    if e == "refund_issued": refunds[dev] = p; continue
    sid = p.get("subscription_id")
    if e == "subscription_started":
        prof = profiles.get(p.get("$user_id"), {})
        subs[sid] = {"dev": dev, "t0": t, "plan": p["plan"], "trial": p["trial"], "intro": p["intro"], "paywall": p["paywall_model"],
                     "source": p["channel"], "campaign": p["utm_campaign"], "angle": p["angle"], "country": p["mp_country_code"],
                     "platform": p["$os"].lower(), "age": prof.get("age_band", "unknown"), "coach": prof.get("coach", "unknown"),
                     "reason": prof.get("reason", "unknown"), "orders": [[t, p["revenue"], "approved"]],
                     "em": p.get("exp_entry_mode") or "write", "ql": p.get("exp_quiz_length") or "short", "cl": p.get("exp_chat_length") or "2"}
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
    a = [x for x in acts.get(s["dev"], []) if x[0] >= s["t0"]]
    sessions14 = sum(1 for x in a if x[1] == "coach_session_started" and x[0] - s["t0"] < 14 * 86400)
    first_paid = s["orders"][0][1]
    week = datetime.fromtimestamp(s["t0"], timezone.utc).isocalendar()
    rows.append({
        "w": f"{week[0]} W{week[1]:02d}",
        "src": s["source"], "cmp": s["campaign"], "ang": s["angle"], "plan": s["plan"],
        "trial": "trial" if s["trial"] else "no trial", "pw": s["paywall"], "cc": s["country"], "age": s["age"],
        "pf": s["platform"], "coach": s["coach"], "rsn": s["reason"],
        "l1": "yes" if lg and lg - s["t0"] < 86400 else "no", "l7": "yes" if lg and lg - s["t0"] < 7 * 86400 else "no",
        "act": "yes" if any(x[0] - s["t0"] < 72 * 3600 for x in a) else "no",
        "ses": "0" if sessions14 == 0 else "1" if sessions14 == 1 else "2+",
        "up": "yes" if s["dev"] in upsells else "no",
        "fc": "trial ($0)" if s["trial"] else ("intro price" if s["intro"] else "full price"),
        "em": s["em"], "ql": s["ql"], "cl": s["cl"] + " turns",
        "o": [[round(o[1], 2), o[2][0]] for o in orders],   # [revenue, status a/r/f] in order sequence
    })
meta = {"generated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "subscriptions": len(rows),
        "note": "Simulated data (Quietly v3, Jun–Nov 2026). Not real users."}
json.dump({"meta": meta, "rows": rows}, open(os.path.join(ROOT, "public", "case", "cohorts.json"), "w"), separators=(",", ":"), ensure_ascii=False)
print(len(rows), "subscriptions ->", os.path.getsize(os.path.join(ROOT, "public", "case", "cohorts.json")) // 1024, "KB")
