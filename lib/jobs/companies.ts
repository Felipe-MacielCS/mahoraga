// Company career boards Mahoraga reads (research.md §R1). Kept by the team;
// users can't add companies. Each token was checked on 2026-11-14 (task T000):
// it returned postings, most with internship or early-career titles, and its
// full feed is under the 5 MB response cap. Boards over the cap (Stripe,
// Databricks, Cloudflare, Anthropic, Samsara, Palantir, Veeva) are left out.

export type Company = { name: string; ats: "greenhouse" | "lever"; token: string };

export const COMPANIES: readonly Company[] = [
  { name: "Airbnb", ats: "greenhouse", token: "airbnb" },
  { name: "Affirm", ats: "greenhouse", token: "affirm" },
  { name: "Coinbase", ats: "greenhouse", token: "coinbase" },
  { name: "Duolingo", ats: "greenhouse", token: "duolingo" },
  { name: "Figma", ats: "greenhouse", token: "figma" },
  { name: "Instacart", ats: "greenhouse", token: "instacart" },
  { name: "Lyft", ats: "greenhouse", token: "lyft" },
  { name: "Pinterest", ats: "greenhouse", token: "pinterest" },
  { name: "Reddit", ats: "greenhouse", token: "reddit" },
  { name: "Robinhood", ats: "greenhouse", token: "robinhood" },
  { name: "Roblox", ats: "greenhouse", token: "roblox" },
  { name: "Scale AI", ats: "greenhouse", token: "scaleai" },
  { name: "Twitch", ats: "greenhouse", token: "twitch" },
  { name: "Match Group", ats: "lever", token: "matchgroup" },
  { name: "Spotify", ats: "lever", token: "spotify" },
  { name: "Wealthfront", ats: "lever", token: "wealthfront" },
  { name: "Zoox", ats: "lever", token: "zoox" },
];
