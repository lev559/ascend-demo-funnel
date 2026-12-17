"use client";
// Interactive unit-economics model: CAC -> cumulative LTV -> payback, by channel.
// A simplified 4-week-cycle model calibrated to the simulated six months (analytics/reports/02_unit_economics.md):
// it lands within ~10% of the simulated LTV and CAC; the memo, not this toy, is the source of record.
import { useMemo, useState } from "react";
import CaseBack from "../CaseBack";

const CHANNELS = {
  meta: { label: "Meta", cpv: 0.92, cvr: 1.71, p2: 45 },
  tiktok: { label: "TikTok", cpv: 0.55, cvr: 1.27, p2: 45 },
  google: { label: "Google", cpv: 1.45, cvr: 2.55, p2: 40 },   // Google subscribers renew less in the simulation
};
const BASE = { first: 20, price: 39.99, p2: 45, decay: 60, activation: 41, upsell: 2.2, refund: 3 };
// renewal into period 2 for activated vs not (memo 3): 73% vs 55%; the slider scales the blended base by this mix
const ACT_HI = 0.73, ACT_LO = 0.55, ACT_NOW = 0.41;
const DAYS = 180, CYCLE = 28;

function Slider({ label, value, min, max, step, onChange, fmt, hint }) {
  return (
    <label className="ue-sl">
      <span className="ue-slh"><b>{label}</b><em>{fmt(value)}</em></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export default function Economics() {
  const [ch, setCh] = useState("meta");
  const [cpv, setCpv] = useState(CHANNELS.meta.cpv);
  const [cvr, setCvr] = useState(CHANNELS.meta.cvr);
  const [p, setP] = useState(BASE);
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const pick = (k) => { setCh(k); setCpv(CHANNELS[k].cpv); setCvr(CHANNELS[k].cvr); setP((x) => ({ ...x, p2: CHANNELS[k].p2 })); };
  const reset = () => { setP(BASE); pick(ch); };

  const m = useMemo(() => {
    const cac = cpv / (cvr / 100);
    const mix = (a) => a * ACT_HI + (1 - a) * ACT_LO;
    const p2 = Math.min(0.98, (p.p2 / 100) * mix(p.activation / 100) / mix(ACT_NOW));
    const day0 = p.first * (1 - p.refund / 100) + p.upsell;
    const curve = []; let cum = day0, surv = p2, k = 0;
    for (let d = 0; d <= DAYS; d++) {
      if (d > 0 && d % CYCLE === 0) { cum += surv * p.price; surv *= p.decay / 100; k++; }
      curve.push(cum);
    }
    const payback = curve.findIndex((v) => v >= cac);
    return { cac, p2, curve, payback, ltv90: curve[90], ltv180: curve[DAYS], roas30: curve[30] / cac, ratio: curve[DAYS] / cac };
  }, [cpv, cvr, p]);

  // chart
  const W = 640, H = 260, pad = { l: 44, r: 16, t: 14, b: 28 };
  const ymax = Math.max(m.cac, m.curve[DAYS]) * 1.15;
  const x = (d) => pad.l + (d / DAYS) * (W - pad.l - pad.r);
  const y = (v) => H - pad.b - (v / ymax) * (H - pad.t - pad.b);
  const path = m.curve.map((v, d) => `${d ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = [0, 30, 60, 90, 120, 150, 180];
  const yt = Array.from({ length: 5 }, (_, i) => Math.round((ymax / 4) * i / 10) * 10);
  const money = (v) => "$" + v.toFixed(v < 100 ? 2 : 0);

  return (
    <main className="case ue">
      <CaseBack page="economics" />
      <div className="c-kicker">Case study · Unit economics</div>
      <h1>CAC, LTV and <span>payback</span></h1>
      <p className="c-lead">Move the sliders to see when a channel pays back. Defaults come from six months of simulated data; the model is a simplified 4-week subscription, calibrated to land within about 10% of the full analysis.</p>

      <div className="ue-tabs">{Object.entries(CHANNELS).map(([k, c]) => (
        <button key={k} className={k === ch ? "on" : ""} onClick={() => pick(k)}>{c.label}</button>))}
        <button className="ue-reset" onClick={reset}>Reset</button></div>

      <div className="ue-kpis">
        <div><b>{money(m.cac)}</b>CAC</div>
        <div><b>{m.payback >= 0 ? `day ${m.payback}` : `> ${DAYS} d`}</b>Payback</div>
        <div><b>{money(m.ltv90)}</b>LTV at day 90</div>
        <div><b>{m.ratio.toFixed(2)}×</b>LTV : CAC at day 180</div>
      </div>

      <figure className="ue-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cumulative LTV per subscriber against CAC of ${money(m.cac)}; payback ${m.payback >= 0 ? "on day " + m.payback : "after day " + DAYS}`}>
          {yt.map((v) => <g key={v}><line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="g" /><text x={pad.l - 6} y={y(v) + 4} textAnchor="end">${v}</text></g>)}
          {ticks.map((d) => <text key={d} x={x(d)} y={H - 8} textAnchor="middle">{d}</text>)}
          <line x1={pad.l} x2={W - pad.r} y1={y(m.cac)} y2={y(m.cac)} className="cac" />
          <text x={W - pad.r} y={y(m.cac) - 6} textAnchor="end" className="lbl">CAC {money(m.cac)}</text>
          <path d={path} className="ltv" />
          {m.payback >= 0 && <g><circle cx={x(m.payback)} cy={y(m.curve[m.payback])} r="5" className="pb" />
            <text x={x(m.payback) + 8} y={y(m.curve[m.payback]) + 16} className="lbl">pays back, day {m.payback}</text></g>}
          <text x={W - pad.r} y={y(m.curve[DAYS]) - 8} textAnchor="end" className="lbl">LTV {money(m.curve[DAYS])}</text>
        </svg>
        <figcaption>Cumulative net revenue per subscriber (solid) against the cost to acquire one (dashed). Steps are the 4-weekly renewals. Days since subscription.</figcaption>
      </figure>

      <div className="ue-grid">
        <section className="ue-box"><h3>Acquisition</h3>
          <Slider label="Cost per landing visitor" value={cpv} min={0.2} max={2.5} step={0.01} onChange={setCpv} fmt={(v) => "$" + v.toFixed(2)} />
          <Slider label="Visitor → subscriber" value={cvr} min={0.5} max={4} step={0.01} onChange={setCvr} fmt={(v) => v.toFixed(2) + "%"} hint="Funnel conversion: the lever the A/B tests move" />
        </section>
        <section className="ue-box"><h3>Monetisation</h3>
          <Slider label="First charge (intro price)" value={p.first} min={0} max={40} step={0.5} onChange={set("first")} fmt={(v) => "$" + v.toFixed(2)} hint="$0 = trial" />
          <Slider label="Renewal price, every 4 weeks" value={p.price} min={9.99} max={59.99} step={1} onChange={set("price")} fmt={(v) => "$" + v.toFixed(2)} />
          <Slider label="Upsell revenue per subscriber" value={p.upsell} min={0} max={8} step={0.1} onChange={set("upsell")} fmt={(v) => "$" + v.toFixed(2)} />
          <Slider label="Refunds of the first charge" value={p.refund} min={0} max={15} step={0.5} onChange={set("refund")} fmt={(v) => v + "%"} />
        </section>
        <section className="ue-box"><h3>Retention</h3>
          <Slider label="App activation in 72 h" value={p.activation} min={10} max={90} step={1} onChange={set("activation")} fmt={(v) => v + "%"}
            hint={`Activated renew at 73% vs 55% (memo 3). Renewal into period 2 now: ${(m.p2 * 100).toFixed(0)}%`} />
          <Slider label="Renewal into period 2, at 41% activation" value={p.p2} min={15} max={85} step={1} onChange={set("p2")} fmt={(v) => v + "%"} />
          <Slider label="Each later renewal keeps" value={p.decay} min={30} max={95} step={1} onChange={set("decay")} fmt={(v) => v + "%"} hint="Share of the previous period that renews again" />
        </section>
      </div>

      <div className="c-note ue-try">
        <b>Try:</b> on Meta, raise visitor → subscriber from 1.71% to 1.88% (+10%, the size of a good A/B win). Payback jumps from day 84 to day 56, because renewals arrive in 4-week steps and a small CAC cut can clear a whole step. On Google, renewals are weaker and payback only comes on day 140; the onboarding emails in the <a href="/case/lifecycle">lifecycle plan</a> work on that side of the curve.
      </div>
      <p className="coh-foot">Simplified model: every subscriber is on a 4-week cycle; trials, 12-week and annual plans are folded into the blended renewal rates. Simulated data, not real users.</p>
    </main>
  );
}
