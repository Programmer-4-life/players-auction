import { Category, User, type IUser } from "../models";
import { CATEGORY_COLORS } from "@/lib/utils";

export const DEFAULT_CATEGORIES = [
  { name: "Platinum", defaultBasePrice: 12000, defaultMaxBudget: 40000 },
  { name: "Gold", defaultBasePrice: 8000, defaultMaxBudget: 30000 },
  { name: "Silver", defaultBasePrice: 5000, defaultMaxBudget: 20000 },
  { name: "Bronze", defaultBasePrice: 3000, defaultMaxBudget: 15000 },
  { name: "Emerging", defaultBasePrice: 1000, defaultMaxBudget: 10000 },
];

export async function upsertUser(input: { email: string; name: string; image: string | null; provider: string }): Promise<IUser> {
  const email = input.email.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    existing.lastLoginAt = new Date();
    if (input.name) existing.name = input.name;
    if (input.image) existing.image = input.image;
    await existing.save();
    return existing.toObject();
  }
  const user = await User.create({ ...input, email, lastLoginAt: new Date() });
  await seedDefaultCategories(user._id.toString());
  return user.toObject();
}

export async function seedDefaultCategories(ownerId: string) {
  const count = await Category.countDocuments({ owner: ownerId });
  if (count > 0) return;
  await Category.insertMany(
    DEFAULT_CATEGORIES.map((c, i) => ({ ...c, owner: ownerId, order: i, color: CATEGORY_COLORS[c.name] ?? "#94a3b8" })),
  );
}
