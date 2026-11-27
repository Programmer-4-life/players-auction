import { randomInt } from "node:crypto";
import { Types } from "mongoose";
import { notFound } from "./errors";

// No 0/O/1/I to avoid confusion when PINs are read aloud or typed on a phone.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(length: number) {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export const newCaptainPin = () => randomCode(6);
export const newDisplayCode = () => randomCode(10);

export function toObjectId(id: string, what = "Resource") {
  if (!Types.ObjectId.isValid(id)) throw notFound(what);
  return new Types.ObjectId(id);
}

export const idStr = (v: Types.ObjectId | string | null | undefined) => (v ? v.toString() : null);

/** Serve inline images through the media route so JSON payloads stay small. */
export function mediaUrl(
  kind: "player" | "team-logo" | "team-captain" | "auction-player" | "auction-team-logo" | "auction-team-captain",
  id: Types.ObjectId | string,
  value: string | null | undefined,
  updatedAt?: Date,
) {
  if (!value) return null;
  if (value.startsWith("https://")) return value;
  return `/api/media/${kind}/${id.toString()}?v=${updatedAt ? updatedAt.getTime() : 0}`;
}
