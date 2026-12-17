"use client";
// Subscription payment cohorts: cohort week (first order) x order number, with a metric switch and filters.
// Data: /case/cohorts.json, built by scripts/cohorts_v3.py from the simulated v3 dataset.
import { useEffect, useMemo, useRef, useState } from "react";
import CaseTracker from "../CaseTracker";

const DIMS = [
  ["src", "Source"], ["cmp", "Campaign"], ["ang", "Ad angle"], ["plan", "Plan"], ["trial", "Trial"], ["pw", "Paywall model"],
  ["cc", "Country"], ["age", "Age"], ["pf", "Platform"], ["l1", "App login, day 1"], ["l7", "App login, 7 days"],
  ["coach", "Coach"], ["rsn", "Reason"], ["fc", "First charge"], ["act", "Coached in 72 h"], ["ses", "Sessions, 14 days"],
  ["up", "Upsell bought"], ["em", "Test: entry"], ["ql", "Test: quiz"], ["cl", "Test: chat"],
];
const STATUS = { a: "approved", r: "refunded", f: "failed" };
const METRICS = {
  orders: { label: "Orders", fmt: (v) => v.toLocaleString("en-US") },
  revenue: { label: "Revenue, USD", fmt: (v) => "$" + Math.round(v).toLocaleString("en-US") },
  share: { label: "% of order 1", fmt: (v) => (v * 100).toFixed(v < 0.1 ? 1 : 0) + "%" },
};
const PLAN_NAMES = { "1w": "1 week", "4w": "4 weeks", "12w": "12 weeks", year: "Year, 7-day trial", month: "Month", "4w_back": "4 weeks (downsell)" };

function MultiSelect({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => { if (open) { setDraft(value); setQ(""); } }, [open]);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close);
  }, []);
  const all = draft.length === options.length;
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
  const summary = value.length === options.length ? "(All)" : value.length === 1 ? options.find((o) => o.v === value[0])?.label : `${value.length} selected`;
  return (
    <div className="coh-f" ref={ref}>
      <span className="coh-fl">{label}</span>
      <button className={`coh-sel ${value.length !== options.length ? "on" : ""}`} onClick={() => setOpen(!open)}>{summary}<i>▾</i></button>
      {open && (
        <div className="coh-pop">
          {options.length > 6 && <input className="coh-q" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />}
          <label className="coh-opt"><input type="checkbox" checked={all} onChange={() => setDraft(all ? [] : options.map((o) => o.v))} />(All)</label>
          <div className="coh-opts">{shown.map((o) => (
            <label key={o.v} className="coh-opt"><input type="checkbox" checked={draft.includes(o.v)}
              onChange={() => setDraft(draft.includes(o.v) ? draft.filter((x) => x !== o.v) : [...draft, o.v])} />{o.label}<em>{o.n}</em></label>))}</div>
          <div className="coh-pb"><button onClick={() => setOpen(false)}>Cancel</button>
            <button className="ok" disabled={!draft.length} onClick={() => { onChange(draft); setOpen(false); }}>Apply</button></div>
        </div>)}
    </div>
  );
}

