import { route } from "@/server/api";
import { clearCaptainCookie } from "@/server/captain-session";

export const POST = route(async () => {
  await clearCaptainCookie();
  return { ok: true };
});
