import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, devLoginEnabled, googleEnabled } from "@/auth";
import { signInDev, signInWithGoogle } from "@/app/actions/auth";
import { Brand } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Sign in" };

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.8 2.4 2.6 6.6 2.6 11.9s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const session = await auth();
  const { callbackUrl, error } = await searchParams;
  const redirectTo = callbackUrl?.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : "/dashboard";
  if (session?.user?.id) redirect(redirectTo);

  return (
    <main className="arena-bg grid min-h-dvh place-items-center px-4 py-10 text-white">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-10 inline-block">
          <Brand light />
        </Link>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7 shadow-2xl backdrop-blur">
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">Organizer sign in</h1>
          <p className="mt-1 text-sm text-white/60">Manage players, teams and run live auctions.</p>

          {error && (
            <p className="mt-4 rounded-md bg-red-500/15 px-3 py-2 text-sm text-red-200">
              {error === "AccessDenied" ? "That Google account could not be verified." : "Sign in failed. Please try again."}
            </p>
          )}

          <div className="mt-6 space-y-3">
            {googleEnabled ? (
              <form action={signInWithGoogle}>
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <Button type="submit" size="lg" className="w-full bg-white text-zinc-900 hover:bg-white/90">
                  <GoogleIcon /> Continue with Google
                </Button>
              </form>
            ) : (
              <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
                Google sign-in is not configured. Set <code>AUTH_GOOGLE_ID</code> and <code>AUTH_GOOGLE_SECRET</code> in <code>.env.local</code>.
              </p>
            )}

            {devLoginEnabled && (
              <form action={signInDev} className="space-y-2 border-t border-white/10 pt-4">
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <label className="text-xs font-semibold uppercase tracking-wider text-white/50">Developer login (local only)</label>
                <Input name="email" type="email" required placeholder="you@example.com" className="border-white/15 bg-white/5 text-white" />
                <Button type="submit" variant="accent" className="w-full">
                  Sign in without Google
                </Button>
              </form>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-white/60">
          Team captain?{" "}
          <Link href="/join" className="font-semibold text-gold underline-offset-4 hover:underline">
            Join with your PIN
          </Link>
        </p>
        <SiteFooter dark />
      </div>
    </main>
  );
}
