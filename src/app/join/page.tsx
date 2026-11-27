"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";

function JoinForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [pin, setPin] = useState(sp.get("pin")?.toUpperCase().slice(0, 10) ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Already joined? Skip straight to the bidding screen.
    api("/api/captain/me")
      .then(() => !sp.get("pin") && router.replace("/captain"))
      .catch(() => undefined);
  }, [router, sp]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ teamName: string; auctionName: string }>("/api/captain/join", { body: { pin } });
      toast.success(`Welcome, captain of ${res.teamName}`);
      router.push("/captain");
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 shadow-2xl">
      <div className="mb-5 grid size-12 place-items-center rounded-xl bg-gold/15 text-gold">
        <KeyRound className="size-6" />
      </div>
      <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">Captain login</h1>
      <p className="mt-1 text-sm text-white/60">Enter the team PIN your organizer shared with you.</p>
      <input
        value={pin}
        onChange={(e) => setPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
        placeholder="PIN"
        autoComplete="one-time-code"
        autoCapitalize="characters"
        inputMode="text"
        autoFocus
        aria-label="Team PIN"
        className="mt-6 h-16 w-full rounded-xl border border-white/15 bg-black/30 text-center font-mono text-3xl font-bold tracking-[0.4em] text-white outline-none placeholder:text-white/20 focus:border-gold"
      />
      <Button type="submit" size="xl" variant="accent" className="mt-4 w-full" disabled={pin.length < 6} loading={busy}>
        Join auction <ArrowRight />
      </Button>
    </form>
  );
}

export default function JoinPage() {
  return (
    <main className="arena-bg grid min-h-dvh place-items-center px-4 py-10 text-white">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 inline-block">
          <Brand light />
        </Link>
        <Suspense>
          <JoinForm />
        </Suspense>
        <p className="mt-6 text-center text-xs text-white/40">No account needed. Your PIN only works for your team.</p>
        <SiteFooter dark />
      </div>
    </main>
  );
}
