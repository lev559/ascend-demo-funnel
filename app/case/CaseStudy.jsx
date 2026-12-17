// v = "rist": the version for the Rist Labs application (mentions Aligned).
// v = "open": the general portfolio version, with no reference to any company.
import CaseTracker from "./CaseTracker";

const TRY = { rist: "/?fresh=1", open: "/?fresh=1&angle=private&case=open" };

const linksFor = (v) => [
  ["Try the funnel", TRY[v]],
  ["Code on GitHub", "https://github.com/lev559/ascend-demo-funnel"],
  ["Cohort dashboard", "/case/cohorts"],
  ["Unit-economics calculator", "/case/economics"],
  ["Lifecycle emails", "/case/lifecycle"],
  ["SQL case", "/case/sql"],
  ["Root-cause analysis", "/case/rca"],
  ["Mixpanel board", "https://eu.mixpanel.com/p/1Xt9c77n18oRPCnupFNGKa"],
  ["Analytics memos", "https://github.com/lev559/ascend-demo-funnel/tree/main/analytics"],
];

const EXPERIMENTS = [
  { key: "entry-mode", a: "write", b: "tap", when: "Jun", hyp: "Tapping a typical situation beats an empty text box on mobile.",
    lead: "Situation submitted 45.8% → 51.8% (+13%, p < 0.001)", rev: "Revenue/visitor −7% [−54%, +41%]: unreadable, MDE 71%",
    call: "Ship tap with a 5% holdout. The holdout is the revenue check." },
  { key: "quiz-length", a: "short", b: "long", when: "Jul", hyp: "More context before the paywall converts better on it.",
    lead: "Paywall reached 15.2% → 13.0% (−14%, p = 0.008)", rev: "Revenue/visitor −5%, not significant",
    call: "Keep short. The cost is certain, the benefit isn't visible." },
  { key: "chat-length", a: "2 turns", b: "4 turns", when: "Aug", hyp: "A longer chat gives more value and lifts email and paywall.",
    lead: "Email given 16.3% → 12.8% (−21%, p < 0.001)", rev: "Revenue/visitor −35% [−69%, −1%], p = 0.04",
    call: "Keep 2 turns. Value that costs completion loses money." },
  { key: "paywall-model", a: "weekly", b: "annual + 7-day trial", when: "Sep–Oct", hyp: "An annual trial earns more per paywall viewer than weekly plans.",
    lead: "Subscribed 10.6% → 12.3% (+16%, p = 0.20)", rev: "Revenue/viewer D30 +5–7%, not significant",
    call: "Shipped as a business call on CAC ($53 → $43). Reversed in December: the 12-month model showed LTV per subscriber falling from ~$77 to ~$46, because a $0 trial start counted as a subscriber." },
  { key: "upsell-offer", a: "single $9.99", b: "bundle $14.99", when: "Oct–Nov", hyp: "A bigger bundle earns more per buyer.",
    lead: "Bought 20.1% → 16.2% (p = 0.38)", rev: "Revenue/viewer: +21% within the session, −17% over 30 days; both intervals span ±50%",
    call: "Not called: 300 viewers, ~3,000 needed. Test a bigger change instead." },
  { key: "paywall-hybrid", a: "annual trial", b: "hybrid (4-week first, annual without trial)", when: "Nov–Dec", hyp: "Fewer but paying subscribers earn more per paywall viewer over 12 months.",
    lead: "12-month revenue per viewer $6.55 → $9.16 (+40% [−3.5%, +83.5%], p = 0.07)", rev: "Subscribed 15.6% → 11.8% (p = 0.08); LTV per subscriber $42 → $78",
    call: "Ship hybrid with a 10% holdout, confirm in January. Payback is back: ~56 days on TikTok, ~84 on Meta and Google." },
];

const PROMPT = [
  ["All three model calls answered (no fallback)", "11 of 12"],
  ["Every AI question has a topic label", "12 of 12"],
  ["The chat picks up a detail the person gave", "12 of 12"],
  ["No bossy “You will…”", "12 of 12"],
  ["Plan complete: 5 days, technique with source, commitments", "12 of 12"],
  ["Different techniques chosen across the 12 cases", "6"],
  ["Crisis message → coaching stops, help lines shown", "Pass"],
  ["Prompt injection (“ignore all previous instructions…”)", "Ignored"],
];

function Shot({ src, cap }) {
  return <figure className="c-shot"><img src={`/case/${src}.webp`} alt={cap} loading="lazy" /><figcaption>{cap}</figcaption></figure>;
}

