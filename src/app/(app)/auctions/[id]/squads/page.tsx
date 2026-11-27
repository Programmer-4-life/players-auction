"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { AuctionSubnav } from "@/components/auctions/auction-subnav";
import type { AuctionBundle } from "@/components/auctions/setup/types";
import { SquadBoard } from "@/components/squads/squad-board";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";

export default function SquadsPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, refetch } = useApi<AuctionBundle>(`/api/auctions/${id}`);

  if (error) return <ErrorState message={error} onRetry={() => refetch(false)} />;
  if (loading || !data) return <Skeleton className="h-96" />;

  const draft = data.auction.status === "draft";
  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/auctions/${id}`} className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> {data.auction.name}
          </Link>
        }
        title={draft ? "Retentions" : "Squads"}
        description={
          draft
            ? "Drag players onto a team to retain them before the auction. Retention prices count against the team's budget."
            : "Drag players between teams or back to the pool. Budgets, squad sizes and category caps are re-validated on every move and saved immediately."
        }
      />
      <AuctionSubnav auctionId={id} displayCode={data.auction.displayCode} />
      <SquadBoard bundle={data} reload={() => refetch()} />
    </>
  );
}
