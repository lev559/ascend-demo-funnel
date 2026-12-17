"use client";
// Reading analytics for the case pages: who opens the case, which sections they reach, what they click,
// how far they scroll. Events: case_viewed, case_section_viewed, case_link_clicked, case_left (tracking plan v3).
// Tip: send applications with ?utm_source=<company> so each reader's company shows up as a super property.
import { useEffect } from "react";
import { track } from "../../lib/analytics";

export default function CaseTracker({ page, version }) {
  useEffect(() => {
    const t0 = Date.now(); const base = { page, version };
    if (page === "case") { try { version === "open" ? sessionStorage.setItem("dw_case", "open") : sessionStorage.removeItem("dw_case"); } catch {} }
    track("case_viewed", { ...base, referrer_domain: (() => { try { return document.referrer ? new URL(document.referrer).hostname : "direct"; } catch { return "direct"; } })() });

    // sections: the first time each h2 is at least half on screen
    const seen = new Set();
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const name = e.target.textContent.trim().slice(0, 60);
      if (seen.has(name)) return;
      seen.add(name);
      track("case_section_viewed", { ...base, section: name, order: seen.size, seconds: Math.round((Date.now() - t0) / 1000) });
    }), { threshold: 0.5 });
    document.querySelectorAll("main h2").forEach((h) => io.observe(h));

    // link clicks (delegated)
    const onClick = (ev) => {
      const a = ev.target.closest && ev.target.closest("a");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      track("case_link_clicked", { ...base, label: (a.textContent || a.querySelector("img")?.alt || "").trim().slice(0, 60),
        target: href.startsWith("/") ? href.split("?")[0] : (() => { try { return new URL(href).hostname; } catch { return "other"; } })() },
        { transport: "sendBeacon", send_immediately: true });
    };
    document.addEventListener("click", onClick);

    // scroll depth and time on page, sent once when the reader leaves
    let maxPct = 0, sent = false;
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0) maxPct = Math.max(maxPct, Math.round((window.scrollY / h) * 100));
    };
    const leave = () => {
      if (sent) return; sent = true;
      track("case_left", { ...base, max_scroll_pct: maxPct, seconds: Math.round((Date.now() - t0) / 1000), sections_seen: seen.size }, { transport: "sendBeacon", send_immediately: true });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", leave);
    const vis = () => { if (document.visibilityState === "hidden") leave(); };
    document.addEventListener("visibilitychange", vis);
    return () => { io.disconnect(); document.removeEventListener("click", onClick); window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", leave); document.removeEventListener("visibilitychange", vis); };
  }, [page, version]);
  return null;
}
