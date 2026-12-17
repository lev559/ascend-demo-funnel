import "../cohorts/cohorts.css";
import "./economics.css";
import Economics from "./EconomicsClient";

export const metadata = {
  title: "Unit economics calculator · Quietly case study",
  description: "Interactive CAC, LTV and payback model by channel for an AI-coach subscription. Simulated data.",
  openGraph: { images: [{ url: "/og_open.png", width: 1200, height: 630 }] },
};

export default function Page() {
  return <Economics />;
}
