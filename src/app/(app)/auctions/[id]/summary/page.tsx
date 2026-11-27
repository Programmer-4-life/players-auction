"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Copy, FileDown, FileSpreadsheet, Trophy } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { ReuseAuctionDialog } from "@/components/auctions/auction-dialogs";
import { AuctionSubnav } from "@/components/auctions/auction-subnav";
import { AuctionStatusBadge, CategoryPill } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { errorMessage } from "@/lib/api-client";
import { exportSummaryPdf, exportSummaryXlsx, type SummaryData } from "@/lib/reports";
import { formatMoney } from "@/lib/utils";

/** Horizontal bar: one entity per row, label + value in ink, bar carries the entity colour. */
function Bar({ label, value, max, color, display, tooltip }: { label: string; value: number; max: number; color: string; display: string; tooltip: string }) {
  const pct = max > 0 ? Math.max(value > 0 ? 1.5 : 0, (value / max) * 100) : 0;
  return (
    <div className="group grid grid-cols-[minmax(90px,140px)_1fr_auto] items-center gap-3 py-1.5" title={tooltip}>
      <span className="truncate text-sm font-semibold">{label}</span>
      <div className="h-3 rounded-r-[4px] bg-muted/60">
        <div className="h-full rounded-r-[4px] transition-all group-hover:brightness-110" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="text-sm font-semibold tabular text-muted-foreground">{display}</span>
    </div>
  );
}

