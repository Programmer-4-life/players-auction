import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(amount: number | null | undefined, currency = "Rs.") {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return `${currency} ${Math.round(amount).toLocaleString("en-US")}`;
}

/** Compact money for tight spaces: Rs. 12.5K, Rs. 1.2M */
export function formatMoneyShort(amount: number | null | undefined, currency = "Rs.") {
  if (amount === null || amount === undefined) return "—";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) return `${currency} ${(amount / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M`;
  if (abs >= 10_000) return `${currency} ${(amount / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}K`;
  return formatMoney(amount, currency);
}

export function formatDate(value: string | Date | null | undefined, withTime = false) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function formatTime(value: string | Date | number) {
  const d = new Date(value);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
}

/** Deterministic palette for teams without a chosen colour. */
export const TEAM_COLORS = [
  "#f59e0b",
  "#3b82f6",
  "#10b981",
  "#ef4444",
  "#a855f7",
  "#06b6d4",
  "#f97316",
  "#ec4899",
  "#84cc16",
  "#6366f1",
];

export const CATEGORY_COLORS: Record<string, string> = {
  Platinum: "#a5b4fc",
  Gold: "#fbbf24",
  Silver: "#cbd5e1",
  Bronze: "#d97706",
  Emerging: "#34d399",
};
