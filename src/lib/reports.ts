"use client";

import type { AuctionStats } from "./auction/stats";
import type { AuctionDetailDTO } from "./dto";
import { downloadXlsx } from "./spreadsheet";
import { formatDate, formatMoney } from "./utils";

export interface SummaryData {
  auction: AuctionDetailDTO;
  stats: AuctionStats;
  teams: { id: string; name: string; color: string; captainName: string; budget: number }[];
  players: {
    id: string;
    name: string;
    role: string;
    category: string;
    basePrice: number;
    status: string;
    teamId: string | null;
    price: number | null;
    acquisition: string | null;
  }[];
}

const fileBase = (name: string) => name.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "") || "auction";

export async function exportSummaryXlsx(d: SummaryData) {
  const teamName = (id: string | null) => d.teams.find((t) => t.id === id)?.name ?? "";
  await downloadXlsx(
    [
      {
        name: "Summary",
        rows: [
          { metric: "Auction", value: d.auction.name },
          { metric: "Date", value: formatDate(d.auction.date) },
          { metric: "Players sold", value: d.stats.sold },
          { metric: "Players unsold", value: d.stats.unsold },
          { metric: "Still available", value: d.stats.available },
          { metric: "Total spent", value: d.stats.totalSpent },
          { metric: "Average price", value: d.stats.averagePrice },
          { metric: "Highest-priced player", value: d.stats.highest ? `${d.stats.highest.name} (${d.stats.highest.price})` : "" },
          { metric: "Lowest-priced player", value: d.stats.lowest ? `${d.stats.lowest.name} (${d.stats.lowest.price})` : "" },
          { metric: "Most expensive squad", value: d.stats.mostExpensiveTeam?.name ?? "" },
        ],
      },
      {
        name: "Teams",
        rows: d.stats.teams.map((t) => ({ team: t.name, budget: t.budget, spent: t.spent, remaining: t.remaining, players: t.players, retained: t.retained })),
      },
      {
        name: "Categories",
        rows: d.stats.categories.map((c) => ({ category: c.category, players: c.count, spent: c.spent, average: c.average })),
      },
      {
        name: "Players",
        rows: d.players.map((p) => ({
          name: p.name,
          role: p.role,
          category: p.category,
          basePrice: p.basePrice,
          status: p.status,
          team: teamName(p.teamId),
          price: p.price ?? "",
          acquisition: p.acquisition ?? "",
        })),
      },
    ],
    `${fileBase(d.auction.name)}-report.xlsx`,
  );
}

export async function exportSummaryPdf(d: SummaryData) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const cur = d.auction.settings.currency;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const m = (n: number | null | undefined) => formatMoney(n, cur);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(d.auction.name, 40, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Auction report · ${formatDate(d.auction.date ?? d.auction.createdAt)} · generated ${formatDate(new Date(), true)}`, 40, 68);
  doc.setTextColor(0);

  autoTable(doc, {
    startY: 88,
    head: [["Players sold", "Unsold", "Total spent", "Highest", "Lowest", "Most expensive squad"]],
    body: [
      [
        String(d.stats.sold),
        String(d.stats.unsold),
        m(d.stats.totalSpent),
        d.stats.highest ? `${d.stats.highest.name} · ${m(d.stats.highest.price)}` : "—",
        d.stats.lowest ? `${d.stats.lowest.name} · ${m(d.stats.lowest.price)}` : "—",
        d.stats.mostExpensiveTeam ? `${d.stats.mostExpensiveTeam.name} · ${m(d.stats.mostExpensiveTeam.spent)}` : "—",
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [20, 23, 31] },
    styles: { fontSize: 9 },
  });

  autoTable(doc, {
    head: [["Team", "Budget", "Spent", "Remaining", "Players"]],
    body: d.stats.teams.map((t) => [t.name, m(t.budget), m(t.spent), m(t.remaining), String(t.players)]),
    theme: "striped",
    headStyles: { fillColor: [217, 119, 6] },
    styles: { fontSize: 9 },
  });

  autoTable(doc, {
    head: [["Category", "Players", "Spent", "Average"]],
    body: d.stats.categories.map((c) => [c.category, String(c.count), m(c.spent), m(c.average)]),
    theme: "striped",
    headStyles: { fillColor: [217, 119, 6] },
    styles: { fontSize: 9 },
  });

  for (const t of d.teams) {
    const squad = d.players.filter((p) => p.status === "sold" && p.teamId === t.id);
    autoTable(doc, {
      head: [[`${t.name}${t.captainName ? ` (Capt. ${t.captainName})` : ""}`, "Role", "Category", "Price"]],
      body: squad.length
        ? squad.map((p) => [p.name + (p.acquisition === "retained" ? " (R)" : ""), p.role, p.category, m(p.price)])
        : [["No players", "", "", ""]],
      theme: "grid",
      headStyles: { fillColor: [20, 23, 31] },
      styles: { fontSize: 9 },
    });
  }

  const unsold = d.players.filter((p) => p.status === "unsold");
  if (unsold.length) {
    autoTable(doc, {
      head: [["Unsold players", "Role", "Category", "Base price"]],
      body: unsold.map((p) => [p.name, p.role, p.category, m(p.basePrice)]),
      theme: "grid",
      headStyles: { fillColor: [185, 28, 28] },
      styles: { fontSize: 9 },
    });
  }

  doc.save(`${fileBase(d.auction.name)}-report.pdf`);
}
