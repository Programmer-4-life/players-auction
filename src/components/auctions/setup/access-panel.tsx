"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink, MonitorPlay, RefreshCw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/common/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionTeamDTO } from "@/lib/dto";
import type { SetupTabProps } from "./types";

function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

async function copy(text: string, label = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
  } catch {
    toast.error("Copy failed — select and copy manually");
  }
}

export function AccessPanel({ bundle, reload }: SetupTabProps) {
  const origin = useOrigin();
  const { auction, teams } = bundle;
  const [regen, setRegen] = useState<AuctionTeamDTO | null>(null);
  const displayUrl = `${origin}/display/${auction.displayCode}`;
  const joinUrl = `${origin}/join`;

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MonitorPlay className="size-5 text-accent" /> Projector display
          </CardTitle>
          <CardDescription>Public, read-only big screen. No login needed — open it on the TV or projector.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <code className="block break-all rounded-md bg-muted px-3 py-2 text-xs">{displayUrl}</code>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(displayUrl, "Display link copied")}>
              <Copy /> Copy link
            </Button>
            <Button size="sm" variant="accent" asChild>
              <a href={`/display/${auction.displayCode}`} target="_blank" rel="noreferrer">
                <ExternalLink /> Open display
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-accent" /> Captain PINs
          </CardTitle>
          <CardDescription>
            Each captain opens <b>{joinUrl || "/join"}</b> on their phone and enters their team&apos;s PIN. Share PINs privately — a PIN can bid for its team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {teams.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add teams to generate PINs.</p>
          ) : (
            <ul className="divide-y">
              {teams.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <Avatar src={t.logoUrl} name={t.name} color={t.color} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{t.captainName || "No captain"}</p>
                  </div>
                  <code className="rounded-md bg-muted px-2.5 py-1 font-mono text-base font-bold tracking-[0.2em]">{t.captainPin}</code>
                  <Button size="icon-sm" variant="ghost" aria-label="Copy join link" onClick={() => copy(`${joinUrl}?pin=${t.captainPin}`, `Join link for ${t.name} copied`)}>
                    <Copy />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Regenerate PIN" onClick={() => setRegen(t)}>
                    <RefreshCw />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!regen}
        onOpenChange={(o) => !o && setRegen(null)}
        title={`Regenerate PIN for ${regen?.name}?`}
        description="The old PIN stops working immediately and the captain is signed out on their device."
        confirmLabel="Regenerate"
        onConfirm={async () => {
          try {
            const res = await api<{ captainPin: string }>(`/api/auctions/${auction.id}/teams/${regen!.id}/pin`, { method: "POST" });
            toast.success(`New PIN: ${res.captainPin}`);
            await reload();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </div>
  );
}
