import "../cohorts/cohorts.css";
import "../economics/economics.css";
import CaseBack from "../CaseBack";
import Q from "../../../public/case/sql.json";

export const metadata = {
  title: "SQL case · Quietly case study",
  description: "Eight SQL queries on the raw event export: funnel, A/B read-out, cohorts, CAC and LTV, activation, anomaly detection, data quality.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

// What each result says, in one line. Numbers are from the run shown on the page.
const TAKE = {
  "01_funnel_by_channel.sql": "Google converts best (2.55% of visitors) because people who reach its paywall check out more often (21% vs 15% on Meta); TikTok loses people at the quiz start and at checkout.",
  "02_experiment_readout.sql": "No sample-ratio problem (χ² 0.02). Four coach turns cut emails from 16.3% to 12.8% and revenue per visitor by 35%: the one test where revenue moved on its own.",
  "03_renewal_cohorts.sql": "Renewal into period 2 drifts down from 69% (June) to 53% (September); October looks high, but only 13 subscribers have reached their first renewal so far.",
  "04_cac_ltv_payback.sql": "TikTok has the lowest CAC and the only ROAS above 1 by day 90; Meta and Google are still under water. Revenue per subscriber is almost the same everywhere, so the difference is acquisition cost.",
  "05_activation_vs_renewal.sql": "Subscribers who do something with their coach in the first 72 hours renew at 74% vs 56%, and only about a third do.",
  "06_daily_anomaly.sql": "Three Android days with paywall reach far below baseline, Sep 22–24. That's the tracking incident in the RCA memo.",
  "07_time_to_convert.sql": "Half of subscribers pay within about 4 minutes of landing; 7–8% come back and pay a day or more later, which matters for attribution windows.",
  "08_data_quality.sql": "Clean except two known items: the deprecated client purchase event during its migration window, and nine checkouts without a paywall view from the Android incident.",
};

const fmt = (v) => (v === null ? "—" : typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString("en-US") : String(v)) : String(v));

export default function SqlCase() {
  return (
    <main className="case sq">
      <CaseBack page="sql" />
      <div className="c-kicker">Case study · SQL</div>
      <h1>Eight questions, <span>eight queries</span></h1>
      <p className="c-lead">The questions a subscription team asks every week, answered in SQL against the raw event export (714K events, 962 subscriptions, ad spend), not in a BI tool. DuckDB, standard SQL: CTEs, window functions, conditional aggregates, percentiles.</p>
      <p className="c-note">Simulated data (June–November 2026). Queries and the runner are <a href="https://github.com/lev559/ascend-demo-funnel/tree/main/analytics/sql" target="_blank" rel="noreferrer">in the repo</a>; results below are from the last run.</p>
      {Q.map((q) => (
        <section key={q.file}>
          <h2>{q.title}</h2>
          {q.notes && <p className="sq-notes">{q.notes}</p>}
          <p className="sq-take">{TAKE[q.file]}</p>
          <div className="c-scroll"><table className="c-table sq-t"><thead><tr>{q.cols.map((c) => <th key={c}>{c.replaceAll("_", " ")}</th>)}</tr></thead>
            <tbody>{q.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{fmt(v)}</td>)}</tr>)}</tbody></table></div>
          <details className="sq-code"><summary>Show the query · {q.file} · {q.ms} ms</summary><pre><code>{q.sql}</code></pre></details>
        </section>
      ))}
      <p className="coh-foot">Next step with real data: the same queries on a warehouse (BigQuery or Snowflake) fed by the Mixpanel export, scheduled, with the data-quality checks as tests that block the dashboards.</p>
    </main>
  );
}
