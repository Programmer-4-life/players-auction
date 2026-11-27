import mongoose, { Schema, type Model, type Types } from "mongoose";
import {
  ACQUISITIONS,
  AUCTION_STATUSES,
  BOWLING_STYLES,
  LOT_PHASES,
  PLAYER_STATUSES,
  PLAYING_ROLES,
  type Acquisition,
  type AuctionStatus,
  type BowlingStyle,
  type LotPhase,
  type PlayerStatus,
  type PlayingRole,
} from "@/lib/auction/types";
import { categoryBudgetSchema, type ICategoryBudget } from "./library";

// ---------------------------------------------------------------- Auction
export interface IAuctionSettings {
  currency: string;
  totalBudget: number;
  minSquadSize: number;
  maxSquadSize: number;
  defaultBasePrice: number;
  minIncrement: number;
  incrementRules: { fromAmount: number; increment: number }[];
  maxBid: number | null;
  timerSeconds: number;
  enforceReserve: boolean;
  allowCaptainBidding: boolean;
  rules: string;
}

export interface IAuctionCategory {
  name: string;
  basePrice: number;
  maxBudgetPerTeam: number | null;
  maxPlayersPerTeam: number | null;
  color: string;
  order: number;
}

export interface ILastResult {
  playerId: Types.ObjectId;
  teamId: Types.ObjectId | null;
  price: number | null;
  outcome: "sold" | "unsold";
  at: Date;
  applied: boolean;
}

export interface ILiveState {
  phase: LotPhase;
  /** Optimistic-concurrency version. Incremented on every live mutation. */
  version: number;
  currentPlayerId: Types.ObjectId | null;
  currentBid: number | null;
  currentBidderTeamId: Types.ObjectId | null;
  previousBidderTeamId: Types.ObjectId | null;
  bidCount: number;
  deadline: Date | null;
  pausedRemainingMs: number | null;
  lotStartedAt: Date | null;
  lastResult: ILastResult | null;
}

