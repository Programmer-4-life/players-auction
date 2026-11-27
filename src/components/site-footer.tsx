import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

/** Copyright line shown across public and organizer pages. */
export function SiteFooter({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <footer className={cn("py-6 text-center text-xs", dark ? "text-white/40" : "text-muted-foreground", className)}>
      © {new Date().getFullYear()}{" "}
      <a href={SITE.authorUrl} target="_blank" rel="noreferrer" className={cn("font-semibold hover:underline", dark ? "text-white/70" : "text-foreground")}>
        {SITE.author}
      </a>
      . {SITE.name}. All rights reserved.
    </footer>
  );
}
