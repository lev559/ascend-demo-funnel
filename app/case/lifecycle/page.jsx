import "../cohorts/cohorts.css";
import "../economics/economics.css";
import CaseBack from "../CaseBack";

export const metadata = {
  title: "Lifecycle emails · Quietly case study",
  description: "Onboarding, renewal and win-back emails for an AI-coach subscription: triggers, copy, metrics, guardrails and holdouts.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

// Each message: who gets it, when, why, how we know it worked, what it must not break.
const FLOW = [
  { id: "welcome", when: "Day 0, 10 min after purchase", who: "Every new subscriber", trigger: "subscription_started", goal: "App sign-in within 24 h",
    guard: "Spam complaints < 0.1%", test: "Always on (transactional)", why: "Only 41% start with their coach in the first 72 hours, and they renew at 73% vs 55%." },
  { id: "nudge1", when: "Day 1, 24 h", who: "No app_login yet", trigger: "subscription_started + no app_login in 24 h", goal: "App sign-in within 48 h",
    guard: "Unsubscribes < 1%", test: "10% holdout", why: "The magic link expires; a second, shorter mail with a fresh link." },
  { id: "firststep", when: "Day 3", who: "Signed in, but no coaching action", trigger: "app_login + no coach_session / plan_step in 72 h", goal: "Activation (72 h action)",
    guard: "Unsubscribes < 1%", test: "10% holdout", why: "Activated subscribers renew at 73% vs 55%." },
  { id: "reminder", when: "3 days before the first full charge", who: "Everyone with an upcoming first renewal or trial end", trigger: "Stripe upcoming invoice", goal: "Refunds and chargebacks down",
    guard: "Accept some extra cancellations: they would have been refunds", test: "Always on (promised on the paywall)", why: "Surprise billing is 76% of 1–2★ reviews in the category." },
  { id: "prerenew", when: "5 days before each renewal", who: "No coaching action in the last 7 days", trigger: "Upcoming invoice + low engagement", goal: "Renewal rate of low-engaged subscribers",
    guard: "Cancellations within 24 h of the charge stay < 8%", test: "20% holdout, read after 2 cycles", why: "“Not using it” is 53% of cancellation reasons." },
  { id: "winback", when: "14 days after the subscription ends", who: "Ended with reason not_using or no reason", trigger: "subscription_ended", goal: "Re-subscribe within 30 days",
    guard: "Refund rate of returners ≤ first-time subscribers", test: "A/B: no discount vs 50% first month, + 10% holdout", why: "Tests whether returners need a price or a reason." },
];

function Email({ from, subject, preview, children, cta, foot }) {
  return (
    <div className="lc-mail">
      <div className="lc-mh"><span className="lc-av">Q</span><div><b>{from}</b><span>{subject}</span><em>{preview}</em></div></div>
      <div className="lc-mb">{children}{cta && <a className="lc-cta">{cta}</a>}{foot && <p className="lc-foot">{foot}</p>}</div>
    </div>
  );
}

export default function Lifecycle() {
  return (
    <main className="case lc">
      <CaseBack page="lifecycle" />
      <div className="c-kicker">Case study · Retention</div>
      <h1>Lifecycle <span>emails</span></h1>
      <p className="c-lead">The retention memo found one lever: people who start with their coach in the first 72 hours renew far more often, and only 41% do. These six messages work on that, plus the two moments where trust is won or lost: the charge reminder and the way back.</p>
      <p className="c-note">A plan, not a running system: copy, triggers and metrics are designed and the events are in the tracking plan; nothing is sent from the demo. Numbers quoted are from the simulated six months.</p>

      <section>
        <h2>The sequence</h2>
        <div className="c-scroll"><table className="c-table lc-t"><thead><tr><th>When</th><th>Who</th><th>Goal</th><th>Guardrail</th><th>Test</th></tr></thead>
          <tbody>{FLOW.map((f) => (<tr key={f.id}><td><b>{f.when}</b><small>{f.trigger}</small></td><td>{f.who}<small>{f.why}</small></td><td data-l="Goal">{f.goal}</td><td data-l="Guardrail">{f.guard}</td><td data-l="Test">{f.test}</td></tr>))}</tbody></table></div>
      </section>

      <section>
        <h2>Three of the messages</h2>
        <div className="lc-mails">
          <div>
            <div className="lc-tag">Day 0 · onboarding</div>
            <Email from="Ines from Quietly" subject="Your first step is waiting in the app" preview="It's the one we picked together: ten minutes tonight." cta="Open my plan">
              <p>Hi Lev,</p>
              <p>Your plan is saved, and the first step is the one we agreed on: <b>ten minutes tonight on the dashboard you liked building</b>. Open the app and I'll pick up the conversation where we left it.</p>
              <p>No password: this button signs you in on your phone.</p>
            </Email>
            <p className="lc-note">The coach's voice, the person's own plan, one action. The magic link removes the step where most people drop: creating a login.</p>
          </div>
          <div>
            <div className="lc-tag">Day 3 · only if nothing happened yet</div>
            <Email from="Ines from Quietly" subject="Ten minutes tonight?" preview="Tap one: I'll adjust the plan to it.">
              <p>Hi Lev, the week got away, that's normal. Which is true?</p>
              <div className="lc-opts"><span>Tonight works</span><span>Not this week</span><span>The plan doesn't fit</span></div>
              <p>Each answer opens the app with the plan adjusted: a later start, or a smaller first step.</p>
            </Email>
            <p className="lc-note">One tap instead of “come back”. “The plan doesn't fit” is the most useful answer: it goes to the coach as feedback and to us as a signal.</p>
          </div>
          <div>
            <div className="lc-tag">3 days before the charge · always</div>
            <Email from="Quietly" subject="Your plan renews on 14 December for $39.99" preview="Nothing to do if you're staying. Two taps if you're not."
              cta="Manage my plan" foot="You chose the 4-week plan with an intro price on 16 November. Cancel any time; the 30-day guarantee still applies.">
              <p>Hi Lev, a heads-up so nothing surprises you:</p>
              <ul><li>On <b>14 December</b> your 4-week plan renews at <b>$39.99</b>.</li><li>So far: 6 sessions with Ines, 4 of 5 plan steps done.</li></ul>
              <p>Staying? Nothing to do. Not for you? Cancel in two taps below.</p>
            </Email>
            <p className="lc-note">Promised on the paywall. It will cost a few renewals and save more in refunds, chargebacks and reviews. The guardrail is set so that's measured, not assumed.</p>
          </div>
        </div>
      </section>

      <section>
        <h2>How it would be measured</h2>
        <ul>
          <li><b>Events</b> from the email tool, server-side: <code>email_sent</code>, <code>email_opened</code>, <code>email_clicked</code>, <code>email_unsubscribed</code>, each with <code>message_id</code> and the user id, so they join the app events in Mixpanel.</li>
          <li><b>Holdouts</b> on everything that isn't transactional: opens and clicks say an email was read, only a holdout says it changed behaviour.</li>
          <li><b>Primary read</b> for the onboarding pair: activation in 72 h and renewal into period 2, treatment vs holdout. At ~160 new subscribers a month a 10% holdout is small, so the read is directional until it pools 3 months.</li>
          <li>Opens are noisy since Apple Mail Privacy Protection; clicks and downstream events are the metric, opens only a health check.</li>
        </ul>
        <p className="c-note">See the effect on payback in the <a href="/case/economics">unit-economics calculator</a>: move the activation and renewal sliders.</p>
      </section>
      <p className="coh-foot">Quietly is a portfolio demo. Names, dates and amounts in the mockups are examples.</p>
    </main>
  );
}
