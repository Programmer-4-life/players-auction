import { z } from "zod";
import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { updateAuctionSchema } from "@/lib/validators/auction";
import { deleteAuction, getAuctionDetail, updateAuction } from "@/server/services/auctions";

type P = { id: string };

export const GET = route<P>(async (_req, { params }) => {
  const user = await requireUser();
  return getAuctionDetail(user.id, (await params).id);
});

export const PATCH = route<P>(async (req, { params }) => {
  const user = await requireUser();
  const body = await parseBody(req, updateAuctionSchema.extend({ applyBasePrices: z.boolean().optional() }));
  const { applyBasePrices, ...input } = body;
  return updateAuction(user.id, (await params).id, input, { applyBasePrices });
});

export const DELETE = route<P>(async (_req, { params }) => {
  const user = await requireUser();
  await deleteAuction(user.id, (await params).id);
  return { ok: true };
});
