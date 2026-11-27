import type { FilterQuery } from "mongoose";
import type { CategoryDTO, Paginated, PlayerDTO, TeamDTO } from "@/lib/dto";
import type { CategoryInput, PlayerData, TeamData } from "@/lib/validators/library";
import { categorySchema } from "@/lib/validators/library";
import { resolveImages } from "@/lib/validators/common";
import { Category, Player, Team, type ICategory, type IPlayer, type ITeam } from "../models";
import { conflict, notFound } from "../errors";
import { mediaUrl, toObjectId } from "../ids";

const NO_IMAGES = { imageUrl: 0 } as const;

// ------------------------------------------------------------------ serializers
export const toCategoryDTO = (c: ICategory): CategoryDTO => ({
  id: c._id.toString(),
  name: c.name,
  color: c.color,
  defaultBasePrice: c.defaultBasePrice,
  defaultMaxBudget: c.defaultMaxBudget ?? null,
  order: c.order,
});

export const toPlayerDTO = (p: IPlayer & { hasImage?: boolean }): PlayerDTO => ({
  id: p._id.toString(),
  name: p.name,
  imageUrl: p.hasImage ? mediaUrl("player", p._id, "inline", p.updatedAt) : mediaUrl("player", p._id, p.imageUrl, p.updatedAt),
  role: p.role,
  bowlingStyle: p.bowlingStyle,
  battingStyle: p.battingStyle ?? "",
  category: p.category,
  basePrice: p.basePrice,
  notes: p.notes ?? "",
  createdAt: p.createdAt.toISOString(),
});

export const toTeamDTO = (t: ITeam): TeamDTO => ({
  id: t._id.toString(),
  name: t.name,
  logoUrl: mediaUrl("team-logo", t._id, t.logoUrl, t.updatedAt),
  captainName: t.captainName ?? "",
  captainImageUrl: mediaUrl("team-captain", t._id, t.captainImageUrl, t.updatedAt),
  color: t.color,
  defaultBudget: t.defaultBudget,
  maxSquadSize: t.maxSquadSize,
  categoryBudgets: t.categoryBudgets ?? [],
  createdAt: t.createdAt.toISOString(),
});

// ------------------------------------------------------------------ categories
export async function listCategories(ownerId: string) {
  const cats = await Category.find({ owner: ownerId }).sort({ order: 1, name: 1 }).lean();
  return cats.map(toCategoryDTO);
}

export async function createCategory(ownerId: string, input: CategoryInput) {
  const data = categorySchema.parse(input);
  const exists = await Category.findOne({ owner: ownerId, name: data.name }).collation({ locale: "en", strength: 2 });
  if (exists) throw conflict(`Category "${data.name}" already exists.`);
  const c = await Category.create({ ...data, owner: ownerId });
  return toCategoryDTO(c.toObject());
}

export async function updateCategory(ownerId: string, id: string, input: CategoryInput) {
  const data = categorySchema.parse(input);
  const existing = await Category.findOne({ _id: toObjectId(id, "Category"), owner: ownerId });
  if (!existing) throw notFound("Category");
  const oldName = existing.name;
  Object.assign(existing, data);
  await existing.save();
  // Renaming a category updates the master players that use it (auction snapshots are untouched).
  if (oldName !== data.name) await Player.updateMany({ owner: ownerId, category: oldName }, { $set: { category: data.name } });
  return toCategoryDTO(existing.toObject());
}

export async function deleteCategory(ownerId: string, id: string) {
  const c = await Category.findOne({ _id: toObjectId(id, "Category"), owner: ownerId });
  if (!c) throw notFound("Category");
  const used = await Player.countDocuments({ owner: ownerId, category: c.name });
  if (used > 0) throw conflict(`"${c.name}" is used by ${used} player(s). Reassign them first.`);
  await c.deleteOne();
}

