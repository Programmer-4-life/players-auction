import type { Types } from "mongoose";
import type { AuctionLogDTO } from "@/lib/dto";
import { AuctionLog, type LogType } from "../models";

export async function logEvent(
  auctionId: Types.ObjectId | string,
  type: LogType,
  message: string,
  data: Record<string, unknown> = {},
  actor = "organizer",
) {
  try {
    await AuctionLog.create({ auction: auctionId, type, message, data, actor });
  } catch (err) {
    // Logging must never break the auction flow.
    console.error("[log] failed to write activity log", err);
  }
}

export async function listLogs(auctionId: string, limit = 500): Promise<AuctionLogDTO[]> {
  const logs = await AuctionLog.find({ auction: auctionId }).sort({ createdAt: -1, _id: -1 }).limit(Math.min(limit, 5000)).lean();
  return logs.map((l) => ({
    id: l._id.toString(),
    type: l.type,
    message: l.message,
    actor: l.actor,
    data: l.data ?? {},
    createdAt: l.createdAt.toISOString(),
  }));
}
