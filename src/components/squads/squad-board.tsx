"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical, MoreHorizontal, Search } from "lucide-react";
import { toast } from "sonner";
import type { AuctionBundle } from "@/components/auctions/setup/types";
import { Avatar } from "@/components/common/avatar";
import { NumberInput } from "@/components/common/number-input";
import { CategoryPill } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api-client";
import { checkAssignment, computeStanding } from "@/lib/auction/rules";
import type { AuctionPlayerDTO, AuctionTeamDTO } from "@/lib/dto";
import { cn, formatMoney } from "@/lib/utils";

const POOL = "pool";

interface PendingMove {
  player: AuctionPlayerDTO;
  toTeamId: string | null;
  price: number;
}

function PlayerCard({
  player,
  color,
  currency,
  menu,
  overlay,
}: {
  player: AuctionPlayerDTO;
  color?: string;
  currency: string;
  menu?: React.ReactNode;
  overlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: player.id, disabled: player.status === "live" || overlay });
  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      className={cn(
        "group flex items-center gap-2 rounded-lg border bg-card px-2 py-2 text-sm shadow-xs",
        isDragging && "opacity-30",
        overlay && "rotate-2 shadow-2xl ring-2 ring-accent",
        player.status === "live" && "opacity-50",
      )}
    >
      <button
        className="cursor-grab touch-none rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing disabled:cursor-not-allowed"
        aria-label={`Drag ${player.name}`}
        disabled={player.status === "live"}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <Avatar src={player.imageUrl} name={player.name} className="size-7" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold leading-tight">{player.name}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <CategoryPill name={player.category} color={color} />
          <span className="truncate">{player.role}</span>
        </div>
      </div>
      <div className="text-right">
        <p className="font-bold tabular">{formatMoney(player.price ?? player.basePrice, currency)}</p>
        {player.acquisition === "retained" && <p className="text-[10px] font-bold uppercase text-accent">Retained</p>}
        {player.status === "unsold" && <p className="text-[10px] font-bold uppercase text-destructive">Unsold</p>}
      </div>
      {menu}
    </div>
  );
}

function Column({
  id,
  title,
  subtitle,
  color,
  children,
  invalid,
  count,
}: {
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  color?: string;
  children: React.ReactNode;
  invalid?: string | null;
  count: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[300px] shrink-0 flex-col rounded-xl border bg-muted/40 transition-colors",
        isOver && !invalid && "border-accent bg-accent/10",
        isOver && invalid && "border-destructive bg-destructive/10",
      )}
    >
      <div className="border-b p-3" style={color ? { borderTop: `4px solid ${color}`, borderTopLeftRadius: 12, borderTopRightRadius: 12 } : undefined}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate font-display text-lg font-extrabold uppercase">{title}</h3>
          <span className="rounded-full bg-card px-2 text-xs font-bold tabular">{count}</span>
        </div>
        {subtitle && <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div>}
        {isOver && invalid && <p className="mt-1 text-xs font-semibold text-destructive">{invalid}</p>}
      </div>
      <div className="flex min-h-32 flex-1 flex-col gap-1.5 overflow-y-auto p-2" style={{ maxHeight: "calc(100dvh - 300px)" }}>
        {children}
      </div>
    </div>
  );
}

