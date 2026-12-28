import { randomUUID } from "node:crypto";
import { notifyRevision } from "./bus";
import { sql, withTransaction } from "./db";
import {
  MAX_GAMES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  cleanCustomPoints,
  cleanName,
  defaultFullPoints,
  initialsFor,
  isScoringMode,
  placesNeeded,
  pointsForPlace,
  pointsPreview,
  rankPlayers,
} from "./scoring";
import type {
  AppState,
  Game,
  GameStatus,
  Placement,
  Player,
  ScoringMode,
  Settings,
} from "./types";

type MetaRow = {
  revision: string | number;
  scoring_mode: string;
  custom_points: number[] | string;
};

type PlayerRow = {
  id: string;
  name: string;
  color: string;
  sort_order: number;
};

type GameRow = {
  id: string;
  name: string;
  sort_order: number;
};

type PlacementRow = {
  game_id: string;
  player_id: string;
  place: number;
};

function asNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function parseCustomPoints(value: number[] | string): number[] {
  if (Array.isArray(value)) return value.map((n) => Number(n));
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map((n) => Number(n)) : defaultFullPoints(8);
  } catch {
    return defaultFullPoints(8);
  }
}

async function bumpRevision(
  query: typeof sql,
): Promise<number> {
  const rows = await query<{ revision: string | number }>(
    "update app_meta set revision = revision + 1 where id = 1 returning revision",
  );
  return asNumber(rows[0]?.revision ?? 1);
}

export async function getRevision(): Promise<number> {
  const rows = await sql<{ revision: string | number }>(
    "select revision from app_meta where id = 1",
  );
  return asNumber(rows[0]?.revision ?? 1);
}

export async function getState(): Promise<AppState> {
  const metaRows = await sql<MetaRow>(
    "select revision, scoring_mode, custom_points from app_meta where id = 1",
  );
  const playerRows = await sql<PlayerRow>(
    "select id, name, color, sort_order from players order by sort_order, name",
  );
  const gameRows = await sql<GameRow>(
    "select id, name, sort_order from games order by sort_order, name",
  );
  const placementRows = await sql<PlacementRow>(
    "select game_id, player_id, place from game_placements order by game_id, place",
  );

  const meta = metaRows[0];
  const scoringMode: ScoringMode = isScoringMode(meta?.scoring_mode)
    ? meta.scoring_mode
    : "full";
  const customPoints = parseCustomPoints(meta?.custom_points ?? defaultFullPoints(8));
  const playerCount = playerRows.length;
  const needed = placesNeeded(scoringMode, playerCount, customPoints);

  const placementsByGame = new Map<string, Placement[]>();
  for (const row of placementRows) {
    const list = placementsByGame.get(row.game_id) ?? [];
    list.push({ playerId: row.player_id, place: row.place });
    placementsByGame.set(row.game_id, list);
  }

  const totals = new Map<string, { points: number; wins: number }>();
  for (const player of playerRows) {
    totals.set(player.id, { points: 0, wins: 0 });
  }

  const playerName = new Map(playerRows.map((p) => [p.id, p.name]));

  const games: Game[] = gameRows.map((game) => {
    const placements = (placementsByGame.get(game.id) ?? []).filter((p) =>
      totals.has(p.playerId),
    );
    const complete = placements.length >= needed && needed > 0;
    if (complete) {
      for (const placement of placements) {
        const total = totals.get(placement.playerId);
        if (!total) continue;
        total.points += pointsForPlace(
          scoringMode,
          placement.place,
          playerCount,
          customPoints,
        );
        if (placement.place === 1) total.wins += 1;
      }
    }
    const winner = placements.find((p) => p.place === 1);
    let status: GameStatus = "up_next";
    if (complete) status = "done";
    else if (placements.length > 0) status = "in_progress";
    return {
      id: game.id,
      name: game.name,
      sortOrder: game.sort_order,
      status,
      winnerId: complete ? (winner?.playerId ?? null) : null,
      winnerName: complete && winner ? (playerName.get(winner.playerId) ?? null) : null,
      placements,
    };
  });

  const ranked = rankPlayers(
    playerRows.map((player) => {
      const total = totals.get(player.id) ?? { points: 0, wins: 0 };
      return {
        id: player.id,
        name: player.name,
        sortOrder: player.sort_order,
        points: total.points,
        wins: total.wins,
      };
    }),
  );

  const colorById = new Map(playerRows.map((p) => [p.id, p.color]));
  const players: Player[] = ranked.map((player) => ({
    id: player.id,
    name: player.name,
    color: colorById.get(player.id) ?? PLAYER_COLORS[0],
    sortOrder: player.sortOrder,
    initials: initialsFor(player.name),
    points: player.points,
    wins: player.wins,
    rank: player.rank,
    pick: player.pick,
    tied: player.tied,
  }));

  const settings: Settings = {
    scoringMode,
    customPoints,
    placesNeeded: needed,
    pointsPreview: pointsPreview(scoringMode, playerCount, customPoints),
  };

  return {
    revision: asNumber(meta?.revision ?? 1),
    settings,
    players,
    games,
  };
}

async function finishWrite(revision: number): Promise<AppState> {
  notifyRevision(revision);
  return getState();
}

