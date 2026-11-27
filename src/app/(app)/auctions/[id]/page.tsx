"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Copy, Play, Radio, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { ActivityLog } from "@/components/auctions/activity-log";
import { ReuseAuctionDialog } from "@/components/auctions/auction-dialogs";
import { AuctionSubnav } from "@/components/auctions/auction-subnav";
import { AccessPanel } from "@/components/auctions/setup/access-panel";
import { CategoriesTab, SettingsTab } from "@/components/auctions/setup/config-tabs";
import { PlayersTab } from "@/components/auctions/setup/players-tab";
import { TeamsTab } from "@/components/auctions/setup/teams-tab";
import type { AuctionBundle } from "@/components/auctions/setup/types";
import { AuctionStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ErrorState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/utils";

export default function AuctionSetupPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading, refetch } = useApi<AuctionBundle>(`/api/auctions/${id}`);
  const [tab, setTab] = useState("teams");
  const [reuseOpen, setReuseOpen] = useState(false);
  const [confirmStart, setConfirmStart] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);

  if (error) return <ErrorState message={error} onRetry={() => refetch(false)} />;
  if (loading || !data) return <Skeleton className="h-96" />;

  const { auction, teams, players } = data;
  const reload = () => refetch();
  const available = players.filter((p) => p.status === "available" || p.status === "unsold").length;
  const retained = players.filter((p) => p.acquisition === "retained").length;
  const ready = teams.length >= 2 && available > 0;

  async function controlAction(action: "start" | "reopen") {
    try {
      await api(`/api/live/${id}/control`, { body: { action } });
      toast.success(action === "start" ? "Auction is live!" : "Auction reopened");
      router.push(`/auctions/${id}/control`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/auctions" className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> Auctions
          </Link>
        }
        title={auction.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <AuctionStatusBadge status={auction.status} archived={auction.archived} />
            {auction.date && <span>{formatDate(auction.date)}</span>}
            <span>
              · {teams.length} teams · {players.length} players{retained ? ` (${retained} retained)` : ""}
            </span>
          </span>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setReuseOpen(true)}>
              <Copy /> Reuse
            </Button>
            {auction.status === "draft" && (
              <Button variant="accent" onClick={() => setConfirmStart(true)} disabled={!ready} title={!ready ? "Needs 2+ teams and players in the pool" : undefined}>
                <Play /> Start auction
              </Button>
            )}
            {(auction.status === "live" || auction.status === "paused") && (
              <Button asChild variant="accent">
                <Link href={`/auctions/${id}/control`}>
                  <Radio /> Open control room
                </Link>
              </Button>
            )}
            {auction.status === "completed" && (
              <Button variant="outline" onClick={() => setConfirmReopen(true)}>
                <RotateCcw /> Reopen
              </Button>
            )}
          </>
        }
      />
      <AuctionSubnav auctionId={id} displayCode={auction.displayCode} />

      {auction.status === "draft" && !ready && (
        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <b>Before you start:</b> add at least two teams{teams.length >= 2 ? " ✓" : ""} and players to the pool{available > 0 ? " ✓" : ""}. Retain players for a team on the{" "}
          <Link href={`/auctions/${id}/squads`} className="font-semibold underline">
            Squads
          </Link>{" "}
          page.
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="settings">Rules & budget</TabsTrigger>
          <TabsTrigger value="access">PINs & display</TabsTrigger>
          <TabsTrigger value="log">Activity log</TabsTrigger>
        </TabsList>
        <TabsContent value="teams">
          <TeamsTab bundle={data} reload={reload} />
        </TabsContent>
        <TabsContent value="players">
          <PlayersTab bundle={data} reload={reload} />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab bundle={data} reload={reload} />
        </TabsContent>
        <TabsContent value="settings">
          <SettingsTab bundle={data} reload={reload} />
        </TabsContent>
        <TabsContent value="access">
          <AccessPanel bundle={data} reload={reload} />
        </TabsContent>
        <TabsContent value="log">
          <ActivityLog auctionId={id} auctionName={auction.name} />
        </TabsContent>
      </Tabs>

      <ReuseAuctionDialog auction={auction} open={reuseOpen} onOpenChange={setReuseOpen} />
      <ConfirmDialog
        open={confirmStart}
        onOpenChange={setConfirmStart}
        title="Start the live auction?"
        description={`${teams.length} teams and ${available} players in the pool. Captains with PINs can start bidding as soon as you put a player on the block.`}
        confirmLabel="Go live"
        onConfirm={() => controlAction("start")}
      />
      <ConfirmDialog
        open={confirmReopen}
        onOpenChange={setConfirmReopen}
        title="Reopen this auction?"
        description="It becomes live again so you can auction remaining or unsold players. History is kept."
        confirmLabel="Reopen"
        onConfirm={() => controlAction("reopen")}
      />
    </>
  );
}
