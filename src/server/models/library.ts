import mongoose, { Schema, type Model, type Types } from "mongoose";
import { BOWLING_STYLES, PLAYING_ROLES, type BowlingStyle, type PlayingRole } from "@/lib/auction/types";

// ---------------------------------------------------------------- User
export interface IUser {
  _id: Types.ObjectId;
  email: string;
  name: string;
  image: string | null;
  provider: string;
  lastLoginAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    name: { type: String, default: "" },
    image: { type: String, default: null },
    provider: { type: String, default: "google" },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const User: Model<IUser> = (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>("User", userSchema);

// ---------------------------------------------------------------- Category
export interface ICategory {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  color: string;
  defaultBasePrice: number;
  defaultMaxBudget: number | null;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    color: { type: String, default: "#94a3b8" },
    defaultBasePrice: { type: Number, default: 0, min: 0 },
    defaultMaxBudget: { type: Number, default: null, min: 0 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
categorySchema.index({ owner: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export const Category: Model<ICategory> =
  (mongoose.models.Category as Model<ICategory>) || mongoose.model<ICategory>("Category", categorySchema);

// ---------------------------------------------------------------- Player (master library)
export interface IPlayer {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  category: string;
  basePrice: number;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const playerSchema = new Schema<IPlayer>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    imageUrl: { type: String, default: null },
    role: { type: String, enum: PLAYING_ROLES, required: true },
    bowlingStyle: { type: String, enum: BOWLING_STYLES, default: "N/A" },
    battingStyle: { type: String, default: "" },
    category: { type: String, required: true, trim: true },
    basePrice: { type: Number, required: true, min: 0 },
    notes: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true },
);
playerSchema.index({ owner: 1, name: 1 });
playerSchema.index({ owner: 1, category: 1 });
playerSchema.index({ owner: 1, createdAt: -1 });

export const Player: Model<IPlayer> = (mongoose.models.Player as Model<IPlayer>) || mongoose.model<IPlayer>("Player", playerSchema);

// ---------------------------------------------------------------- Team (master library)
export interface ICategoryBudget {
  category: string;
  maxBudget: number | null;
}

export const categoryBudgetSchema = new Schema<ICategoryBudget>(
  { category: { type: String, required: true }, maxBudget: { type: Number, default: null, min: 0 } },
  { _id: false },
);

export interface ITeam {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  color: string;
  defaultBudget: number;
  maxSquadSize: number;
  categoryBudgets: ICategoryBudget[];
  createdAt: Date;
  updatedAt: Date;
}

const teamSchema = new Schema<ITeam>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    logoUrl: { type: String, default: null },
    captainName: { type: String, default: "" },
    captainImageUrl: { type: String, default: null },
    color: { type: String, default: "#f59e0b" },
    defaultBudget: { type: Number, required: true, min: 0 },
    maxSquadSize: { type: Number, required: true, min: 1 },
    categoryBudgets: { type: [categoryBudgetSchema], default: [] },
  },
  { timestamps: true },
);
teamSchema.index({ owner: 1, name: 1 });

export const Team: Model<ITeam> = (mongoose.models.Team as Model<ITeam>) || mongoose.model<ITeam>("Team", teamSchema);
