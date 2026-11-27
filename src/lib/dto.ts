/** API response shapes shared by server serializers and client components. */
import type {
  Acquisition,
  AuctionCategoryConfig,
  AuctionSettings,
  AuctionStatus,
  BowlingStyle,
  LotPhase,
  PlayerStatus,
  PlayingRole,
  TeamCategoryBudget,
} from "./auction/types";

export interface CategoryDTO {
  id: string;
  name: string;
  color: string;
  defaultBasePrice: number;
  defaultMaxBudget: number | null;
  order: number;
}

export interface PlayerDTO {
  id: string;
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  category: string;
  basePrice: number;
  notes: string;
  createdAt: string;
}

export interface TeamDTO {
  id: string;
  name: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  color: string;
  defaultBudget: number;
  maxSquadSize: number;
  categoryBudgets: TeamCategoryBudget[];
  createdAt: string;
}

export interface AuctionListItemDTO {
  id: string;
  name: string;
  description: string;
  date: string | null;
  status: AuctionStatus;
  archived: boolean;
  teamCount: number;
  playerCount: number;
  soldCount: number;
  sourceAuctionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuctionTeamDTO {
  id: string;
  sourceTeamId: string | null;
  name: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  color: string;
  budget: number;
  maxSquadSize: number | null;
  categoryBudgets: TeamCategoryBudget[];
  captainPin: string;
  order: number;
  spent: number;
  remaining: number;
  squadSize: number;
}

export interface AuctionPlayerDTO {
  id: string;
  sourcePlayerId: string | null;
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  notes: string;
  category: string;
  basePrice: number;
  status: PlayerStatus;
  teamId: string | null;
  price: number | null;
  acquisition: Acquisition | null;
  resultAt: string | null;
}

export interface AuctionDetailDTO {
  id: string;
  name: string;
  description: string;
  date: string | null;
  status: AuctionStatus;
  archived: boolean;
  displayCode: string;
  settings: AuctionSettings;
  categories: AuctionCategoryConfig[];
  sourceAuctionId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  phase: LotPhase;
  version: number;
}

export interface AuctionLogDTO {
  id: string;
  type: string;
  message: string;
  actor: string;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
