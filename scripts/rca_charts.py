"""Charts for memo 5 (RCA: Android paywall tracking, Sep 22–24). Same style as charts_v3.py.
  python3 scripts/rca_charts.py -> analytics/reports/img/rca_*.png, public/case/rca_*.webp"""
import os, duckdb
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); os.chdir(ROOT)
OUT = "analytics/reports/img"
S1, S2, S3, MUTED, INK, GRID, BAD = "#257de0", "#f47230", "#00b894", "#666666", "#191919", "#e6e6e6", "#fde8dc"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11, "axes.edgecolor": GRID, "axes.labelcolor": MUTED, "xtick.color": MUTED,
                     "ytick.color": MUTED, "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": GRID,
                     "grid.linewidth": .8, "axes.axisbelow": True, "text.parse_math": False, "figure.facecolor": "white", "axes.facecolor": "white"})
c = duckdb.connect(); c.execute(open("analytics/sql/00_views.sql").read())
A, B = "2026-09-08", "2026-10-06"
tot = c.sql(f"""with d as (select ts::date as dd, count(distinct device) filter (where event='paywall_viewed') pw from events where platform='web' group by 1),
 s as (select started_at::date as dd, count(*) subs from subscriptions group by 1)
 select dd, pw, subs, 100.0*subs/pw cvr from d join s using(dd) where dd between '{A}' and '{B}' order by dd""").df()
andr = c.sql(f"""select ts::date as dd,
 count(distinct device) filter (where event='commitment_signed') com, count(distinct device) filter (where event='paywall_viewed') pw,
 count(distinct device) filter (where event='checkout_started') co
 from events where platform='web' and os='Android' and ts::date between '{A}' and '{B}' group by 1 order by 1""").df()

def shade(ax):
    import pandas as pd
    ax.axvspan(pd.Timestamp("2026-09-21 12:00"), pd.Timestamp("2026-09-24 12:00"), color=BAD, zorder=0, lw=0)

def title(ax, t, sub):
    ax.set_title(t, loc="left", fontsize=14, fontweight="bold", color=INK, pad=22)
    ax.text(0, 1.02, sub, transform=ax.transAxes, fontsize=10.5, color=MUTED)

import matplotlib.dates as mdates
fmt = mdates.DateFormatter("%b %d"); loc = lambda: mdates.DayLocator(bymonthday=[1, 8, 15, 22])
fig, (a1, a2) = plt.subplots(2, 1, figsize=(9, 5.4), sharex=True, gridspec_kw={"height_ratios": [1.3, 1]})
for a in (a1, a2): shade(a)
a1.bar(tot.dd, tot.pw, color=S1, width=.7); a1.set_ylabel("Paywall viewers")
a2.plot(tot.dd, tot.cvr, color=S2, lw=2, marker="o", ms=4); a2.set_ylabel("Converted, %"); a2.set_ylim(0, 32)
a2.xaxis.set_major_formatter(fmt); a2.xaxis.set_major_locator(loc())
a1.set_title("The symptom: fewer paywall views, same purchases", loc="left", fontsize=14, fontweight="bold", color=INK, pad=22)
a1.text(0, 1.04, "All platforms, daily. Conversion rises to 22–26% because the denominator shrank. Simulated data.", transform=a1.transAxes, fontsize=10.5, color=MUTED)
fig.tight_layout(); fig.savefig(f"{OUT}/rca_symptom.png", dpi=200); plt.close(fig)

fig, ax = plt.subplots(figsize=(9, 4.2)); shade(ax)
ax.plot(andr.dd, andr.pw, color=S2, lw=2.4, marker="o", ms=4, label="Paywall viewed (event)")
ax.plot(andr.dd, andr.com, color=INK, lw=1.6, ls=(0, (4, 3)), label="Signed the commitment (step before)")
ax.plot(andr.dd, andr.co, color=S1, lw=2, label="Checkout started (step after)")
ax.set_ylim(0, andr.com.max() + 12); ax.set_ylabel("Android web devices per day"); ax.xaxis.set_major_formatter(fmt); ax.xaxis.set_major_locator(loc())
title(ax, "The cause: one event disappears on Android", "The steps before and after the paywall are normal; only the paywall event drops. Simulated data.")
ax.legend(loc="upper left", frameon=False, fontsize=10, ncol=2); fig.tight_layout(); fig.savefig(f"{OUT}/rca_android.png", dpi=200); plt.close(fig)

for n in ("rca_symptom", "rca_android"):
    im = Image.open(f"{OUT}/{n}.png").convert("RGB"); im.thumbnail((1400, 1400)); im.save(f"public/case/{n}.webp", quality=85)
print("ok")