export default function SummaryPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, refetch } = useApi<SummaryData>(`/api/auctions/${id}/summary`);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [reuseOpen, setReuseOpen] = useState(false);

  if (error) return <ErrorState message={error} onRetry={() => refetch(false)} />;
  if (loading || !data) return <Skeleton className="h-96" />;

  const { auction, stats, teams, players } = data;
  const cur = auction.settings.currency;
  const teamColor = (tid: string) => teams.find((t) => t.id === tid)?.color ?? "#94a3b8";
  const maxSpent = Math.max(0, ...stats.teams.map((t) => t.spent));
  const maxCat = Math.max(0, ...stats.categories.map((c) => c.spent));
  const catColor = (n: string) => auction.categories.find((c) => c.name === n)?.color;

  async function exportAs(kind: "pdf" | "xlsx") {
    setExporting(kind);
    try {
      if (kind === "pdf") await exportSummaryPdf(data!);
      else await exportSummaryXlsx(data!);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(null);
    }
  }

  const tiles = [
    { label: "Players sold", value: String(stats.sold) },
    { label: "Unsold", value: String(stats.unsold) },
    { label: "Still in pool", value: String(stats.available) },
    { label: "Total spent", value: formatMoney(stats.totalSpent, cur) },
    { label: "Average price", value: formatMoney(stats.averagePrice, cur) },
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/auctions/${id}`} className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> {auction.name}
          </Link>
        }
        title="Auction summary"
        description={<AuctionStatusBadge status={auction.status} archived={auction.archived} />}
        actions={
          <>
            <Button variant="outline" onClick={() => setReuseOpen(true)}>
              <Copy /> Reuse for next season
            </Button>
            <Button variant="outline" loading={exporting === "xlsx"} onClick={() => exportAs("xlsx")}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button variant="accent" loading={exporting === "pdf"} onClick={() => exportAs("pdf")}>
              <FileDown /> PDF report
            </Button>
          </>
        }
      />
      <AuctionSubnav auctionId={id} displayCode={auction.displayCode} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t.label}</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular">{t.value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          { label: "Highest-priced player", p: stats.highest },
          { label: "Lowest-priced player", p: stats.lowest },
        ].map(({ label, p }) => (
          <Card key={label} className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
            {p ? (
              <>
                <p className="mt-1 truncate font-display text-2xl font-extrabold uppercase">{p.name}</p>
                <p className="text-sm text-muted-foreground">
                  {teams.find((t) => t.id === p.teamId)?.name} · {p.category}
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold text-accent tabular">{formatMoney(p.price, cur)}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No sales yet</p>
            )}
          </Card>
        ))}
        <Card className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Trophy className="size-3.5 text-accent" /> Most expensive squad
          </p>
          {stats.mostExpensiveTeam ? (
            <>
              <p className="mt-1 truncate font-display text-2xl font-extrabold uppercase">{stats.mostExpensiveTeam.name}</p>
              <p className="text-sm text-muted-foreground">{stats.mostExpensiveTeam.players} players</p>
              <p className="mt-2 font-display text-3xl font-extrabold text-accent tabular">{formatMoney(stats.mostExpensiveTeam.spent, cur)}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No sales yet</p>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Team-wise spending</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.teams.map((t) => (
              <Bar
                key={t.teamId}
                label={t.name}
                value={t.spent}
                max={maxSpent}
                color={teamColor(t.teamId)}
                display={formatMoney(t.spent, cur)}
                tooltip={`${t.name}: spent ${formatMoney(t.spent, cur)} of ${formatMoney(t.budget, cur)} · ${t.players} players`}
              />
            ))}
            <Table className="mt-4">
              <THead>
                <TR>
                  <TH>Team</TH>
                  <TH className="text-right">Players</TH>
                  <TH className="text-right">Spent</TH>
                  <TH className="text-right">Remaining</TH>
                </TR>
              </THead>
              <TBody>
                {stats.teams.map((t) => (
                  <TR key={t.teamId}>
                    <TD className="font-semibold">{t.name}</TD>
                    <TD className="text-right tabular">
                      {t.players}
                      {t.retained ? <span className="text-xs text-muted-foreground"> ({t.retained} R)</span> : null}
                    </TD>
                    <TD className="text-right tabular">{formatMoney(t.spent, cur)}</TD>
                    <TD className="text-right font-semibold tabular text-success">{formatMoney(t.remaining, cur)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Category-wise spending</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.categories.length === 0 && <p className="text-sm text-muted-foreground">No sales yet.</p>}
            {stats.categories.map((c) => (
              <Bar
                key={c.category}
                label={c.category}
                value={c.spent}
                max={maxCat}
                color="var(--accent)"
                display={formatMoney(c.spent, cur)}
                tooltip={`${c.category}: ${c.count} players · ${formatMoney(c.spent, cur)} total · avg ${formatMoney(c.average, cur)}`}
              />
            ))}
            {stats.categories.length > 0 && (
              <Table className="mt-4">
                <THead>
                  <TR>
                    <TH>Category</TH>
                    <TH className="text-right">Players</TH>
                    <TH className="text-right">Spent</TH>
                    <TH className="text-right">Average</TH>
                  </TR>
                </THead>
                <TBody>
                  {stats.categories.map((c) => (
                    <TR key={c.category}>
                      <TD>
                        <CategoryPill name={c.category} color={catColor(c.category)} />
                      </TD>
                      <TD className="text-right tabular">{c.count}</TD>
                      <TD className="text-right tabular">{formatMoney(c.spent, cur)}</TD>
                      <TD className="text-right tabular">{formatMoney(c.average, cur)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-display text-2xl font-extrabold uppercase">Squads</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {teams.map((t) => {
          const squad = players.filter((p) => p.status === "sold" && p.teamId === t.id);
          const st = stats.teams.find((s) => s.teamId === t.id);
          return (
            <Card key={t.id} className="overflow-hidden">
              <div className="h-1.5" style={{ background: t.color }} />
              <CardHeader>
                <CardTitle className="font-display text-xl uppercase">{t.name}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {t.captainName ? `Capt. ${t.captainName} · ` : ""}
                  {squad.length} players · {formatMoney(st?.spent ?? 0, cur)} spent · {formatMoney(st?.remaining ?? t.budget, cur)} left
                </p>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {squad.map((p) => (
                    <li key={p.id} className="flex items-center justify-between py-1.5">
                      <span className="min-w-0 truncate">
                        <b>{p.name}</b> <span className="text-muted-foreground">· {p.role}</span>
                        {p.acquisition === "retained" && <span className="ml-1 text-xs font-semibold text-accent">R</span>}
                      </span>
                      <span className="shrink-0 font-semibold tabular">{formatMoney(p.price, cur)}</span>
                    </li>
                  ))}
                  {squad.length === 0 && <li className="py-3 text-muted-foreground">No players</li>}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {players.some((p) => p.status === "unsold") && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Unsold players</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {players
              .filter((p) => p.status === "unsold")
              .map((p) => (
                <span key={p.id} className="rounded-full border px-3 py-1 text-sm">
                  {p.name} <span className="text-muted-foreground">· {p.category}</span>
                </span>
              ))}
          </CardContent>
        </Card>
      )}

      <ReuseAuctionDialog auction={auction} open={reuseOpen} onOpenChange={setReuseOpen} />
    </>
  );
}
