import Link from "next/link";
import { ArrowRight, CheckCircle2, Gavel, Plus, Radio, UserRound, Users } from "lucide-react";
import { auth } from "@/auth";
import { connectDB } from "@/server/db";
import { dashboardStats } from "@/server/services/stats";
import { PageHeader } from "@/components/layout/app-shell";
import { Avatar } from "@/components/common/avatar";
import { AuctionStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/lib/utils";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  await connectDB();
  const stats = await dashboardStats(session!.user.id);
  const live = stats.recentAuctions.filter((a) => a.status === "live" || a.status === "paused");

  const tiles = [
    { label: "Players", value: stats.totalPlayers, icon: UserRound, href: "/players" },
    { label: "Teams", value: stats.totalTeams, icon: Users, href: "/teams" },
    { label: "Auctions", value: stats.totalAuctions, icon: Gavel, href: "/auctions" },
    { label: "Completed", value: stats.completedAuctions, icon: CheckCircle2, href: "/auctions?tab=completed" },
    { label: "Ongoing", value: stats.ongoingAuctions, icon: Radio, href: "/auctions?tab=live" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Welcome${session?.user.name ? `, ${session.user.name.split(" ")[0]}` : ""}`}
        description="Your players, teams and auctions at a glance."
        actions={
          <Button asChild variant="accent">
            <Link href="/auctions/new">
              <Plus /> New auction
            </Link>
          </Button>
        }
      />

      {live.map((a) => (
        <Link
          key={a.id}
          href={`/auctions/${a.id}/control`}
          className="mb-6 flex items-center gap-4 rounded-xl border border-red-500/30 bg-gradient-to-r from-red-600/15 via-red-600/5 to-transparent p-4 transition hover:border-red-500/60"
        >
          <span className="relative flex size-3">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60" />
            <span className="relative inline-flex size-3 rounded-full bg-red-600" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-red-600 dark:text-red-400">{a.status === "paused" ? "Paused" : "Live now"}</p>
            <p className="truncate font-display text-xl font-bold uppercase">{a.name}</p>
          </div>
          <span className="hidden text-sm font-semibold sm:block">Open control room</span>
          <ArrowRight className="size-5" />
        </Link>
      ))}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="group rounded-xl border bg-card p-4 transition hover:border-accent/60">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase tracking-wider">{t.label}</span>
              <t.icon className="size-4 group-hover:text-accent" />
            </div>
            <div className="mt-2 font-display text-4xl font-extrabold tabular">{t.value}</div>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent auctions</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/auctions">
                View all <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {stats.recentAuctions.length === 0 ? (
              <EmptyState
                icon={<Gavel />}
                title="No auctions yet"
                description="Create your first auction to configure teams, categories and budgets."
                action={
                  <Button asChild variant="accent" size="sm">
                    <Link href="/auctions/new">Create auction</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y">
                {stats.recentAuctions.map((a) => (
                  <li key={a.id}>
                    <Link href={`/auctions/${a.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{a.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.teamCount} teams · {a.soldCount}/{a.playerCount} players sold · updated {formatDate(a.updatedAt)}
                        </p>
                      </div>
                      <AuctionStatusBadge status={a.status} archived={a.archived} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recently added players</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/players">
                All players <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {stats.recentPlayers.length === 0 ? (
              <EmptyState icon={<UserRound />} title="No players yet" description="Add players or import a CSV/Excel sheet." />
            ) : (
              <ul className="space-y-3">
                {stats.recentPlayers.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <Avatar name={p.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.role} · {p.category}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular">{formatMoney(p.basePrice)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
