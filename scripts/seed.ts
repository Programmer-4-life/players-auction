/**
 * Optional demo data.
 *   SEED_USER_EMAIL=you@gmail.com npm run seed
 * Creates (for that account): default categories, 40 players, 4 teams and a draft auction.
 * Log in with the same Google account (or dev login) to see it. Safe to re-run: skips if demo data exists.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const FIRST = ["Abdullah", "Furqan", "Daniyal", "Hamza", "Usman", "Bilal", "Saad", "Zain", "Ali", "Hassan", "Ahmed", "Omar", "Faizan", "Talha", "Haris", "Rehan", "Shoaib", "Imran", "Kashif", "Waqar"];
const LAST = ["Khan", "Malik", "Qureshi", "Sheikh", "Butt", "Raza", "Iqbal", "Siddiqui", "Mirza", "Chaudhry"];
const ROLES = ["Batsman", "Bowler", "All-Rounder", "Wicketkeeper"] as const;
const BOWLING = { Batsman: ["N/A"], Bowler: ["Fast", "Medium", "Spin"], "All-Rounder": ["Medium", "Spin", "Fast"], Wicketkeeper: ["N/A"] } as const;
const CATS = ["Platinum", "Gold", "Gold", "Silver", "Silver", "Silver", "Bronze", "Bronze", "Emerging", "Emerging"];

async function main() {
  const email = process.env.SEED_USER_EMAIL?.toLowerCase();
  if (!email) throw new Error("Set SEED_USER_EMAIL to the account that should own the demo data.");

  const { connectDB } = await import("../src/server/db");
  const { Player, Team, Auction } = await import("../src/server/models");
  const { upsertUser, DEFAULT_CATEGORIES } = await import("../src/server/services/users");
  const { createAuction } = await import("../src/server/services/auctions");
  const mongoose = (await import("mongoose")).default;

  await connectDB();
  const user = await upsertUser({ email, name: email.split("@")[0], image: null, provider: "seed" });
  const owner = user._id.toString();

  if (await Auction.exists({ owner, name: "Premier Cricket League 2026" })) {
    console.log("Demo data already present — nothing to do.");
    await mongoose.disconnect();
    return;
  }

  const priceOf = (cat: string) => DEFAULT_CATEGORIES.find((c) => c.name === cat)?.defaultBasePrice ?? 1000;
  const players = await Player.insertMany(
    Array.from({ length: 40 }, (_, i) => {
      const role = ROLES[i % ROLES.length];
      const styles = BOWLING[role];
      const category = CATS[i % CATS.length];
      return {
        owner,
        name: `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`,
        role,
        bowlingStyle: styles[i % styles.length],
        battingStyle: i % 3 === 0 ? "Left-hand" : "Right-hand",
        category,
        basePrice: priceOf(category),
        notes: "",
      };
    }),
  );

  const teams = await Team.insertMany([
    { owner, name: "Abdullah XI", captainName: "Abdullah", color: "#f59e0b", defaultBudget: 100_000, maxSquadSize: 10 },
    { owner, name: "Furqan XI", captainName: "Furqan", color: "#3b82f6", defaultBudget: 100_000, maxSquadSize: 10 },
    { owner, name: "Daniyal XI", captainName: "Daniyal", color: "#10b981", defaultBudget: 100_000, maxSquadSize: 10 },
    { owner, name: "Hamza XI", captainName: "Hamza", color: "#ef4444", defaultBudget: 100_000, maxSquadSize: 10 },
  ]);

  const auction = await createAuction(owner, {
    name: "Premier Cricket League 2026",
    description: "Demo auction created by the seed script.",
    date: new Date(),
    settings: {
      currency: "Rs.",
      totalBudget: 100_000,
      minSquadSize: 8,
      maxSquadSize: 10,
      defaultBasePrice: 1000,
      minIncrement: 1000,
      incrementRules: [{ fromAmount: 20_000, increment: 2000 }],
      maxBid: null,
      timerSeconds: 20,
      enforceReserve: true,
      allowCaptainBidding: true,
      rules: "• Minimum 8 players per squad\n• Unsold players may return in a second round",
    },
    categories: DEFAULT_CATEGORIES.map((c, i) => ({
      name: c.name,
      basePrice: c.defaultBasePrice,
      maxBudgetPerTeam: c.defaultMaxBudget,
      maxPlayersPerTeam: null,
      color: ["#a5b4fc", "#fbbf24", "#cbd5e1", "#d97706", "#34d399"][i],
      order: i,
    })),
    teamIds: teams.map((t) => t._id.toString()),
    playerIds: players.map((p) => p._id.toString()),
  });

  console.log(`Seeded ${players.length} players, ${teams.length} teams and auction "${auction.name}" for ${email}.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
