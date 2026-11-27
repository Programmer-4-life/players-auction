import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { User } from "@/server/models";
import { importPlayers, listPlayers } from "@/server/services/library";
import { clearDb, startDb, stopDb } from "./helpers/db";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe("player library", () => {
  it("lists imported players for their owner only, with search and filters", async () => {
    const owner = (await User.create({ email: "a@example.com" }))._id.toString();
    const other = (await User.create({ email: "b@example.com" }))._id.toString();
    await importPlayers(owner, [
      { name: "Babar Khan", role: "Batsman", bowlingStyle: "N/A", battingStyle: "Right-hand", category: "Platinum", basePrice: 12000, notes: "", imageUrl: null },
      { name: "Shaheen Ali", role: "Bowler", bowlingStyle: "Fast", battingStyle: "Left-hand", category: "Gold", basePrice: 8000, notes: "", imageUrl: null },
    ]);
    await importPlayers(other, [
      { name: "Someone Else", role: "Batsman", bowlingStyle: "N/A", battingStyle: "", category: "Gold", basePrice: 1, notes: "", imageUrl: null },
    ]);

    const all = await listPlayers(owner, {});
    expect(all.total).toBe(2);
    expect(all.items.map((p) => p.name).sort()).toEqual(["Babar Khan", "Shaheen Ali"]);

    expect((await listPlayers(owner, { q: "shah" })).items.map((p) => p.name)).toEqual(["Shaheen Ali"]);
    expect((await listPlayers(owner, { category: "Platinum" })).items).toHaveLength(1);
    expect((await listPlayers(owner, { role: "Bowler" })).items[0].bowlingStyle).toBe("Fast");
    expect((await listPlayers(other, {})).items.map((p) => p.name)).toEqual(["Someone Else"]);
  });
});
