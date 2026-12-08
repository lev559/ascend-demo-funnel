import "./cohorts.css";
import Cohorts from "./CohortsClient";

export const metadata = {
  title: "Subscription cohorts · Quietly case study",
  description: "Cohort table of subscription orders by week and order number, with filters by source, plan, country, age, platform and app activation. Simulated data.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

export default function Page() {
  return <Cohorts />;
}
