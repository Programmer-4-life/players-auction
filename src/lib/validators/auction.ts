import { z } from "zod";
import { BOWLING_STYLES, PLAYING_ROLES } from "@/lib/auction/types";
import { hexColor, imageField, money, objectId, optionalMoney, requiredText, text } from "./common";
import { teamCategoryBudgetSchema } from "./library";

export const incrementRuleSchema = z.object({
  fromAmount: money,
  increment: money.refine((v) => v > 0, "Increment must be greater than 0"),
});

export const auctionSettingsSchema = z
  .object({
    currency: text(8).optional().default("Rs."),
    totalBudget: money,
    minSquadSize: z.coerce.number().int().min(0).max(100),
    maxSquadSize: z.coerce.number().int().min(1).max(100),
    defaultBasePrice: money,
    minIncrement: money.refine((v) => v > 0, "Minimum increment must be greater than 0"),
    incrementRules: z.array(incrementRuleSchema).max(20).default([]),
    maxBid: optionalMoney,
    timerSeconds: z.coerce.number().int().min(5, "At least 5 seconds").max(600),
    enforceReserve: z.boolean().default(true),
    allowCaptainBidding: z.boolean().default(true),
    rules: text(5000).optional().default(""),
  })
  .refine((s) => s.minSquadSize <= s.maxSquadSize, {
    message: "Minimum squad size cannot exceed maximum squad size",
    path: ["minSquadSize"],
  });

export const auctionCategorySchema = z.object({
  name: requiredText(40, "Category name"),
  basePrice: money,
  maxBudgetPerTeam: optionalMoney,
  maxPlayersPerTeam: z
    .union([z.coerce.number().int().min(0).max(100), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  color: hexColor,
  order: z.coerce.number().int().min(0).max(1000).default(0),
});

export const createAuctionSchema = z.object({
  name: requiredText(120, "Auction name"),
  description: text(2000).optional().default(""),
  date: z.coerce.date().nullable().optional().default(null),
  settings: auctionSettingsSchema,
  categories: z
    .array(auctionCategorySchema)
    .max(30)
    .refine((cats) => new Set(cats.map((c) => c.name.toLowerCase())).size === cats.length, "Category names must be unique"),
  teamIds: z.array(objectId).max(50).default([]),
  playerIds: z.array(objectId).max(2000).default([]),
});
export type CreateAuctionInput = z.input<typeof createAuctionSchema>;

export const updateAuctionSchema = z.object({
  name: requiredText(120, "Auction name").optional(),
  description: text(2000).optional(),
  date: z.coerce.date().nullable().optional(),
  settings: auctionSettingsSchema.optional(),
  categories: createAuctionSchema.shape.categories.optional(),
  archived: z.boolean().optional(),
});

export const auctionTeamSchema = z.object({
  name: requiredText(60, "Team name"),
  logoUrl: imageField,
  captainName: text(80).optional().default(""),
  captainImageUrl: imageField,
  color: hexColor,
  budget: money,
  maxSquadSize: z
    .union([z.coerce.number().int().min(1).max(100), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  categoryBudgets: z.array(teamCategoryBudgetSchema).max(50).optional().default([]),
});

export const auctionPlayerSchema = z.object({
  name: requiredText(80, "Player name"),
  imageUrl: imageField,
  role: z.enum(PLAYING_ROLES),
  bowlingStyle: z.enum(BOWLING_STYLES).default("N/A"),
  battingStyle: text(40).optional().default(""),
  category: requiredText(40, "Category"),
  basePrice: money,
  notes: text(1000).optional().default(""),
});

export const addFromLibrarySchema = z.object({
  ids: z.array(objectId).min(1).max(2000),
});

export const moveSchema = z.object({
  auctionPlayerId: objectId,
  toTeamId: objectId.nullable(),
  price: money.optional(),
});

export const duplicateSchema = z.object({
  name: requiredText(120, "Auction name"),
  includeTeams: z.boolean().default(true),
  includePlayers: z.boolean().default(true),
  /** Carry previous squads into the new auction as retained players. */
  carryOverSquads: z.boolean().default(false),
  refreshFromLibrary: z.boolean().default(false),
});

// ---- Live -------------------------------------------------------------
export const bidSchema = z.object({
  amount: z.coerce.number().int().positive(),
  expectedVersion: z.coerce.number().int().min(0),
  teamId: objectId.optional(),
});

export const presentSchema = z.object({
  auctionPlayerId: objectId.optional(),
  /** Random pick restricted to these categories when no player given. */
  category: z.string().max(40).optional(),
  includeUnsold: z.boolean().optional().default(false),
  expectedVersion: z.coerce.number().int().min(0).optional(),
});

export const controlSchema = z.object({
  action: z.enum(["start", "pause", "resume", "complete", "reopen", "sell", "unsold", "withdraw", "undo-bid", "undo-result", "reset-timer"]),
  expectedVersion: z.coerce.number().int().min(0).optional(),
});

export const joinSchema = z.object({
  pin: z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{6,10}$/, "Invalid PIN")),
});
