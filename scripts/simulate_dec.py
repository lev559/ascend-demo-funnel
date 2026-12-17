"""Quietly v3, follow-up period (simulated): Nov 23 – Dec 16, 2026.

After the 12-month LTV model (bigquery/build_senior.sql, report page 7) showed that the annual trial
lowered expected revenue per subscriber, the paywall went back into a test:
  control = annual trial (what shipped in October), variant = hybrid (4-week plan as default,
  annual trial offered next to it, 1-week and 12-week plans kept).
The test runs Nov 23 – Dec 7 so every visitor has at least 9 days of follow-up by the cut-off.

This script reuses the v3 simulator unchanged and only swaps the period, the seed, and the paywall
experiment. Output: data/v3_dec/ (same files as data/v3/). The Jun–Nov data is not touched."""
import os, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
src = open(os.path.join(ROOT, "scripts", "simulate_v3.py"), encoding="utf-8").read()
rep = [
    ("SEED = 3031", "SEED = 4041"),
    ('OUT = os.path.join(ROOT, "data", "v3")', 'OUT = os.path.join(ROOT, "data", "v3_dec")'),
    ("START = datetime(2026, 6, 1, tzinfo=timezone.utc)", "START = datetime(2026, 11, 23, tzinfo=timezone.utc)"),
    ("END = datetime(2026, 11, 23, tzinfo=timezone.utc)", "END = datetime(2026, 12, 17, tzinfo=timezone.utc)"),
    ("VISITORS_PER_DAY = (220, 420)", "VISITORS_PER_DAY = (430, 450)"),
    ('"checkout": {"weekly": .135, "annual_trial": .165}', '"checkout": {"weekly": .135, "annual_trial": .165, "hybrid": .163}'),
    ('"checkout_to_paid": {"weekly": .72, "annual_trial": .76}', '"checkout_to_paid": {"weekly": .72, "annual_trial": .76, "hybrid": .755}'),
    ('"annual_trial": {"year": .72, "month": .28}}', '"annual_trial": {"year": .72, "month": .28}, "hybrid": {"4w": .46, "year": .30, "1w": .10, "12w": .14}}'),
    ('{"key": "paywall-model", "flag": "exp_paywall_model", "start": "2026-09-01", "end": "2026-10-13", "control": "weekly", "variant": "annual_trial", "ship": True}',
     '{"key": "paywall-hybrid", "flag": "exp_paywall_hybrid", "start": "2026-11-23", "end": "2026-12-08", "control": "annual_trial", "variant": "hybrid", "ship": True}'),
    ('INCIDENTS = [', 'INCIDENTS = [] and ['),
]
for a, b in rep:
    assert a in src, a
    src = src.replace(a, b)
src = src.replace('FUNNEL_VERSION = "v3"', 'FUNNEL_VERSION = "v3_dec"')
exec(compile(src, "simulate_v3.py (follow-up period)", "exec"), {"__name__": "__main__", "__file__": os.path.join(ROOT, "scripts", "simulate_v3.py")})
