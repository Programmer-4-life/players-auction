import type { AuctionDetailDTO, AuctionPlayerDTO, AuctionTeamDTO } from "@/lib/dto";

export interface AuctionBundle {
  auction: AuctionDetailDTO;
  teams: AuctionTeamDTO[];
  players: AuctionPlayerDTO[];
}

export interface SetupTabProps {
  bundle: AuctionBundle;
  reload: () => Promise<void>;
}
