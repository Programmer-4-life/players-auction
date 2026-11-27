"use server";

import { signIn, signOut } from "@/auth";

export async function signInWithGoogle(formData: FormData) {
  const redirectTo = safeRedirect(formData.get("redirectTo"));
  await signIn("google", { redirectTo });
}

export async function signInDev(formData: FormData) {
  const redirectTo = safeRedirect(formData.get("redirectTo"));
  await signIn("dev", { email: String(formData.get("email") ?? ""), redirectTo });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

/** Only allow same-site relative redirects (prevents open redirects). */
function safeRedirect(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}
