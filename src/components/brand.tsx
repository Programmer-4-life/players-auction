import { cn } from "@/lib/utils";

/** Wordmark: a stylised gavel-meets-stumps mark. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#f5b301" />
      <path d="M9 23V11M14 23V9M19 23V11" stroke="#14110a" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M7.5 10.5h13" stroke="#14110a" strokeWidth="2" strokeLinecap="round" />
      <circle cx="24.5" cy="21.5" r="3.2" fill="#b91c1c" stroke="#14110a" strokeWidth="1.4" />
    </svg>
  );
}

export function Brand({ className, light }: { className?: string; light?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <div className="leading-none">
        <div className={cn("font-display text-lg font-extrabold uppercase tracking-wide", light && "text-white")}>Cricket Auction</div>
        <div className={cn("text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground", light && "text-white/50")}>
          Auction House
        </div>
      </div>
    </div>
  );
}
