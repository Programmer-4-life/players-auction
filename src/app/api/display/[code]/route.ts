import { route } from "@/server/api";
import { notFound } from "@/server/errors";
import { Auction } from "@/server/models";

/** Resolve a public display code to an auction id. */
export const GET = route<{ code: string }>(async (_req, { params }) => {
  const { code } = await params;
  if (!/^[A-Z0-9]{6,12}$/i.test(code)) throw notFound("Auction");
  const a = await Auction.findOne({ displayCode: code.toUpperCase() }, { _id: 1, name: 1 }).lean();
  if (!a) throw notFound("Auction");
  return { auctionId: a._id.toString(), name: a.name };
});
