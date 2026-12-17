import "../cohorts/cohorts.css";
import "../economics/economics.css";
import CaseBack from "../CaseBack";

export const metadata = {
  title: "BI dashboard · Quietly case study",
  description: "Raw events to BigQuery to a SQL model to a six-page Looker Studio dashboard: funnel, unit economics, retention, experiments, monitoring.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

// Filled in once the report is published (embed URL from File → Embed report).
const EMBED_URL = "https://lookerstudio.google.com/embed/reporting/a1503693-5a32-481e-a89e-91c00765cefc/page/p_vit5li8aae";
const REPORT_URL = "https://lookerstudio.google.com/reporting/a1503693-5a32-481e-a89e-91c00765cefc/page/p_vit5li8aae";

const LAYERS = [
  ["Raw", "quietly_raw", "events (714K rows), ad_spend, profiles: the same export that goes to Mixpanel, flattened"],
  ["Staging", "stg_events, stg_subscriptions", "views: typed columns, UTC dates, organic traffic labelled"],
  ["Facts", "fct_money", "every charge, renewal, upsell and refund, signed and tied to its subscription"],
  ["Marts", "8 tables, one per dashboard need", "funnel, channel × day with spend, subscriptions, LTV curve, unit economics, retention, experiments, monitoring"],
  ["BI", "Looker Studio", "eight pages: decisions with $ impact, LTV forecast with a range, metrics as calculated fields, what-if parameters, cross-source filters"],
];

const PAGES = [
  ["Decisions", "Start here: ranked decisions with evidence, $ per month, risk and stop rule; metric tree with the $ value of +1 point on each lever; minimum detectable effect for every test."],
  ["Overview", "Visitors, subscriptions, conversion, net revenue, spend, CAC and ROAS against the previous period; spend by channel; channel table."],
  ["Funnel", "Unique devices per step and step rates by channel and OS, drill-down channel → ad angle and day → week → month."],
  ["Unit economics", "LTV curve per channel against CAC, payback day, and a what-if: change cost per visitor or conversion and watch CAC move."],
  ["Retention", "Cohort heatmap (start month × period), renewal by activation and channel, status mix."],
  ["Experiments", "All five tests: sample-ratio check, primary metric with lift and p-value, revenue per visitor, decision."],
  ["Monitoring", "Daily guardrails against their weekday baseline, alert days, incident annotations."],
  ["LTV forecast", "12-month LTV by channel from a plan-level retention model, with a 95% range and a backtest against the observed curve; today's plan mix vs the mix before the annual trial."],
];

const METRICS = [
  ["Visitor → subscriber", "subscriptions ÷ landing visitors (unique devices)", "Funnel tests are judged on a step metric; this is the outcome"],
  ["CAC", "ad spend ÷ subscribers from paid channels", "Organic subscribers are excluded so they don't flatter paid CAC"],
  ["Net revenue", "charges + renewals + upsells − refunds, from the Stripe webhook", "Server-side, so ad blockers can't lose it"],
  ["LTV at day N", "average cumulative net revenue per subscriber, only subscribers at least N days old", "Young cohorts don't drag the curve down"],
  ["Payback day", "first day the LTV curve reaches CAC", "Empty means not yet, not never"],
  ["Renewal into period 2", "renewed ÷ subscriptions older than 28 days", "The earliest retention read for 4-week plans"],
  ["Still paying (period N)", "cohort members charged in period N ÷ members old enough to reach it", "Empty cells are not churn"],
  ["Alert", "a guardrail moves more than 4 standard errors the wrong way vs the same weekday, previous 4 weeks", "Every calendar day exists, so a day with zero events is a 0"],
];

export default function Bi() {
  return (
    <main className="case sq">
      <CaseBack page="bi" />
      <div className="c-kicker">Case study · BI</div>
      <h1>From raw events to <span>a dashboard</span></h1>
      <p className="c-lead">The same six months of data, set up the way an analytics team would: raw tables in BigQuery, a tested SQL model on top, and a six-page Looker Studio report that reads only from the model.</p>
      <p className="c-note">Simulated data (June–November 2026). SQL model, build steps and the dashboard spec are <a href="https://github.com/lev559/ascend-demo-funnel/tree/main/bigquery" target="_blank" rel="noreferrer">in the repo</a>.</p>

      <section>
        <h2>The dashboard</h2>
        {EMBED_URL ? (
          <div className="bi-embed"><iframe src={EMBED_URL} title="Quietly subscription analytics, Looker Studio" loading="lazy" allowFullScreen sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" /></div>
        ) : (
          <p className="c-note">The Looker Studio report is being published. Until then, the pages are described below.</p>
        )}
        {REPORT_URL && <p><a href={REPORT_URL} target="_blank" rel="noreferrer">Open the report in Looker Studio →</a></p>}
        <div className="c-scroll"><table className="c-table"><thead><tr><th>Page</th><th>What it answers</th></tr></thead>
          <tbody>{PAGES.map(([p, t], i) => <tr key={p}><td><b>{i}. {p}</b></td><td>{t}</td></tr>)}</tbody></table></div>
      </section>

      <section>
        <h2>How the data gets there</h2>
        <ol className="bi-flow">{LAYERS.map(([l, n, t]) => <li key={l}><span>{l}</span><b>{n}</b><em>{t}</em></li>)}</ol>
        <ul>
          <li><b>The dashboard does no maths it can't explain.</b> Joins, deduplication and money logic live in SQL; Looker only adds ratios as calculated fields, each with a definition.</li>
          <li><b>Tested before it ships.</b> Each SQL statement is transpiled to DuckDB and run locally on the same files. The outputs match the memos: experiment read-outs, CAC and payback by channel, activation vs renewal, and the monitoring flags exactly the two incidents.</li>
          <li><b>Monitoring learns from its own bug.</b> The model joins every metric to a full calendar, so a day with zero events is a 0. The first Python version of the alert missed the worst day of an incident for exactly that reason (<a href="/case/rca">the RCA</a>).</li>
        </ul>
      </section>

      <section>
        <h2>Metric definitions</h2>
        <div className="c-scroll"><table className="c-table"><thead><tr><th>Metric</th><th>Definition</th><th>Why this way</th></tr></thead>
          <tbody>{METRICS.map(([m, d, w]) => <tr key={m}><td><b>{m}</b></td><td>{d}</td><td>{w}</td></tr>)}</tbody></table></div>
      </section>
      <p className="coh-foot">Quietly is a portfolio demo. All numbers are simulated.</p>
    </main>
  );
}
