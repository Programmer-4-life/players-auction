import { Badge } from "@/components/ui/primitives";
import type { AuctionStatus, PlayerStatus } from "@/lib/auction/types";

export function AuctionStatusBadge({ status, archived }: { status: AuctionStatus; archived?: boolean }) {
  if (archived) return <Badge tone="outline">Archived</Badge>;
  switch (status) {
    case "live":
      return (
        <Badge tone="live">
          <span className="size-1.5 animate-pulse rounded-full bg-white" /> Live
        </Badge>
      );
    case "paused":
      return <Badge tone="warning">Paused</Badge>;
    case "completed":
      return <Badge tone="success">Completed</Badge>;
    default:
      return <Badge tone="info">Draft</Badge>;
  }
}

export function PlayerStatusBadge({ status }: { status: PlayerStatus }) {
  const map = {
    available: <Badge tone="default">Available</Badge>,
    live: <Badge tone="live">On the block</Badge>,
    sold: <Badge tone="success">Sold</Badge>,
    unsold: <Badge tone="danger">Unsold</Badge>,
  } as const;
  return map[status];
}

export function CategoryPill({ name, color }: { name: string; color?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-bold"
      style={{ borderColor: `${color ?? "#94a3b8"}66`, background: `${color ?? "#94a3b8"}1a` }}
    >
      <span className="size-2 rounded-full" style={{ background: color ?? "#94a3b8" }} />
      {name}
    </span>
  );
}
