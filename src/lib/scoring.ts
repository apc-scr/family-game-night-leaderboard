import type { ScoringMode } from "./types";

export const PLAYER_COLORS = [
  "#D4654A",
  "#2A7F74",
  "#3B6EA5",
  "#C4922A",
  "#7B4F9A",
  "#C45478",
  "#4E7A38",
  "#C56A2D",
  "#5B6B8A",
  "#8A5A3A",
  "#3D7A8C",
  "#A34B6B",
  "#6B7A32",
  "#8C6239",
  "#4A5F9A",
  "#9A4E3A",
];

export const MAX_PLAYERS = 16;
export const MIN_PLAYERS = 2;
export const MAX_GAMES = 24;
export const MAX_NAME = 32;

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function defaultFullPoints(playerCount: number): number[] {
  return Array.from({ length: playerCount }, (_, i) => playerCount - i);
}

export function placesNeeded(
  mode: ScoringMode,
  playerCount: number,
  customPoints: number[],
): number {
  if (playerCount <= 0) return 0;
  if (mode === "full") return playerCount;
  if (mode === "top3") return Math.min(3, playerCount);
  if (mode === "winner") return 1;
  return Math.min(Math.max(customPoints.length, 1), playerCount);
}

export function pointsForPlace(
  mode: ScoringMode,
  place: number,
  playerCount: number,
  customPoints: number[],
): number {
  if (place < 1) return 0;
  if (mode === "full") return Math.max(playerCount - place + 1, 0);
  if (mode === "top3") {
    if (place === 1) return 3;
    if (place === 2) return 2;
    if (place === 3) return 1;
    return 0;
  }
  if (mode === "winner") return place === 1 ? 1 : 0;
  return customPoints[place - 1] ?? 0;
}

export function pointsPreview(
  mode: ScoringMode,
  playerCount: number,
  customPoints: number[],
): number[] {
  const needed = placesNeeded(mode, playerCount, customPoints);
  return Array.from({ length: needed }, (_, i) =>
    pointsForPlace(mode, i + 1, playerCount, customPoints),
  );
}

export type RankInput = {
  id: string;
  name: string;
  sortOrder: number;
  points: number;
  wins: number;
};

export type RankedPlayer = RankInput & {
  rank: number;
  pick: number;
  tied: boolean;
};

export function rankPlayers(players: RankInput[]): RankedPlayer[] {
  const sorted = [...players].sort(
    (a, b) =>
      b.points - a.points || b.wins - a.wins || a.sortOrder - b.sortOrder,
  );
  return sorted.map((player, index) => {
    const previous = sorted[index - 1];
    const tiedWithPrevious =
      previous !== undefined &&
      previous.points === player.points &&
      previous.wins === player.wins;
    const rank = tiedWithPrevious
      ? sorted
          .slice(0, index)
          .findIndex(
            (other) =>
              other.points === player.points && other.wins === player.wins,
          ) + 1
      : index + 1;
    const tied = sorted.some(
      (other) =>
        other.id !== player.id &&
        other.points === player.points &&
        other.wins === player.wins,
    );
    return {
      ...player,
      rank: rank || index + 1,
      pick: index + 1,
      tied,
    };
  });
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  if (name.length < 1 || name.length > MAX_NAME) return null;
  return name;
}

export function isScoringMode(value: unknown): value is ScoringMode {
  return (
    value === "full" || value === "top3" || value === "winner" || value === "custom"
  );
}

export function cleanCustomPoints(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PLAYERS) {
    return null;
  }
  const points: number[] = [];
  for (const item of value) {
    const n = typeof item === "number" ? item : Number(item);
    if (!Number.isInteger(n) || n < 0 || n > 99) return null;
    points.push(n);
  }
  return points;
}