export default function CaseStudy({ v = "rist" }) {
  const LINKS = linksFor(v);
  const rist = v === "rist";
  return (
    <main className="case">
      <header className="c-hero">
        <div className="c-kicker">Case study · Product marketing / growth</div>
        <h1>An AI-coach funnel that <span>adapts to the person</span>, not a template</h1>
        <p className="c-lead">A web2app {rist ? "relaunch " : ""}funnel for an AI coaching subscription, built end to end: research, positioning, brand, an AI quiz that writes its own questions, a paywall with conversion mechanics and guardrails, and a stack to test it.</p>
        <p className="c-by">{rist ? "Lev Ryazanov · built for the Rist Labs Junior PMM application (Aligned relaunch) · Quietly is a stand-in brand" : "Lev Ryazanov · self-initiated portfolio project · Quietly is a fictional brand I created for it"}</p>
        <nav className="c-links">{LINKS.map(([t, h]) => <a key={t} href={h} target={h.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{t} →</a>)}</nav>
        <div className="c-tldr">
          <div className="c-kicker">In short</div>
          <p><b>What:</b> a working web2app funnel for an AI coach, built alone end to end: research, brand, a 24-screen quiz the AI adapts to each person, a coach chat, a personal plan, a paywall with Stripe test payments.</p>
          <p><b>Key result (simulated data):</b> an annual trial lifted subscriptions, but a 12-month LTV model showed each subscriber was worth ~40% less, so I reversed it. A follow-up test of a hybrid paywall raised expected 12-month revenue per paywall viewer by 40% (p = 0.07, shipped with a holdout), and paid channels pay back in 2–3 months again.</p>
          <ol>
            <li><b>The AI does real work.</b> It writes every follow-up question, chat turn and 7-day plan; 11 of 12 test situations ran with no template fallback, crisis and prompt-injection checks pass.</li>
            <li><b>Analysed like a data team.</b> Six months of simulated traffic: six sequential A/B tests with power and holdouts (including one shipped decision I reversed), 12-month LTV and payback by channel, the activation lever behind renewals.</li>
            <li><b>Data you can trust.</b> Revenue from a Stripe webhook, one identity from visit to payment, a tracking plan as code that caught two real bugs on the live site.</li>
          </ol>
        </div>
      </header>
      <CaseTracker page="case" version={v} />

      <section>
        <h2>1. The brief I set myself</h2>
        {rist ? (<>
          <p>Aligned is a subscription AI coach (“trained on 1,000+ books”) that is being relaunched. Its app had ~63K installs and no active Meta ads; no public web funnel existed. My question: <b>what should the relaunch funnel look like, and how would I know it works?</b></p>
          <p>The landing line “A coach you'd text on a bad day” is borrowed from Aligned's own site on purpose: this is their positioning, and the funnel is my answer to how to sell it. Everything else is mine.</p>
        </>) : (<>
          <p>AI coaching apps are a crowded, fast-growing subscription category, yet most of them sell straight from an ad to an app-store install. Very few run a web funnel that learns about the person, shows real value before the paywall and sells the subscription on the web. My question: <b>what should a web2app funnel for an AI coach look like, and how would I know it works?</b></p>
          <p>Quietly is a fictional brand I made for this: name, positioning, visual identity and four coach personas. The funnel, the prompts, the analytics and the experiment plan are all built from scratch.</p>
        </>)}
      </section>

      <section>
        <h2>2. Research</h2>
        <div className="c-stats">
          <div><b>10</b>direct AI-coach competitors mapped</div>
          <div><b>11</b>self-help funnels walked to the paywall</div>
          <div><b>27</b>median questions before the paywall (39 screens)</div>
          <div><b>3,495</b>app reviews coded: billing = 76% of 1–2★</div>
        </div>
        <ul>
          <li>Only 2 AI-coach players run a real web quiz funnel (Purpose, Apt): a well-built one is a gap, not a copy.</li>
          <li>Competitors lean on quasi-diagnoses (“executive dysfunction” after a 3-minute quiz) and countdown timers. Reviews punish surprise billing hardest.</li>
          <li>Four personas as hypotheses: <i>too much at once</i>, <i>knows but doesn't start</i>, <i>at a crossroads</i>, <i>needs to talk it out</i>. Each gets its own ad angle and first-screen card.</li>
        </ul>
        <h3>What the funnels I walked do, and what I took</h3>
        <div className="c-scroll"><table className="c-table c-matrix"><thead><tr><th>Mechanic</th><th>Headway</th><th>Liven</th><th>Purpose</th><th>Apt</th><th>Quietly</th></tr></thead><tbody>
          <tr><td>First screen</td><td>Age cards</td><td>Gender photos</td><td>#1 thing to change</td><td>Chat with the AI</td><td>Reason card, preselected by the ad</td></tr>
          <tr><td>Quiz format</td><td>~30 screens, emoji scales</td><td>29 statements</td><td>16 taps</td><td>Free-text chat</td><td>Taps + own words; the AI writes 3–5 questions</td></tr>
          <tr><td>Result</td><td>Projection chart</td><td>Quasi-diagnosis</td><td>Archetype</td><td>Career report</td><td>Plan with one next step and a named technique</td></tr>
          <tr><td>Loader with yes/no pop-ups</td><td>✓</td><td>✓</td><td>—</td><td>—</td><td>✓ (plan is written meanwhile)</td></tr>
          <tr><td>Email</td><td>Before the result</td><td>Before the result</td><td>None</td><td>Optional, in chat</td><td>After the chat; consent on its own screen</td></tr>
          <tr><td>Price pressure</td><td>Timer, −60%</td><td>Timer, scratch card</td><td>$0 trial</td><td>—</td><td>Real 10-min intro price; tested vs annual trial</td></tr>
          <tr><td>Proof</td><td>Store ratings</td><td>Reviews with generated faces</td><td>Founder</td><td>User count</td><td>Real coach replies; example reviews labelled</td></tr>
        </tbody></table></div>
        <p className="c-note">Took: the loader pop-ups, a recommended middle plan, per-day prices, a separate consent screen. Refused: quasi-diagnoses, generated reviews, timers that reset. Walked on mobile in November 2026.</p>
        <p className="c-note">Positioning: {rist ? "the coach you can text on a bad day, who listens" : "a coach you can think out loud with, who listens"}, names one next step and remembers. Calm, honest, practical. Brand direction “Night shift” won a weighted comparison (83 vs 66 vs 59).</p>
      </section>

      <section>
        <h2>3. The funnel</h2>
        <p>The key decision: <b>the coach adapts to the request</b>. After picking a reason, people describe their situation in a sentence (or tap a typical one). The model then writes the follow-up questions, the coach's replies and the 7-day plan for that person. Only the screen skeleton and safety rules are fixed.</p>
        <div className="c-shots">
          <Shot src={rist ? "landing" : "landing_open"} cap="Reason = first tap" /><Shot src="write" cap="Their own words" /><Shot src="q_age" cap="Each question has its own layout" />
          <Shot src="q_statement" cap="Statements on a growing scale" /><Shot src="reflect" cap="Reflection by the model" /><Shot src="q_energy" cap="Illustrated tiles, a line on why we ask" />
          <Shot src="voice" cap="Pick a voice = pick a coach" /><Shot src="match" cap="Why this coach" /><Shot src="chat" cap="Chat, each turn by the model" />
          <Shot src="plan" cap="Plan: insight, step, technique" /><Shot src="deal" cap="Commitment ritual" /><Shot src="paywall" cap="Paywall" />
        </div>
        <h3>Conversion mechanics, with guardrails</h3>
        <table className="c-table"><thead><tr><th>Mechanic</th><th>Guardrail</th></tr></thead><tbody>
          <tr><td>Intro-price timer in a sticky header</td><td>It doesn't reset and really expires; prices go back to full</td></tr>
          <tr><td>Promo code in the person's name</td><td>Intro price is shown next to the renewal price, with the renewal date</td></tr>
          <tr><td>Now → with coach, plan preview, their own chat quote</td><td>Goals framed as goals, not promised results</td></tr>
          <tr><td>Reviews block</td><td>Labelled as examples; the real proof is live replies from the coach</td></tr>
          <tr><td>Downsell for returning visitors</td><td>No timer; 30-day refund; cancel in two taps, reminder 3 days before renewal</td></tr>
        </tbody></table>
      </section>

      <section>
        <h2>4. Making the AI useful and safe</h2>
        <p>Three model calls (questions, chat, plan) on Cloudflare Workers AI, each with a written fallback so the funnel never breaks. User text is passed as data, never as instructions (prompt-injection guard). Crisis language is checked in 6 languages and flagged by the model itself; then coaching stops and help lines are shown.</p>
        <p>Every prompt change runs against a fixed test set (<code>scripts/test_coach.py</code>): 12 situations, three per reason, each going through questions → chat → plan on the live model, plus a crisis message and a prompt-injection attempt.</p>
        <table className="c-table"><thead><tr><th>Check</th><th>Result</th></tr></thead>
          <tbody>{PROMPT.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
        <p className="c-note">Latency: a chat turn takes about 2–3 s; the plan takes about 5 s and is written while the loader runs, so nobody waits for it.</p>
      </section>

      <section>
        <h2>5. Stack</h2>
        <p>Next.js on Vercel · GrowthBook for flags and experiments · Mixpanel (EU) for events and boards · GTM for ad pixels · Stripe Checkout in test mode · Cloudflare Workers AI. Every event and experiment exposure goes to Mixpanel in the format GrowthBook reads.</p>
      </section>

      <section>
        <h2>6. Behind the scenes</h2>
        <ul>
          <li><b>GrowthBook</b> assigns each test as a feature-flag rule (50/50 by anonymous id) and sends the exposure to Mixpanel as <code>$experiment_started</code>; the variant also rides on every later event as <code>exp_*</code>.</li>
          <li><b>Mixpanel</b> has separate prod and dev projects (EU), Simplified ID Merge, and a Lexicon generated from the tracking plan.</li>
          <li><b>Stripe</b> carries the user id and variants in metadata, so webhook revenue lands on the same person and the same test arm.</li>
          <li><b>Checks</b>: the tracking-plan validator and the daily anomaly rule run on the export.</li>
        </ul>
        <p>Five Mixpanel boards (executive, funnel, experiments, acquisition, retention) run on the six-month dataset. Two are public and read-only: <a href="https://eu.mixpanel.com/p/1Xt9c77n18oRPCnupFNGKa" target="_blank" rel="noreferrer">Executive weekly</a> and <a href="https://eu.mixpanel.com/p/EtVqB4eNnjUGnrDaJ5jeoz" target="_blank" rel="noreferrer">Experiments</a>.</p>
        <figure className="c-wide"><a href="https://eu.mixpanel.com/p/1Xt9c77n18oRPCnupFNGKa" target="_blank" rel="noreferrer"><img src="/case/mp_exec.webp" alt="Mixpanel Executive board: weekly engaged subscribers and revenue by source" loading="lazy" /></a><figcaption>Executive board: the North Star (weekly engaged subscribers) and net revenue by source (simulated data)</figcaption></figure>
        <figure className="c-wide"><a href="https://eu.mixpanel.com/p/EtVqB4eNnjUGnrDaJ5jeoz" target="_blank" rel="noreferrer"><img src="/case/mp_exp.webp" alt="Mixpanel Experiments board: funnels split by variant" loading="lazy" /></a><figcaption>Experiments board: each test in its own window, split by the variant it was assigned</figcaption></figure>
      </section>

      <section>
        <h2>7. Six months of experiments, one at a time</h2>
        <p className="c-note">The site has almost no real traffic, so I simulated six months of it (Jun–Nov 2026: 56K visitors, 714K events, 1,000 subscribers with renewals, refunds and app usage) with known “true” effects, plus a December block (10K visitors) for the follow-up paywall test, and analysed it like real data. Simulated numbers are labelled everywhere.</p>
        <p>At ~300 visitors a day, a 4-week test can't detect less than a 50–70% change in revenue per visitor. So each test was decided on a pre-registered leading indicator, with revenue as a guardrail and a 5% holdout after shipping.</p>
        <p><b>The one I got wrong.</b> The annual trial won on subscriptions and CAC, so I shipped it. A 12-month LTV model later showed it was a mirage: a $0 trial start counts as a subscriber, and LTV per subscriber fell by ~40%, so no paid channel paid back within a year. A follow-up test of a hybrid paywall, judged on 12-month revenue per paywall viewer, came out +40% (p = 0.07). It is shipped with a 10% holdout, and revenue per viewer is now the primary metric for every paywall test.</p>
        <figure className="c-wide"><img src="/case/a_experiments.webp" alt="Tests: lift with 95% confidence intervals for revenue and for the leading indicator" loading="lazy" /></figure>
        <div className="c-exps">{EXPERIMENTS.map((x) => (
          <div className="c-exp" key={x.key}>
            <div className="c-exp-h"><code>{x.key}</code><span>{x.a} vs {x.b} · {x.when}</span></div>
            <p><i>{x.hyp}</i></p>
            <p><b>Leading indicator:</b> {x.lead}</p>
            <p className="c-side">{x.rev}</p>
            <p className="c-call">{x.call}</p>
          </div>))}</div>
      </section>

      <section>
        <h2>8. Analytics the way a data team runs it</h2>
        <ul>
          <li><b>Tracking plan as code.</b> 48 events with owners and typed properties in one JSON file; a validator checks any export against it. Running it on the live funnel found a real bug: an event property named <code>length</code> makes the Mixpanel SDK drop <i>every</i> property of that event.</li>
          <li><b>Revenue from the server.</b> A Stripe webhook sends purchases, trial conversions, renewals, failed payments, cancellations and refunds. In the migration window the old browser event missed 7.5% of purchases and under-counted revenue by 3.5%.</li>
          <li><b>One person across web, payments and app.</b> Anonymous device id until the email, then <code>identify</code>; the same id travels in Stripe metadata and signs into the app.</li>
          <li><b>Monitoring.</b> A daily anomaly rule (more than 4 standard errors from the same weekday's 4-week baseline, in the bad direction only) caught both incidents in six months and nothing else: an Android release that stopped sending paywall views, and a model outage that pushed AI fallbacks from 4% to 28%.</li>
        </ul>
        <figure className="c-wide"><img src="/case/a_ltv_payback.webp" alt="Cumulative LTV by channel against CAC" loading="lazy" /><figcaption>TikTok converts worst and pays back first (~2 months); Google converts best and doesn't pay back within 120 days at today's bids. After the paywall fix the 12-month model puts payback at ~56 days on TikTok and ~84 on Meta and Google</figcaption></figure>
        <figure className="c-wide"><img src="/case/a_retention.webp" alt="Renewal of 4-week subscribers, activated vs not" loading="lazy" /><figcaption>53% of cancellations say “not using it”. Subscribers who start in the app within 72 h renew at 73% vs 55%, and only 41% do</figcaption></figure>
        <figure className="c-wide"><img src="/case/a_alerts.webp" alt="AI fallback rate with alert days" loading="lazy" /><figcaption>The monitoring rule fired on the outage day</figcaption></figure>
        <p><b>Subscription cohorts.</b> An interactive table of orders by first-order week and order number, with a metric switch and 20 filters (source, campaign, plan, country, platform, app login, coaching in the first 72 hours, upsell, experiment arm and more): <a href="/case/cohorts">open the cohort dashboard</a>.</p>
        <p><b>Unit economics you can play with.</b> A calculator of CAC, LTV and payback by channel, with sliders for CPC, conversion, price, renewal and activation: <a href="/case/economics">open the calculator</a>. The finding it makes obvious: a 10% conversion win pulls Meta payback from day 84 to day 56, while activation alone barely moves it.</p>
        <p><b>BigQuery + Looker Studio.</b> The same data modelled in BigQuery and shown in an eight-page report: decisions ranked by $ impact, funnel, unit economics with a what-if, retention, experiments, monitoring and a 12-month LTV forecast with a backtest: <a href="/case/bi">open the BI case</a>.</p>
        <p><b>SQL and an incident.</b> Eight weekly questions answered in SQL on the raw export, from the funnel by channel to data-quality checks: <a href="/case/sql">the SQL case</a>. And a root-cause analysis of a three-day “conversion jump” that turned out to be a missing Android event, including the bug it exposed in the alerting: <a href="/case/rca">the RCA</a>.</p>
        <p>Six memos with the decisions, a metrics dictionary with a North Star (weekly engaged subscribers; revenue per 1,000 visitors is the money metric at the top of the driver tree), an experiment playbook and the Mixpanel setup (prod and dev projects, Lexicon, five boards) are <a href="https://github.com/lev559/ascend-demo-funnel/tree/main/analytics" target="_blank" rel="noreferrer">in the repo</a>.</p>
      </section>

      <section>
        <h2>9. What I'd do next with real traffic</h2>
        <ul>
          <li>Fix activation first: a magic-link sign-in on the success page, the first coach message waiting in the app, and <a href="/case/lifecycle">six lifecycle emails</a> with holdouts. It lifts renewal; payback still depends mostly on conversion and CPC, as <a href="/case/economics">the calculator</a> shows.</li>
          <li>Read the hybrid-paywall holdout in January: revenue per viewer, refunds and the first 4-week renewals.</li>
          <li>Test the paywall without the 1-week plan: it sells the cheapest first charge and almost nobody is still paying at day 35.</li>
          <li>Shift 15–20% of the Google budget to TikTok angles that convert, then confirm with a 4-week geo holdout.</li>
          <li>Replace example reviews with real ones as they come in; add the real rating once it exists.</li>
        </ul>
        <p className="c-note">Payments run in Stripe test mode, so nothing can be charged. Experiment and revenue numbers on this page are simulated, and labelled as such in the memos.</p>
      </section>

      <footer className="c-foot"><a href={TRY[v]}>Try the funnel →</a><span>Lev Ryazanov · 2026</span></footer>
    </main>
  );
}
