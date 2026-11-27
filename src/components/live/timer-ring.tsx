"use client";

import { cn } from "@/lib/utils";

/** Circular countdown. Turns red and pulses in the last 5 seconds. */
export function TimerRing({ remainingMs, totalSeconds, size = 132, paused }: { remainingMs: number | null; totalSeconds: number; size?: number; paused?: boolean }) {
  const r = (size - 12) / 2;
  const c = 2 * Math.PI * r;
  const fraction = remainingMs === null ? 0 : Math.max(0, Math.min(1, remainingMs / (totalSeconds * 1000)));
  const secs = remainingMs === null ? null : Math.ceil(remainingMs / 1000);
  const urgent = secs !== null && secs <= 5 && !paused;
  const stroke = paused ? "#94a3b8" : urgent ? "#ef4444" : fraction < 0.5 ? "#f59e0b" : "#10b981";

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="timer" aria-live="off" aria-label={secs === null ? "No timer" : `${secs} seconds left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(255 255 255 / 0.08)" strokeWidth={8} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={stroke}
          strokeWidth={8}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: "stroke-dashoffset 0.1s linear, stroke 0.3s" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className={cn("font-display font-extrabold leading-none tabular text-white", urgent && "animate-urgent")} style={{ fontSize: size * 0.36 }}>
            {secs ?? "–"}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50">{paused ? "Paused" : "Sec"}</div>
        </div>
      </div>
    </div>
  );
}
