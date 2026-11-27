"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ExternalLink, LayoutGrid, Radio, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function AuctionSubnav({ auctionId, displayCode }: { auctionId: string; displayCode?: string }) {
  const pathname = usePathname();
  const base = `/auctions/${auctionId}`;
  const links = [
    { href: base, label: "Setup", icon: Settings2, exact: true },
    { href: `${base}/control`, label: "Control room", icon: Radio },
    { href: `${base}/squads`, label: "Squads", icon: LayoutGrid },
    { href: `${base}/summary`, label: "Summary", icon: BarChart3 },
  ];
  return (
    <nav className="mb-6 flex items-center gap-1 overflow-x-auto border-b">
      {links.map((l) => {
        const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors",
              active ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <l.icon className="size-4" /> {l.label}
          </Link>
        );
      })}
      {displayCode && (
        <a
          href={`/display/${displayCode}`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          Projector <ExternalLink className="size-3.5" />
        </a>
      )}
    </nav>
  );
}
