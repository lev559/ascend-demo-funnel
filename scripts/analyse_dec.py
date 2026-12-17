"""Read-out of the follow-up paywall test (simulated, data/v3_dec): annual trial vs hybrid.

  python3 scripts/analyse_dec.py -> analytics/reports/followup.json

Unit: paywall viewer (assignment happens when the paywall renders). Metrics per viewer:
  * subscribed (any plan), primary leading metric
  * cash in the first 9 days after exposure (first charge, trial conversion on day 7, upsell, refunds)
  * expected 12-month revenue = plan LTV at day 364 from the Jun–Nov retention model
    (bigquery/build_senior.sql, mart_ltv_plan_params), 0 if no purchase. This is the decision metric.
Two-sided Welch tests, 95% intervals. Simulated data."""
import json, math, os
import pandas as pd
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); os.chdir(ROOT)
D = "data/v3_dec"
keep = ["time", "$device_id", "Experiment name", "variation_value", "assignment", "revenue", "amount", "plan", "subscription_id"]
rows = []
for line in open(f"{D}/events.ndjson"):
    d = json.loads(line); p = d["properties"]; r = {k: p.get(k) for k in keep}; r["event"] = d["event"]; rows.append(r)
ev = pd.DataFrame(rows).rename(columns={"$device_id": "device"})
ev["ts"] = pd.to_datetime(ev["time"], unit="s", utc=True)
for c in ["revenue", "amount"]: ev[c] = pd.to_numeric(ev[c])
ev[["device", "event", "plan", "Experiment name", "variation_value", "assignment"]].to_parquet(f"{D}/events.parquet") if False else None

# plan parameters from the Jun–Nov model (mart_ltv_plan_params)
P = {"1w": (7, 10.08, 13.86, .476, .573), "4w": (28, 24.24, 39.99, .625, .667), "4w_back": (28, 16.83, 39.99, .582, .526),
     "month": (30, 21.45, 19.99, .500, .667), "12w": (84, 42.14, 79.99, .750, .500), "year": (365, 35.88, 0.0, 0.0, 0.0)}
def ltv364(plan):
    L, first, price, q1, q = P[plan]; n = 364 // L
    return first + price * q1 * ((1 - q ** n) / (1 - q) if q < 1 else n)

exp = ev[(ev.event == "$experiment_started") & (ev["Experiment name"] == "paywall-hybrid") & (ev.assignment == "test")]
exp = exp.groupby("device").agg(arm=("variation_value", "first"), t0=("ts", "min")).reset_index()
subs = ev[ev.event == "subscription_started"][["device", "plan", "ts"]].drop_duplicates("device")
money = ev[ev.event.isin(["subscription_started", "trial_converted", "upsell_purchased", "refund_issued"])].copy()
money["usd"] = money.revenue.fillna(0)
money.loc[money.event == "refund_issued", "usd"] = -money.amount
u = exp.merge(subs.rename(columns={"ts": "t_sub"}), on="device", how="left")
m = money.merge(exp[["device", "t0"]], on="device")
m = m[m.ts <= m.t0 + pd.Timedelta(days=9)].groupby("device").usd.sum()
u["cash9"] = u.device.map(m).fillna(0.0)
u["subscribed"] = u.plan.notna().astype(int)
u["v12"] = u.plan.map(lambda p: ltv364(p) if isinstance(p, str) and p in P else 0.0)
u.loc[u.plan == "4w_back", "v12"] = u.loc[u.plan == "4w_back", "plan"].map(ltv364)

def welch(a, b):
    ma, mb = a.mean(), b.mean(); se = math.sqrt(a.var(ddof=1) / len(a) + b.var(ddof=1) / len(b))
    z = (mb - ma) / se; p = math.erfc(abs(z) / math.sqrt(2))
    return {"control": round(ma, 4), "treatment": round(mb, 4), "lift_pct": round(100 * (mb / ma - 1), 1),
            "ci_low_pct": round(100 * (mb - ma - 1.96 * se) / ma, 1), "ci_high_pct": round(100 * (mb - ma + 1.96 * se) / ma, 1), "p": round(p, 4)}

a, b = u[u.arm == "annual_trial"], u[u.arm == "hybrid"]
n = len(u); chi = (len(a) - n / 2) ** 2 / (n / 2) * 2
mix = {arm: g[g.subscribed == 1].plan.value_counts(normalize=True).round(3).to_dict() for arm, g in u.groupby("arm")}
ltv_sub = {arm: round(g[g.subscribed == 1].v12.mean(), 2) for arm, g in u.groupby("arm")}
out = {"test": "paywall-hybrid", "window": "2026-11-23 – 2026-12-07 (follow-up to 2026-12-16)", "simulated": True,
       "n_control": len(a), "n_treatment": len(b), "srm_p": round(math.erfc(math.sqrt(chi) / math.sqrt(2)), 3),
       "subscribed": welch(a.subscribed, b.subscribed), "cash_9d_per_viewer": welch(a.cash9, b.cash9),
       "value_12m_per_viewer": welch(a.v12, b.v12), "ltv_12m_per_subscriber": ltv_sub, "plan_mix": mix,
       "plan_ltv_364": {k: round(ltv364(k), 2) for k in P}}
os.makedirs("analytics/reports", exist_ok=True)
json.dump(out, open("analytics/reports/followup.json", "w"), indent=1)
u.assign(t0=u.t0.astype(str), t_sub=u.t_sub.astype(str)).to_csv(f"{D}/followup_units.csv", index=False)
print(json.dumps(out, indent=1))
