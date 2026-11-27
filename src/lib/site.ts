/** Site-wide branding & ownership. Change the author here and it updates footers, metadata and share cards. */
export const SITE = {
  name: "Cricket Auction",
  title: "Cricket Auction — Live Player Auctions for Any Tournament",
  description:
    "Run live cricket player auctions for any league, club, school or company tournament: player and team management, category budgets, real-time bidding from captains' phones, a projector display and reusable auctions.",
  author: "Abdullah",
  authorUrl: "https://github.com/Programmer-4-life",
  keywords: ["cricket auction", "player auction", "live bidding", "IPL style auction", "tournament", "team management", "cricket league"],
};

export function siteUrl() {
  return (process.env.AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
