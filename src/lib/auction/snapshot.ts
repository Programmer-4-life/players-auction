/** Public real-time snapshot broadcast to every connected screen. Contains no secrets. */
import type {
  Acquisition,
  AuctionCategoryConfig,
  AuctionStatus,
  BowlingStyle,
  LotPhase,
  PlayerStatus,
  PlayingRole,
} from "./types";

export interface LivePlayerCard {
  id: string;
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  category: string;
  basePrice: number;
  status: PlayerStatus;
  notes: string;
}

export interface LiveSquadMember {
  id: string;
  name: string;
  role: PlayingRole;
  category: string;
  price: number;
  acquisition: Acquisition | null;
}

export interface LiveTeam {
  id: string;
  name: string;
  color: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  budget: number;
  spent: number;
  remaining: number;
  squadSize: number;
  maxSquadSize: number;
  categorySpent: Record<string, number>;
  categoryLimits: Record<string, number | null>;
  /** Max legal bid on the current lot (null when no lot is open). */
  maxBid: number | null;
  squad: LiveSquadMember[];
}

export interface LiveBid {
  id: string;
  teamId: string;
  amount: number;
  at: string;
  placedBy: "captain" | "organizer";
}

export interface LiveActivity {
  id: string;
  type: string;
  message: string;
  at: string;
}

export interface LiveResult {
  playerId: string;
  playerName: string;
  playerImageUrl: string | null;
  category: string;
  teamId: string | null;
  price: number | null;
  outcome: "sold" | "unsold";
  at: string;
}

export interface LiveSnapshot {
  auctionId: string;
  name: string;
  status: AuctionStatus;
  displayCode: string;
  currency: string;
  timerSeconds: number;
  minSquadSize: number;
  maxSquadSize: number;
  allowCaptainBidding: boolean;
  rules: string;
  minIncrement: number;
  incrementRules: { fromAmount: number; increment: number }[];
  maxBidLimit: number | null;
  categories: AuctionCategoryConfig[];
  live: {
    phase: LotPhase;
    version: number;
    currentBid: number | null;
    currentBidderTeamId: string | null;
    previousBidderTeamId: string | null;
    bidCount: number;
    /** Epoch ms. */
    deadline: number | null;
    pausedRemainingMs: number | null;
    nextMinimumBid: number | null;
    lastResult: LiveResult | null;
  };
  currentPlayer: LivePlayerCard | null;
  teams: LiveTeam[];
  bids: LiveBid[];
  activity: LiveActivity[];
  counts: { total: number; available: number; sold: number; unsold: number };
  serverNow: number;
}
