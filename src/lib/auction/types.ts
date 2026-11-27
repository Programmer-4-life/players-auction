/**
 * Shared domain types used by both the server (services, models) and the client (live UI).
 * Keep this file free of server-only imports.
 */

export const PLAYING_ROLES = ["Batsman", "Bowler", "All-Rounder", "Wicketkeeper"] as const;
export type PlayingRole = (typeof PLAYING_ROLES)[number];

export const BOWLING_STYLES = ["Fast", "Medium", "Spin", "N/A"] as const;
export type BowlingStyle = (typeof BOWLING_STYLES)[number];

export const BATTING_STYLES = ["Right-hand", "Left-hand"] as const;

export const AUCTION_STATUSES = ["draft", "live", "paused", "completed"] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export const LOT_PHASES = ["idle", "bidding", "sold", "unsold"] as const;
export type LotPhase = (typeof LOT_PHASES)[number];

export const PLAYER_STATUSES = ["available", "live", "sold", "unsold"] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export const ACQUISITIONS = ["auction", "retained", "manual"] as const;
export type Acquisition = (typeof ACQUISITIONS)[number];

export interface IncrementRule {
  /** Applies when the current bid is >= this amount. */
  fromAmount: number;
  increment: number;
}

export interface AuctionSettings {
  currency: string;
  totalBudget: number;
  minSquadSize: number;
  maxSquadSize: number;
  defaultBasePrice: number;
  minIncrement: number;
  incrementRules: IncrementRule[];
  maxBid: number | null;
  timerSeconds: number;
  /** Reject bids that would leave a team unable to reach the minimum squad size. */
  enforceReserve: boolean;
  /** When false only the organizer console can place bids (on behalf of teams). */
  allowCaptainBidding: boolean;
  rules: string;
}

export interface AuctionCategoryConfig {
  name: string;
  basePrice: number;
  /** Per-team spending cap for this category (null = unlimited). */
  maxBudgetPerTeam: number | null;
  /** Per-team player cap for this category (null = unlimited). */
  maxPlayersPerTeam: number | null;
  color: string;
  order: number;
}

export interface TeamCategoryBudget {
  category: string;
  maxBudget: number | null;
}

/** Minimal team shape required by the rules engine. */
export interface RuleTeam {
  id: string;
  budget: number;
  maxSquadSize: number | null;
  categoryBudgets: TeamCategoryBudget[];
}

/** Minimal player shape required by the rules engine. */
export interface RulePlayer {
  id: string;
  category: string;
  status: PlayerStatus;
  teamId: string | null;
  price: number | null;
}

export interface TeamStanding {
  teamId: string;
  budget: number;
  spent: number;
  remaining: number;
  squadSize: number;
  maxSquadSize: number;
  categorySpent: Record<string, number>;
  categoryCount: Record<string, number>;
}

export type BidErrorCode =
  | "NOT_BIDDING"
  | "TIMER_EXPIRED"
  | "NOT_PARTICIPATING"
  | "ALREADY_HIGHEST"
  | "BELOW_MINIMUM"
  | "ABOVE_MAX_BID"
  | "SQUAD_FULL"
  | "INSUFFICIENT_BUDGET"
  | "RESERVE_REQUIRED"
  | "CATEGORY_BUDGET"
  | "CATEGORY_LIMIT"
  | "INVALID_AMOUNT";

export type RuleResult = { ok: true } | { ok: false; code: BidErrorCode; message: string };
