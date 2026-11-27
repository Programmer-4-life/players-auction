import { NextResponse } from "next/server";
import { route } from "@/server/api";
import { notFound } from "@/server/errors";
import { getSessionUser } from "@/server/session";
import { AuctionPlayer, AuctionTeam, Player, Team } from "@/server/models";

const PRIVATE_KINDS = new Set(["player", "team-logo", "team-captain"]);

/** Load the raw stored image value. Master-library images are owner-only; auction snapshots are public (display screen). */
async function loadImage(kind: string, id: string, ownerId: string | null): Promise<string | null> {
  const owned = ownerId ? { _id: id, owner: ownerId } : null;
  switch (kind) {
    case "player":
      return owned ? ((await Player.findOne(owned, { imageUrl: 1 }).lean())?.imageUrl ?? null) : null;
    case "team-logo":
      return owned ? ((await Team.findOne(owned, { logoUrl: 1 }).lean())?.logoUrl ?? null) : null;
    case "team-captain":
      return owned ? ((await Team.findOne(owned, { captainImageUrl: 1 }).lean())?.captainImageUrl ?? null) : null;
    case "auction-player":
      return (await AuctionPlayer.findById(id, { imageUrl: 1 }).lean())?.imageUrl ?? null;
    case "auction-team-logo":
      return (await AuctionTeam.findById(id, { logoUrl: 1 }).lean())?.logoUrl ?? null;
    case "auction-team-captain":
      return (await AuctionTeam.findById(id, { captainImageUrl: 1 }).lean())?.captainImageUrl ?? null;
    default:
      return null;
  }
}

/** Serves images stored inline (data URLs) as real image responses with long-lived caching. */
export const GET = route<{ kind: string; id: string }>(async (_req, { params }) => {
  const { kind, id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) throw notFound("Image");
  const isPrivate = PRIVATE_KINDS.has(kind);
  const ownerId = isPrivate ? ((await getSessionUser())?.id ?? null) : null;
  const value = await loadImage(kind, id, ownerId);
  if (!value) throw notFound("Image");
  if (value.startsWith("https://")) return NextResponse.redirect(value);
  const match = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/.exec(value);
  if (!match) throw notFound("Image");
  const body = Buffer.from(match[2], "base64");
  return new NextResponse(body, {
    headers: {
      "Content-Type": match[1],
      "Content-Length": String(body.length),
      "Cache-Control": isPrivate ? "private, max-age=86400" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