export default function Cohorts() {
  const [data, setData] = useState(null);
  const [metric, setMetric] = useState("orders");
  const [filters, setFilters] = useState({});
  const [status, setStatus] = useState(["a", "r", "f"]);
  const [range, setRange] = useState([null, null]);
  const [back, setBack] = useState("/case");
  useEffect(() => {
    fetch("/case/cohorts.json").then((r) => r.json()).then(setData);
    try { if (sessionStorage.getItem("dw_case") === "open" || document.referrer.includes("/case-study")) setBack("/case-study"); } catch {}
  }, []);

  const options = useMemo(() => {
    if (!data) return {};
    const o = {};
    for (const [k] of DIMS) {
      const c = {}; data.rows.forEach((r) => { c[r[k]] = (c[r[k]] || 0) + 1; });
      o[k] = Object.keys(c).sort().map((v) => ({ v, n: c[v], label: k === "plan" ? PLAN_NAMES[v] || v : v }));
    }
    return o;
  }, [data]);
  const weeks = useMemo(() => (data ? [...new Set(data.rows.map((r) => r.w))].sort() : []), [data]);

  const table = useMemo(() => {
    if (!data) return null;
    const [w0, w1] = [range[0] || weeks[0], range[1] || weeks[weeks.length - 1]];
    const rows = data.rows.filter((r) => r.w >= w0 && r.w <= w1 && DIMS.every(([k]) => !filters[k] || filters[k].includes(r[k])));
    const maxN = Math.max(1, ...rows.map((r) => r.o.length));
    const byWeek = {};
    const add = (w, n, rev) => { const x = (byWeek[w] ||= { cnt: Array(maxN).fill(0), rev: Array(maxN).fill(0) }); x.cnt[n] += 1; x.rev[n] += rev; };
    rows.forEach((r) => r.o.forEach(([rev, st], i) => { if (status.includes(st)) { add(r.w, i, st === "a" ? rev : 0); add("Grand Total", i, st === "a" ? rev : 0); } }));
    const val = (x, i) => !x ? 0 : metric === "orders" ? x.cnt[i] : metric === "revenue" ? x.rev[i] : x.cnt[0] ? x.cnt[i] / x.cnt[0] : 0;
    const list = ["Grand Total", ...Object.keys(byWeek).filter((w) => w !== "Grand Total").sort().reverse()];
    const cells = list.map((w) => ({ w, v: Array.from({ length: maxN }, (_, i) => val(byWeek[w], i)), size: byWeek[w]?.cnt[0] || 0 }));
    const max = Math.max(1e-9, ...cells.slice(1).flatMap((c) => c.v.slice(metric === "share" ? 1 : 0)));
    return { cells, maxN, max, subs: rows.length };
  }, [data, filters, status, metric, range, weeks]);

  const shade = (v) => {
    if (!v) return {};
    const t = Math.min(1, v / table.max);
    const l = 92 - t * 60; // single-hue sequential ramp (blue), light -> dark
    return { background: `hsl(213 70% ${l}%)`, color: l < 55 ? "#fff" : "#122033" };
  };
  const active = Object.keys(filters).length + (status.length < 3 ? 1 : 0) + (range[0] || range[1] ? 1 : 0);

  return (
    <main className="case coh">
      <CaseTracker page="cohorts" version={back === "/case-study" ? "open" : "rist"} />
      <a className="coh-back" href={back}>← Back to the case</a>
      <div className="c-kicker">Case study · Analytics</div>
      <h1>Subscription <span>cohorts</span></h1>
      <p className="c-lead">Each row is a week of first orders; each column is the order number: 1 is the first order (a $0 trial start counts), 2 is the first renewal or trial conversion, and so on. The kind of table a subscription team checks every Monday.</p>
      <p className="c-note">Simulated data (Quietly, Jun–Nov 2026, {data ? data.meta.subscriptions : "…"} subscriptions). Recent cohorts haven't had time to renew, so their right-hand cells are empty, not churned.</p>

      <div className="coh-bar">
        <div className="coh-f"><span className="coh-fl">Metric</span>
          <select className="coh-sel" value={metric} onChange={(e) => setMetric(e.target.value)}>
            {Object.entries(METRICS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></div>
        <div className="coh-f"><span className="coh-fl">Cohort from</span>
          <select className="coh-sel" value={range[0] || weeks[0] || ""} onChange={(e) => setRange([e.target.value, range[1]])}>{weeks.map((w) => <option key={w}>{w}</option>)}</select></div>
        <div className="coh-f"><span className="coh-fl">to</span>
          <select className="coh-sel" value={range[1] || weeks[weeks.length - 1] || ""} onChange={(e) => setRange([range[0], e.target.value])}>{weeks.map((w) => <option key={w}>{w}</option>)}</select></div>
        <MultiSelect label="Order status" options={Object.entries(STATUS).map(([v, label]) => ({ v, label }))} value={status} onChange={setStatus} />
        {active > 0 && <button className="coh-reset" onClick={() => { setFilters({}); setStatus(["a", "r", "f"]); setRange([null, null]); }}>Reset filters ({active})</button>}
      </div>

      <div className="coh-grid">
        <div className="coh-wrap">
          {!table ? <div className="coh-load">Loading…</div> : (
            <table className="coh-t">
              <thead>
                <tr><th rowSpan={2}>Cohort</th><th rowSpan={2} className="sz">Subs</th><th colSpan={table.maxN} className="grp">Order number</th></tr>
                <tr>{Array.from({ length: table.maxN }, (_, i) => <th key={i}>{i + 1}</th>)}</tr>
              </thead>
              <tbody>{table.cells.map((c, ri) => (
                <tr key={c.w} className={ri === 0 ? "tot" : ""}>
                  <th>{c.w}</th><td className="sz">{c.size || ""}</td>
                  {c.v.map((v, i) => (
                    <td key={i} style={ri ? shade(metric === "share" && i === 0 ? 0 : v) : {}}
                      title={`${c.w} · order ${i + 1}: ${METRICS[metric].fmt(v)}`}>{v ? METRICS[metric].fmt(v) : ""}</td>))}
                </tr>))}</tbody>
            </table>)}
        </div>
        <aside className="coh-side">
          {DIMS.map(([k, label]) => options[k] && (
            <MultiSelect key={k} label={label} options={options[k]} value={filters[k] || options[k].map((o) => o.v)}
              onChange={(v) => setFilters((f) => { const n = { ...f }; if (v.length === options[k].length) delete n[k]; else n[k] = v; return n; })} />))}
        </aside>
      </div>
      {table && <p className="coh-foot">{table.subs.toLocaleString("en-US")} subscriptions match the filters. Revenue counts approved orders only; refunded and failed orders show in Orders when their status is selected.</p>}
    </main>
  );
}