// ------------------------------------------------------------------ players
export interface PlayerQuery {
  q?: string;
  role?: string;
  category?: string;
  bowlingStyle?: string;
  sort?: "name" | "-createdAt" | "basePrice" | "-basePrice";
  page?: number;
  pageSize?: number;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listPlayers(ownerId: string, query: PlayerQuery): Promise<Paginated<PlayerDTO>> {
  // Must be an ObjectId: aggregation $match does not cast strings like find() does.
  const filter: FilterQuery<IPlayer> = { owner: toObjectId(ownerId) };
  if (query.q) filter.name = { $regex: escapeRegex(query.q.slice(0, 80)), $options: "i" };
  if (query.role) filter.role = query.role;
  if (query.category) filter.category = query.category;
  if (query.bowlingStyle) filter.bowlingStyle = query.bowlingStyle;
  const pageSize = Math.min(Math.max(query.pageSize ?? 50, 1), 2000);
  const page = Math.max(query.page ?? 1, 1);
  const sortMap = { name: { name: 1 }, "-createdAt": { createdAt: -1 }, basePrice: { basePrice: 1 }, "-basePrice": { basePrice: -1 } } as const;
  const sort = sortMap[query.sort ?? "-createdAt"] ?? sortMap["-createdAt"];
  const [items, total] = await Promise.all([
    Player.aggregate<IPlayer & { hasImage: boolean }>([
      { $match: filter },
      { $sort: sort },
      { $skip: (page - 1) * pageSize },
      { $limit: pageSize },
      {
        $addFields: {
          hasImage: { $and: [{ $ne: ["$imageUrl", null] }, { $eq: [{ $substrCP: [{ $ifNull: ["$imageUrl", ""] }, 0, 5] }, "data:"] }] },
          imageUrl: {
            $cond: [{ $eq: [{ $substrCP: [{ $ifNull: ["$imageUrl", ""] }, 0, 5] }, "data:"] }, null, "$imageUrl"],
          },
        },
      },
    ]),
    Player.countDocuments(filter),
  ]);
  return { items: items.map(toPlayerDTO), total, page, pageSize };
}

export async function getPlayer(ownerId: string, id: string) {
  const p = await Player.findOne({ _id: toObjectId(id, "Player"), owner: ownerId }).lean();
  if (!p) throw notFound("Player");
  return toPlayerDTO(p);
}

export async function createPlayer(ownerId: string, data: PlayerData) {
  const p = await Player.create({ ...resolveImages(data, ["imageUrl"], "create"), owner: ownerId });
  return toPlayerDTO(p.toObject());
}

export async function importPlayers(ownerId: string, rows: PlayerData[]) {
  const docs = await Player.insertMany(rows.map((r) => ({ ...resolveImages(r, ["imageUrl"], "create"), owner: ownerId })));
  return { imported: docs.length };
}

export async function updatePlayer(ownerId: string, id: string, data: PlayerData) {
  const update = resolveImages(data, ["imageUrl"], "update");
  const p = await Player.findOneAndUpdate({ _id: toObjectId(id, "Player"), owner: ownerId }, { $set: update }, { new: true, runValidators: true }).lean();
  if (!p) throw notFound("Player");
  return toPlayerDTO(p);
}

export async function deletePlayers(ownerId: string, ids: string[]) {
  const res = await Player.deleteMany({ _id: { $in: ids.map((i) => toObjectId(i, "Player")) }, owner: ownerId });
  return { deleted: res.deletedCount };
}

export async function exportPlayers(ownerId: string) {
  const players = await Player.find({ owner: ownerId }, NO_IMAGES).sort({ name: 1 }).lean();
  return players.map((p) => ({
    name: p.name,
    role: p.role,
    bowlingStyle: p.bowlingStyle,
    battingStyle: p.battingStyle,
    category: p.category,
    basePrice: p.basePrice,
    notes: p.notes,
  }));
}

// ------------------------------------------------------------------ teams
export async function listTeams(ownerId: string) {
  const teams = await Team.find({ owner: ownerId }).sort({ name: 1 }).lean();
  return teams.map(toTeamDTO);
}

export async function createTeam(ownerId: string, data: TeamData) {
  const t = await Team.create({ ...resolveImages(data, ["logoUrl", "captainImageUrl"], "create"), owner: ownerId });
  return toTeamDTO(t.toObject());
}

export async function updateTeam(ownerId: string, id: string, data: TeamData) {
  const update = resolveImages(data, ["logoUrl", "captainImageUrl"], "update");
  const t = await Team.findOneAndUpdate({ _id: toObjectId(id, "Team"), owner: ownerId }, { $set: update }, { new: true, runValidators: true }).lean();
  if (!t) throw notFound("Team");
  return toTeamDTO(t);
}

export async function deleteTeam(ownerId: string, id: string) {
  const res = await Team.deleteOne({ _id: toObjectId(id, "Team"), owner: ownerId });
  if (!res.deletedCount) throw notFound("Team");
}