export async function renamePlayer(id: string, rawName: unknown): Promise<AppState> {
  const name = cleanName(rawName);
  if (!name) throw Object.assign(new Error("Enter a name up to 32 characters."), { status: 400 });
  const revision = await withTransaction(async (query) => {
    const updated = await query<{ id: string }>(
      "update players set name = $1, updated_at = now() where id = $2 returning id",
      [name, id],
    );
    if (updated.length === 0) {
      throw Object.assign(new Error("Player not found."), { status: 404 });
    }
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function addPlayer(rawName: unknown): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    const countRows = await query<{ count: string | number }>(
      "select count(*)::int as count from players",
    );
    const count = asNumber(countRows[0]?.count ?? 0);
    if (count >= MAX_PLAYERS) {
      throw Object.assign(new Error("You can have up to 16 players."), { status: 400 });
    }
    const name = cleanName(rawName) ?? `Player ${count + 1}`;
    const color = PLAYER_COLORS[count % PLAYER_COLORS.length];
    await query(
      "insert into players (id, name, color, sort_order) values ($1, $2, $3, $4)",
      [randomUUID(), name, color, count + 1],
    );
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function removePlayer(id: string): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    const countRows = await query<{ count: string | number }>(
      "select count(*)::int as count from players",
    );
    if (asNumber(countRows[0]?.count ?? 0) <= MIN_PLAYERS) {
      throw Object.assign(new Error("Keep at least 2 players."), { status: 400 });
    }
    const deleted = await query<{ id: string }>(
      "delete from players where id = $1 returning id",
      [id],
    );
    if (deleted.length === 0) {
      throw Object.assign(new Error("Player not found."), { status: 404 });
    }
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function renameGame(id: string, rawName: unknown): Promise<AppState> {
  const name = cleanName(rawName);
  if (!name) throw Object.assign(new Error("Enter a game name up to 32 characters."), { status: 400 });
  const revision = await withTransaction(async (query) => {
    const updated = await query<{ id: string }>(
      "update games set name = $1, updated_at = now() where id = $2 returning id",
      [name, id],
    );
    if (updated.length === 0) {
      throw Object.assign(new Error("Game not found."), { status: 404 });
    }
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function addGame(rawName: unknown): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    const countRows = await query<{ count: string | number }>(
      "select count(*)::int as count from games",
    );
    const count = asNumber(countRows[0]?.count ?? 0);
    if (count >= MAX_GAMES) {
      throw Object.assign(new Error("You can have up to 24 games."), { status: 400 });
    }
    const name = cleanName(rawName) ?? `Game ${count + 1}`;
    await query(
      "insert into games (id, name, sort_order) values ($1, $2, $3)",
      [randomUUID(), name, count + 1],
    );
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function removeGame(id: string): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    const countRows = await query<{ count: string | number }>(
      "select count(*)::int as count from games",
    );
    if (asNumber(countRows[0]?.count ?? 0) <= 1) {
      throw Object.assign(new Error("Keep at least 1 game."), { status: 400 });
    }
    const deleted = await query<{ id: string }>(
      "delete from games where id = $1 returning id",
      [id],
    );
    if (deleted.length === 0) {
      throw Object.assign(new Error("Game not found."), { status: 404 });
    }
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function saveResults(
  gameId: string,
  rawOrder: unknown,
): Promise<AppState> {
  if (!Array.isArray(rawOrder)) {
    throw Object.assign(new Error("Send the finish order as a list of players."), {
      status: 400,
    });
  }
  const order = rawOrder.map((id) => String(id));
  if (order.length > MAX_PLAYERS) {
    throw Object.assign(new Error("Too many placements."), { status: 400 });
  }
  if (new Set(order).size !== order.length) {
    throw Object.assign(new Error("Each player can only be placed once."), {
      status: 400,
    });
  }

  const revision = await withTransaction(async (query) => {
    const games = await query<{ id: string }>("select id from games where id = $1", [
      gameId,
    ]);
    if (games.length === 0) {
      throw Object.assign(new Error("Game not found."), { status: 404 });
    }
    const players = await query<{ id: string }>("select id from players");
    const known = new Set(players.map((p) => p.id));
    for (const playerId of order) {
      if (!known.has(playerId)) {
        throw Object.assign(new Error("Unknown player in finish order."), {
          status: 400,
        });
      }
    }
    await query("delete from game_placements where game_id = $1", [gameId]);
    for (let i = 0; i < order.length; i += 1) {
      await query(
        "insert into game_placements (game_id, player_id, place) values ($1, $2, $3)",
        [gameId, order[i], i + 1],
      );
    }
    await query("update games set updated_at = now() where id = $1", [gameId]);
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function clearResults(gameId: string): Promise<AppState> {
  return saveResults(gameId, []);
}

export async function updateSettings(body: {
  scoringMode?: unknown;
  customPoints?: unknown;
}): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    const current = await query<MetaRow>(
      "select revision, scoring_mode, custom_points from app_meta where id = 1",
    );
    let mode = current[0]?.scoring_mode ?? "full";
    let custom = parseCustomPoints(current[0]?.custom_points ?? defaultFullPoints(8));
    if (body.scoringMode !== undefined) {
      if (!isScoringMode(body.scoringMode)) {
        throw Object.assign(new Error("Unknown scoring mode."), { status: 400 });
      }
      mode = body.scoringMode;
    }
    if (body.customPoints !== undefined) {
      const cleaned = cleanCustomPoints(body.customPoints);
      if (!cleaned) {
        throw Object.assign(new Error("Custom points must be whole numbers from 0 to 99."), {
          status: 400,
        });
      }
      custom = cleaned;
    }
    await query(
      "update app_meta set scoring_mode = $1, custom_points = $2::jsonb where id = 1",
      [mode, JSON.stringify(custom)],
    );
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export async function resetScores(): Promise<AppState> {
  const revision = await withTransaction(async (query) => {
    await query("delete from game_placements");
    return bumpRevision(query);
  });
  return finishWrite(revision);
}

export function errorStatus(error: unknown): number {
  if (typeof error === "object" && error && "status" in error) {
    const status = Number((error as { status: number }).status);
    if (status >= 400 && status < 600) return status;
  }
  return 500;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}
