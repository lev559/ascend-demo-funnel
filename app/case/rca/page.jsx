import "../cohorts/cohorts.css";
import "../economics/economics.css";
import CaseBack from "../CaseBack";

export const metadata = {
  title: "Root-cause analysis · Quietly case study",
  description: "Why paywall conversion 'jumped' for three days: a tracking incident traced from the dashboard to the release, with impact, fixes and a bug in the monitoring itself.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

const STEPS = [
  ["Is the numerator real?", "Subscriptions come from the Stripe webhook, server-side, so front-end bugs can't touch them. Sep 22–24 had 6, 6 and 10, inside the normal range, and revenue was normal. The change is in the denominator."],
  ["Where did paywall views go?", "Split by platform, channel and country, only Android moves. On iOS paywall views equal commitments every day (the paywall is the next screen). On Android, commitments stay at 18–21 a day while paywall views fall to 9, 0 and 6."],
  ["Did users actually reach the paywall?", "Yes. The step after it, checkout started, is normal on Android, and nine devices started a checkout with no paywall view: impossible in the product, and on no other day in six months. Users saw the paywall; the event didn't fire."],
];

const RULED_OUT = [
  ["The annual-trial arm of the paywall test is winning", "Both arms 13–15% vs 10–11% before, on exposures from the flag SDK. Within noise (p ≈ 0.24), and the arms move together."],
  ["More high-intent traffic", "Slightly more Google (18% vs 12% of commitments). Worth about a point of conversion, not a doubling, and it would show on iOS too."],
  ["Mixpanel ingestion delay", "Raw export and boards agree, and re-querying 48 hours later gives the same counts."],
  ["An ad blocker change on Android", "Other client events from the same devices arrive, so the SDK was loading."],
];

export default function Rca() {
  return (
    <main className="case rca">
      <CaseBack page="rca" />
      <div className="c-kicker">Case study · Root-cause analysis</div>
      <h1>“Paywall conversion <span>jumped</span>”</h1>
      <p className="c-lead">In the middle of the paywall test, the daily dashboard showed conversion at 22% and 26%, against a usual 7–20%. Nothing had changed for users. This is how it was traced, what it cost, and the bug it exposed in the monitoring itself.</p>
      <p className="c-note">Simulated data and a simulated incident, written up the way an analytics team would. Full memo with queries: <a href="https://github.com/lev559/ascend-demo-funnel/blob/main/analytics/reports/05_rca_android_paywall.md" target="_blank" rel="noreferrer">memo 5 in the repo</a>.</p>

      <section>
        <h2>In short</h2>
        <ul>
          <li><b>Cause:</b> an Android web release stopped sending <code>paywall_viewed</code> for about 54 hours. Fewer views, same purchases, so conversion looked better.</li>
          <li><b>Impact:</b> no lost revenue. About 43 paywall views missing; September's Android paywall conversion reads 13.5% instead of 12.4%. The A/B test was safe: its exposures come from the flag SDK.</li>
          <li><b>Found on the way:</b> the alert fired on day 1 and day 3 but <b>missed day 2, the worst one</b>, because a day with zero events had no row at all.</li>
        </ul>
        <figure className="rca-fig"><img src="/case/rca_symptom.webp" alt="Paywall viewers and conversion per day, Sep 8 to Oct 6" loading="lazy" /><figcaption>Paywall views drop on Sep 22–24 while purchases don't, so the rate rises</figcaption></figure>
      </section>

      <section>
        <h2>How it was traced</h2>
        <ol className="rca-steps">{STEPS.map(([h, t]) => <li key={h}><b>{h}</b> {t}</li>)}</ol>
        <figure className="rca-fig"><img src="/case/rca_android.webp" alt="Android commitments, paywall views and checkouts per day" loading="lazy" /><figcaption>The steps before and after the paywall are normal; only the paywall event disappears</figcaption></figure>
        <p><b>Ruled out on the way</b></p>
        <div className="c-scroll"><table className="c-table"><thead><tr><th>Hypothesis</th><th>What the data said</th></tr></thead>
          <tbody>{RULED_OUT.map(([h, t]) => <tr key={h}><td>{h}</td><td>{t}</td></tr>)}</tbody></table></div>
        <p><b>Root cause</b> (simulated scenario): the release lazy-loaded the paywall on Android. The tracking call ran on first render, before the flag SDK had resolved the paywall model, and a guard skipped it. iOS loaded the screen from cache and was unaffected.</p>
      </section>

      <section>
        <h2>Impact</h2>
        <div className="c-scroll"><table className="c-table"><thead><tr><th></th><th>Reported</th><th>Corrected</th></tr></thead><tbody>
          <tr><td>Android paywall viewers, September</td><td>520</td><td>563</td></tr>
          <tr><td>Android paywall → subscription, September</td><td>13.5%</td><td>12.4%</td></tr>
          <tr><td>iOS paywall → subscription, September</td><td>10.8%</td><td>10.8%</td></tr>
          <tr><td>Revenue, subscriptions, refunds</td><td colSpan={2}>Not affected (server-side)</td></tr>
          <tr><td>Paywall-model A/B test</td><td colSpan={2}>Not affected: 58 Android exposures logged by the flag SDK on those days</td></tr>
        </tbody></table></div>
        <p>No backfill: inserting synthetic events would make the raw data lie about what was tracked. The three days are annotated on the boards, and September's Android conversion uses commitments as the denominator.</p>
      </section>

      <section>
        <h2>Why it took two days, and what changed</h2>
        <p>The first alert was read as good news: a conversion jump during a paywall test looks like a winning arm, and nobody checked the denominator. Then the alert stayed silent on the worst day. The rule grouped events by day; a day with no paywall views produced no row, the rate became “missing” instead of 0, and missing values never trigger. Re-run with empty days filled with zeros, it flags all three days and still nothing else in six months.</p>
        <div className="c-scroll"><table className="c-table"><thead><tr><th>Action</th><th>Status</th></tr></thead><tbody>
          <tr><td>Fill empty days with 0 in every daily metric</td><td>Done</td></tr>
          <tr><td>Daily sequence check: checkouts without a paywall view (<a href="/case/sql">SQL Q8</a>)</td><td>Done</td></tr>
          <tr><td>Track the paywall after the model resolves, with the model as a property</td><td>Done in the fix</td></tr>
          <tr><td>Tracking-plan validator on Android and iOS user agents in CI, blocking releases with missing required events</td><td>Planned</td></tr>
          <tr><td>Playbook rule: a jump on one platform is checked against the step before and after before calling a winner</td><td>Done</td></tr>
        </tbody></table></div>
      </section>

      <section>
        <h2>Lessons</h2>
        <ul>
          <li><b>A ratio moves for two reasons.</b> Check the denominator before celebrating; server-side numerators like payments are the anchor.</li>
          <li><b>Adjacent steps are the best control.</b> The step before and after tell you within minutes whether users or events disappeared.</li>
          <li><b>Monitoring has bugs too.</b> The silent day was found only by going through the raw data by hand.</li>
        </ul>
      </section>
      <p className="coh-foot">Quietly is a portfolio demo. Data and incident are simulated.</p>
    </main>
  );
}
