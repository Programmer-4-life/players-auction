import { z } from "zod";
import { BOWLING_STYLES, PLAYING_ROLES } from "@/lib/auction/types";
import { hexColor, imageField, money, optionalMoney, requiredText, text } from "./common";

export const categorySchema = z.object({
  name: requiredText(40, "Category name"),
  color: hexColor,
  defaultBasePrice: money.default(0),
  defaultMaxBudget: optionalMoney,
  order: z.coerce.number().int().min(0).max(1000).default(0),
});
export type CategoryInput = z.input<typeof categorySchema>;

export const playerSchema = z.object({
  name: requiredText(80, "Player name"),
  imageUrl: imageField,
  role: z.enum(PLAYING_ROLES, { message: "Select a playing role" }),
  bowlingStyle: z.enum(BOWLING_STYLES).default("N/A"),
  battingStyle: text(40).optional().default(""),
  category: requiredText(40, "Category"),
  basePrice: money,
  notes: text(1000).optional().default(""),
});
export type PlayerInput = z.input<typeof playerSchema>;
export type PlayerData = z.output<typeof playerSchema>;

export const playerImportSchema = z.object({
  players: z.array(playerSchema).min(1, "No players to import").max(1000, "Max 1000 rows per import"),
});

export const teamCategoryBudgetSchema = z.object({
  category: requiredText(40, "Category"),
  maxBudget: optionalMoney,
});

export const teamSchema = z.object({
  name: requiredText(60, "Team name"),
  logoUrl: imageField,
  captainName: text(80).optional().default(""),
  captainImageUrl: imageField,
  color: hexColor,
  defaultBudget: money,
  maxSquadSize: z.coerce.number().int().min(1).max(100),
  categoryBudgets: z.array(teamCategoryBudgetSchema).max(50).optional().default([]),
});
export type TeamInput = z.input<typeof teamSchema>;
export type TeamData = z.output<typeof teamSchema>;
