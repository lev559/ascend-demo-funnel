"use client";
import { useEffect, useState } from "react";
import CaseTracker from "./CaseTracker";

// Back link + reading analytics for case sub-pages; returns to whichever case version the reader came from.
export default function CaseBack({ page }) {
  const [back, setBack] = useState("/case");
  useEffect(() => {
    try { if (sessionStorage.getItem("dw_case") === "open" || document.referrer.includes("/case-study")) setBack("/case-study"); } catch {}
  }, []);
  return (
    <>
      <CaseTracker page={page} version={back === "/case-study" ? "open" : "rist"} />
      <a className="coh-back" href={back}>← Back to the case</a>
    </>
  );
}