export function SquadBoard({ bundle, reload }: { bundle: AuctionBundle; reload: () => Promise<void> }) {
  const { auction, teams, players } = bundle;
  const cur = auction.settings.currency;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const colorOf = (n: string) => auction.categories.find((c) => c.name === n)?.color;
  const byTeam = useMemo(() => {
    const m = new Map<string, AuctionPlayerDTO[]>();
    teams.forEach((t) => m.set(t.id, []));
    players.forEach((p) => p.status === "sold" && p.teamId && m.get(p.teamId)?.push(p));
    return m;
  }, [teams, players]);
  const pool = players.filter((p) => (p.status === "available" || p.status === "unsold" || p.status === "live") && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  const active = players.find((p) => p.id === activeId) ?? null;

  /** Client-side preview of the server rules (the server re-validates). */
  function validate(team: AuctionTeamDTO, player: AuctionPlayerDTO, price: number) {
    const others = players
      .filter((p) => p.id !== player.id)
      .map((p) => ({ id: p.id, category: p.category, status: p.status, teamId: p.teamId, price: p.price }));
    const rt = { id: team.id, budget: team.budget, maxSquadSize: team.maxSquadSize, categoryBudgets: team.categoryBudgets };
    const standing = computeStanding(rt, others, auction.settings);
    const res = checkAssignment({ team: rt, standing, category: player.category, amount: price, categories: auction.categories, settings: auction.settings, applyReserve: false });
    return res.ok ? null : res.message;
  }

  const invalidFor = (teamId: string) => {
    if (!active || overId !== teamId) return null;
    const team = teams.find((t) => t.id === teamId);
    if (!team || active.teamId === teamId) return null;
    return validate(team, active, active.price ?? active.basePrice);
  };

  function requestMove(player: AuctionPlayerDTO, toTeamId: string | null) {
    if (toTeamId === null) {
      if (player.status !== "sold") return;
      void commit({ player, toTeamId: null, price: 0 });
      return;
    }
    setPending({ player, toTeamId, price: player.price ?? player.basePrice });
  }

  async function commit(move: PendingMove) {
    setSaving(true);
    try {
      await api(`/api/auctions/${auction.id}/squads/move`, {
        body: { auctionPlayerId: move.player.id, toTeamId: move.toTeamId, ...(move.toTeamId ? { price: move.price } : {}) },
      });
      const team = teams.find((t) => t.id === move.toTeamId);
      toast.success(move.toTeamId ? `${move.player.name} → ${team?.name}` : `${move.player.name} back to the pool`);
      setPending(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    setOverId(null);
    const player = players.find((p) => p.id === e.active.id);
    const target = e.over?.id as string | undefined;
    if (!player || !target) return;
    const toTeamId = target === POOL ? null : target;
    if (toTeamId === (player.status === "sold" ? player.teamId : null)) return;
    requestMove(player, toTeamId);
  }

  const menuFor = (p: AuctionPlayerDTO) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="opacity-60 group-hover:opacity-100" aria-label={`Move ${p.name}`} disabled={p.status === "live"}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Move to</DropdownMenuLabel>
        {teams
          .filter((t) => t.id !== p.teamId || p.status !== "sold")
          .map((t) => (
            <DropdownMenuItem key={t.id} onSelect={() => requestMove(p, t.id)}>
              <span className="size-2.5 rounded-full" style={{ background: t.color }} /> {t.name}
            </DropdownMenuItem>
          ))}
        {p.status === "sold" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setPending({ player: p, toTeamId: p.teamId, price: p.price ?? p.basePrice })}>Change price</DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={() => requestMove(p, null)}>
              Back to pool
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const pendingTeam = teams.find((t) => t.id === pending?.toTeamId);
  const pendingError = pending && pendingTeam ? validate(pendingTeam, pending.player, pending.price) : null;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
        onDragOver={(e) => setOverId((e.over?.id as string) ?? null)}
        onDragCancel={() => {
          setActiveId(null);
          setOverId(null);
        }}
        onDragEnd={onDragEnd}
      >
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          <Column
            id={POOL}
            title="Player pool"
            count={pool.length}
            subtitle={
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2" />
                <Input className="h-8 pl-8 text-xs" placeholder="Search pool…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            }
          >
            {pool.map((p) => (
              <PlayerCard key={p.id} player={p} color={colorOf(p.category)} currency={cur} menu={menuFor(p)} />
            ))}
            {pool.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">Pool is empty</p>}
          </Column>

          {teams.map((t) => {
            const squad = byTeam.get(t.id) ?? [];
            const max = t.maxSquadSize ?? auction.settings.maxSquadSize;
            return (
              <Column
                key={t.id}
                id={t.id}
                title={t.name}
                color={t.color}
                count={squad.length}
                invalid={invalidFor(t.id)}
                subtitle={
                  <div className="grid grid-cols-3 gap-1 tabular">
                    <span>
                      Spent <b className="text-foreground">{formatMoney(t.spent, cur)}</b>
                    </span>
                    <span>
                      Left <b className={cn(t.remaining < 0 ? "text-destructive" : "text-success")}>{formatMoney(t.remaining, cur)}</b>
                    </span>
                    <span className="text-right">
                      Squad <b className={cn("text-foreground", squad.length > max && "text-destructive")}>{squad.length}/{max}</b>
                    </span>
                  </div>
                }
              >
                {squad.map((p) => (
                  <PlayerCard key={p.id} player={p} color={colorOf(p.category)} currency={cur} menu={menuFor(p)} />
                ))}
                {squad.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">Drop players here</p>}
              </Column>
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>{active ? <PlayerCard player={active} color={colorOf(active.category)} currency={cur} overlay /> : null}</DragOverlay>
      </DndContext>

      <Dialog open={!!pending} onOpenChange={(o) => !o && !saving && setPending(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              {pending?.player.teamId === pending?.toTeamId ? "Change price" : auction.status === "draft" ? "Retain player" : "Assign player"}
            </DialogTitle>
            <DialogDescription>
              <b>{pending?.player.name}</b> → <b>{pendingTeam?.name}</b>. The price counts against the team&apos;s budget and {pending?.player.category} cap.
            </DialogDescription>
          </DialogHeader>
          {pending && (
            <Field label={`Price (${cur})`} error={pendingError} hint={`Base price ${formatMoney(pending.player.basePrice, cur)}`}>
              <NumberInput value={pending.price} onValueChange={(v) => setPending({ ...pending, price: v ?? 0 })} />
            </Field>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="accent" loading={saving} disabled={!!pendingError} onClick={() => pending && commit(pending)}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
