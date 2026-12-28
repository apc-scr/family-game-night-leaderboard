export type ScoringMode = "full" | "top3" | "winner" | "custom";

export type Player = {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  initials: string;
  points: number;
  wins: number;
  rank: number;
  pick: number;
  tied: boolean;
};

export type Placement = {
  playerId: string;
  place: number;
};

export type GameStatus = "up_next" | "in_progress" | "done";

export type Game = {
  id: string;
  name: string;
  sortOrder: number;
  status: GameStatus;
  winnerId: string | null;
  winnerName: string | null;
  placements: Placement[];
};

export type Settings = {
  scoringMode: ScoringMode;
  customPoints: number[];
  placesNeeded: number;
  pointsPreview: number[];
};

export type AppState = {
  revision: number;
  settings: Settings;
  players: Player[];
  games: Game[];
};