export interface IAuction {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  description: string;
  date: Date | null;
  status: AuctionStatus;
  archived: boolean;
  displayCode: string;
  settings: IAuctionSettings;
  categories: IAuctionCategory[];
  live: ILiveState;
  sourceAuctionId: Types.ObjectId | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const settingsSchema = new Schema<IAuctionSettings>(
  {
    currency: { type: String, default: "Rs." },
    totalBudget: { type: Number, required: true, min: 0 },
    minSquadSize: { type: Number, default: 0, min: 0 },
    maxSquadSize: { type: Number, required: true, min: 1 },
    defaultBasePrice: { type: Number, default: 0, min: 0 },
    minIncrement: { type: Number, required: true, min: 1 },
    incrementRules: {
      type: [new Schema({ fromAmount: Number, increment: Number }, { _id: false })],
      default: [],
    },
    maxBid: { type: Number, default: null },
    timerSeconds: { type: Number, default: 20, min: 5 },
    enforceReserve: { type: Boolean, default: true },
    allowCaptainBidding: { type: Boolean, default: true },
    rules: { type: String, default: "" },
  },
  { _id: false },
);

const auctionCategorySchema = new Schema<IAuctionCategory>(
  {
    name: { type: String, required: true },
    basePrice: { type: Number, required: true, min: 0 },
    maxBudgetPerTeam: { type: Number, default: null },
    maxPlayersPerTeam: { type: Number, default: null },
    color: { type: String, default: "#94a3b8" },
    order: { type: Number, default: 0 },
  },
  { _id: false },
);

const lastResultSchema = new Schema<ILastResult>(
  {
    playerId: { type: Schema.Types.ObjectId, required: true },
    teamId: { type: Schema.Types.ObjectId, default: null },
    price: { type: Number, default: null },
    outcome: { type: String, enum: ["sold", "unsold"], required: true },
    at: { type: Date, required: true },
    applied: { type: Boolean, default: false },
  },
  { _id: false },
);

const liveSchema = new Schema<ILiveState>(
  {
    phase: { type: String, enum: LOT_PHASES, default: "idle" },
    version: { type: Number, default: 0 },
    currentPlayerId: { type: Schema.Types.ObjectId, default: null },
    currentBid: { type: Number, default: null },
    currentBidderTeamId: { type: Schema.Types.ObjectId, default: null },
    previousBidderTeamId: { type: Schema.Types.ObjectId, default: null },
    bidCount: { type: Number, default: 0 },
    deadline: { type: Date, default: null },
    pausedRemainingMs: { type: Number, default: null },
    lotStartedAt: { type: Date, default: null },
    lastResult: { type: lastResultSchema, default: null },
  },
  { _id: false },
);

const auctionSchema = new Schema<IAuction>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "" },
    date: { type: Date, default: null },
    status: { type: String, enum: AUCTION_STATUSES, default: "draft" },
    archived: { type: Boolean, default: false },
    displayCode: { type: String, required: true, unique: true },
    settings: { type: settingsSchema, required: true },
    categories: { type: [auctionCategorySchema], default: [] },
    live: { type: liveSchema, default: () => ({}) },
    sourceAuctionId: { type: Schema.Types.ObjectId, ref: "Auction", default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
auctionSchema.index({ owner: 1, updatedAt: -1 });
auctionSchema.index({ owner: 1, status: 1 });

export const Auction: Model<IAuction> =
  (mongoose.models.Auction as Model<IAuction>) || mongoose.model<IAuction>("Auction", auctionSchema);

// ---------------------------------------------------------------- AuctionTeam (snapshot)
export interface IAuctionTeam {
  _id: Types.ObjectId;
  auction: Types.ObjectId;
  owner: Types.ObjectId;
  sourceTeamId: Types.ObjectId | null;
  name: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  color: string;
  budget: number;
  maxSquadSize: number | null;
  categoryBudgets: ICategoryBudget[];
  captainPin: string;
  /** Incremented when the PIN is regenerated: invalidates captain sessions. */
  pinVersion: number;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const auctionTeamSchema = new Schema<IAuctionTeam>(
  {
    auction: { type: Schema.Types.ObjectId, ref: "Auction", required: true, index: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sourceTeamId: { type: Schema.Types.ObjectId, ref: "Team", default: null },
    name: { type: String, required: true, trim: true },
    logoUrl: { type: String, default: null },
    captainName: { type: String, default: "" },
    captainImageUrl: { type: String, default: null },
    color: { type: String, default: "#f59e0b" },
    budget: { type: Number, required: true, min: 0 },
    maxSquadSize: { type: Number, default: null },
    categoryBudgets: { type: [categoryBudgetSchema], default: [] },
    captainPin: { type: String, required: true, unique: true },
    pinVersion: { type: Number, default: 1 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const AuctionTeam: Model<IAuctionTeam> =
  (mongoose.models.AuctionTeam as Model<IAuctionTeam>) || mongoose.model<IAuctionTeam>("AuctionTeam", auctionTeamSchema);

// ---------------------------------------------------------------- AuctionPlayer (snapshot)
export interface IAuctionPlayer {
  _id: Types.ObjectId;
  auction: Types.ObjectId;
  owner: Types.ObjectId;
  sourcePlayerId: Types.ObjectId | null;
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  notes: string;
  category: string;
  basePrice: number;
  status: PlayerStatus;
  team: Types.ObjectId | null;
  price: number | null;
  acquisition: Acquisition | null;
  resultAt: Date | null;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const auctionPlayerSchema = new Schema<IAuctionPlayer>(
  {
    auction: { type: Schema.Types.ObjectId, ref: "Auction", required: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sourcePlayerId: { type: Schema.Types.ObjectId, ref: "Player", default: null },
    name: { type: String, required: true, trim: true },
    imageUrl: { type: String, default: null },
    role: { type: String, enum: PLAYING_ROLES, required: true },
    bowlingStyle: { type: String, enum: BOWLING_STYLES, default: "N/A" },
    battingStyle: { type: String, default: "" },
    notes: { type: String, default: "" },
    category: { type: String, required: true },
    basePrice: { type: Number, required: true, min: 0 },
    status: { type: String, enum: PLAYER_STATUSES, default: "available" },
    team: { type: Schema.Types.ObjectId, ref: "AuctionTeam", default: null },
    price: { type: Number, default: null },
    acquisition: { type: String, enum: [...ACQUISITIONS, null], default: null },
    resultAt: { type: Date, default: null },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
auctionPlayerSchema.index({ auction: 1, status: 1 });
auctionPlayerSchema.index({ auction: 1, team: 1 });
auctionPlayerSchema.index({ auction: 1, resultAt: -1 });
auctionPlayerSchema.index({ auction: 1, sourcePlayerId: 1 });

export const AuctionPlayer: Model<IAuctionPlayer> =
  (mongoose.models.AuctionPlayer as Model<IAuctionPlayer>) ||
  mongoose.model<IAuctionPlayer>("AuctionPlayer", auctionPlayerSchema);

// ---------------------------------------------------------------- Bid
export interface IBid {
  _id: Types.ObjectId;
  auction: Types.ObjectId;
  auctionPlayer: Types.ObjectId;
  team: Types.ObjectId;
  amount: number;
  /** Auction live version this bid produced. */
  version: number;
  placedBy: "captain" | "organizer";
  voided: boolean;
  createdAt: Date;
}

const bidSchema = new Schema<IBid>(
  {
    auction: { type: Schema.Types.ObjectId, ref: "Auction", required: true },
    auctionPlayer: { type: Schema.Types.ObjectId, ref: "AuctionPlayer", required: true },
    team: { type: Schema.Types.ObjectId, ref: "AuctionTeam", required: true },
    amount: { type: Number, required: true, min: 0 },
    version: { type: Number, required: true },
    placedBy: { type: String, enum: ["captain", "organizer"], required: true },
    voided: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
bidSchema.index({ auction: 1, auctionPlayer: 1, createdAt: -1 });
bidSchema.index({ auction: 1, createdAt: -1 });
bidSchema.index({ auction: 1, version: 1 }, { unique: true });

export const Bid: Model<IBid> = (mongoose.models.Bid as Model<IBid>) || mongoose.model<IBid>("Bid", bidSchema);

// ---------------------------------------------------------------- AuctionLog (activity / history)
export const LOG_TYPES = [
  "auction_created",
  "auction_started",
  "auction_paused",
  "auction_resumed",
  "auction_completed",
  "auction_reopened",
  "settings_changed",
  "player_presented",
  "bid",
  "bid_undone",
  "player_sold",
  "player_unsold",
  "result_undone",
  "player_moved",
  "player_retained",
  "budget_changed",
  "team_changed",
  "player_added",
  "player_removed",
  "pin_regenerated",
] as const;
export type LogType = (typeof LOG_TYPES)[number];

export interface IAuctionLog {
  _id: Types.ObjectId;
  auction: Types.ObjectId;
  type: LogType;
  message: string;
  actor: string;
  data: Record<string, unknown>;
  createdAt: Date;
}

const auctionLogSchema = new Schema<IAuctionLog>(
  {
    auction: { type: Schema.Types.ObjectId, ref: "Auction", required: true },
    type: { type: String, enum: LOG_TYPES, required: true },
    message: { type: String, required: true },
    actor: { type: String, default: "system" },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auctionLogSchema.index({ auction: 1, createdAt: -1 });

export const AuctionLog: Model<IAuctionLog> =
  (mongoose.models.AuctionLog as Model<IAuctionLog>) || mongoose.model<IAuctionLog>("AuctionLog", auctionLogSchema);
