"""Local test of bigquery/build.sql: transpile each statement to DuckDB with sqlglot and run it on data/v3/bq.
  pip install sqlglot duckdb; python3 scripts/bq_test.py"""
import sqlglot, duckdb, sys, time, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
c = duckdb.connect()
c.execute("create schema quietly_raw; create schema quietly; SET TimeZone='UTC';")
c.execute("create table quietly_raw.events as select * from 'data/v3/bq/events.parquet'")
c.execute("create table quietly_raw.ad_spend as select * from read_csv('data/v3/bq/ad_spend.csv', header=true)")
c.execute("create table quietly_raw.profiles as select * from 'data/v3/bq/profiles.parquet'")
for st in sqlglot.parse(open("bigquery/build.sql").read(), read="bigquery"):
    if st is None: continue
    d = st.sql(dialect="duckdb")
    try:
        c.execute(d)
    except Exception as e:
        print("FAIL\n", str(e)[:600], "\n", d[:2000]); sys.exit(1)
for t in ["mart_funnel_daily", "mart_channel_daily", "mart_subscriptions", "mart_ltv_curve", "mart_unit_economics", "mart_retention", "mart_experiments", "mart_monitoring"]:
    print(t, c.execute(f"select count(*) from quietly.{t}").fetchall()[0][0], "rows")
print(c.execute("select test, n_c, n_t, srm_p, metric_control_pct, metric_treatment_pct, metric_p, rpv_lift_pct, rpv_p from quietly.mart_experiments").df().to_string())
print(c.execute("select metric, date, value, baseline, incident from quietly.mart_monitoring where alert = 1 order by date").df().to_string())
print(c.execute("select * from quietly.mart_unit_economics order by channel").df().to_string())
print(c.execute("select activated_72h, sum(renewed_p2) / sum(eligible_p2) as renewed_p2, count(*) as n from quietly.mart_subscriptions where plan = '4w' and not trial group by 1").df())
