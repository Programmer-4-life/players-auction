import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { AuctionTeam } from "./models";

export const CAPTAIN_COOKIE = "captain_session";
const MAX_AGE_SECONDS = 24 * 60 * 60;

export interface CaptainClaims {
  aid: string; // auction id
  tid: string; // auction team id
  pv: number; // pin version
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not configured");
  return new TextEncoder().encode(`captain:${s}`);
}

export async function signCaptainToken(claims: CaptainClaims) {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function setCaptainCookie(claims: CaptainClaims) {
  const token = await signCaptainToken(claims);
  const jar = await cookies();
  jar.set(CAPTAIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearCaptainCookie() {
  const jar = await cookies();
  jar.delete(CAPTAIN_COOKIE);
}

/**
 * Returns the verified captain session, or null.
 * Also checks the team still exists and the PIN has not been regenerated since login.
 */
export async function getCaptainSession(): Promise<(CaptainClaims & { teamName: string }) | null> {
  const jar = await cookies();
  const token = jar.get(CAPTAIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const claims = payload as unknown as CaptainClaims;
    if (!claims.aid || !claims.tid) return null;
    const team = await AuctionTeam.findOne({ _id: claims.tid, auction: claims.aid }, { pinVersion: 1, name: 1 }).lean();
    if (!team || team.pinVersion !== claims.pv) return null;
    return { aid: claims.aid, tid: claims.tid, pv: claims.pv, teamName: team.name };
  } catch {
    return null;
  }
}
