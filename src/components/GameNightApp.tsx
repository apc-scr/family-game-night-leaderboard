"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ordinal } from "@/lib/scoring";
import type { AppState, Game, Player, ScoringMode } from "@/lib/types";

type Tab = "board" | "score" | "setup";

const MODE_OPTIONS: { id: ScoringMode; title: string; detail: string }[] = [
  {
    id: "full",
    title: "Full placement",
    detail: "1st gets the most points, last gets 1",
  },
  {
    id: "top3",
    title: "Top 3",
    detail: "3 points, 2 points, 1 point",
  },
  {
    id: "winner",
    title: "Winner only",
    detail: "1 point for first place",
  },
  {
    id: "custom",
    title: "Custom points",
    detail: "Choose points for each place",
  },
];

function bounceIfLocked(status: number) {
  if (status === 401) {
    window.location.reload();
    throw new Error("Enter the family password.");
  }
}

async function fetchState(): Promise<AppState> {
  const response = await fetch("/api/state", { cache: "no-store" });
  bounceIfLocked(response.status);
  if (!response.ok) throw new Error("Could not load scores.");
  return response.json() as Promise<AppState>;
}

async function send(
  path: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<AppState> {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  bounceIfLocked(response.status);
  const data = (await response.json()) as AppState & { error?: string };
  if (!response.ok) throw new Error(data.error || "Could not save.");
  return data;
}

function medalClass(rank: number): string {
  if (rank === 1) return "medal gold";
  if (rank === 2) return "medal silver";
  if (rank === 3) return "medal bronze";
  return "medal plain";
}

export function GameNightApp() {
  const [tab, setTab] = useState<Tab>("board");
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const revisionRef = useRef(0);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  const applyState = useCallback((next: AppState) => {
    revisionRef.current = next.revision;
    setState(next);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      applyState(await fetchState());
    } catch {
      setError("Could not load the leaderboard. Check your connection.");
    }
  }, [applyState]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let closed = false;
    let source: EventSource | null = null;

    const pullIfNewer = async (revision: number) => {
      if (closed || revision <= revisionRef.current) return;
      try {
        applyState(await fetchState());
      } catch {
        // Polling will retry.
      }
    };

    try {
      source = new EventSource("/api/stream");
      source.onopen = () => setLive(true);
      source.onerror = () => setLive(false);
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as { revision?: number };
          if (typeof payload.revision === "number") {
            void pullIfNewer(payload.revision);
          }
        } catch {
          // Ignore malformed events.
        }
      };
    } catch {
      setLive(false);
    }

    const poll = window.setInterval(() => {
      void fetch("/api/revision", { cache: "no-store" })
        .then((response) => response.json())
        .then((payload: { revision?: number }) => {
          if (typeof payload.revision === "number") {
            setLive(true);
            void pullIfNewer(payload.revision);
          }
        })
        .catch(() => setLive(false));
    }, 2000);

    return () => {
      closed = true;
      source?.close();
      window.clearInterval(poll);
    };
  }, [applyState]);

  const mutate = useCallback(
    async (work: () => Promise<AppState>, success?: string) => {
      try {
        applyState(await work());
        if (success) showToast(success);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not save.");
        await refresh();
      }
    },
    [applyState, refresh, showToast],
  );

  const copyLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied. Text it to share.");
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  const activeGame = state?.games.find((game) => game.id === activeGameId) ?? null;
  const playersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const player of state?.players ?? []) map.set(player.id, player);
    return map;
  }, [state]);

  if (!state) {
    return (
      <main className="shell">
        <p className="loading">{error ?? "Setting up game night…"}</p>
      </main>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Family Game Night</p>
          <h1>{activeGame ? activeGame.name : tabTitle(tab)}</h1>
        </div>
        <div className="top-actions">
          <span className={`live ${live ? "on" : ""}`}>{live ? "Live" : "Syncing"}</span>
          <button type="button" className="share" onClick={() => void copyLink()}>
            Copy Share Link
          </button>
        </div>
      </header>

      <main className="shell">
        {activeGame ? (
          <ScoreGame
            game={activeGame}
            players={state.players}
            playersById={playersById}
            placesNeeded={state.settings.placesNeeded}
            pointsPreview={state.settings.pointsPreview}
            onBack={() => setActiveGameId(null)}
            onSave={(order) =>
              mutate(() =>
                send(`/api/games/${activeGame.id}/results`, "PUT", { order }),
              )
            }
            onClear={() =>
              mutate(
                () => send(`/api/games/${activeGame.id}/results`, "DELETE"),
                "Game cleared",
              )
            }
          />
        ) : tab === "board" ? (
          <Leaderboard players={state.players} games={state.games} />
        ) : tab === "score" ? (
          <GameList games={state.games} onOpen={setActiveGameId} />
        ) : (
          <Setup
            state={state}
            onRenamePlayer={(id, name) =>
              mutate(() => send(`/api/players/${id}`, "PATCH", { name }))
            }
            onAddPlayer={() => mutate(() => send("/api/players", "POST", {}), "Player added")}
            onRemovePlayer={(id) =>
              mutate(() => send(`/api/players/${id}`, "DELETE"), "Player removed")
            }
            onRenameGame={(id, name) =>
              mutate(() => send(`/api/games/${id}`, "PATCH", { name }))
            }
            onAddGame={() => mutate(() => send("/api/games", "POST", {}), "Game added")}
            onRemoveGame={(id) =>
              mutate(() => send(`/api/games/${id}`, "DELETE"), "Game removed")
            }
            onMode={(scoringMode) =>
              mutate(() => send("/api/settings", "PATCH", { scoringMode }))
            }
            onCustomPoints={(customPoints) =>
              mutate(() => send("/api/settings", "PATCH", { customPoints }))
            }
            onReset={() =>
              mutate(
                () => send("/api/reset", "POST", { confirm: true }),
                "All scores reset",
              )
            }
          />
        )}
      </main>

      {!activeGame && (
        <nav className="tabs" aria-label="Main">
          <button
            type="button"
            className={tab === "board" ? "active" : ""}
            onClick={() => setTab("board")}
          >
            Leaderboard
          </button>
          <button
            type="button"
            className={tab === "score" ? "active" : ""}
            onClick={() => setTab("score")}
          >
            Score Games
          </button>
          <button
            type="button"
            className={tab === "setup" ? "active" : ""}
            onClick={() => setTab("setup")}
          >
            Setup
          </button>
        </nav>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function tabTitle(tab: Tab): string {
  if (tab === "score") return "Score Games";
  if (tab === "setup") return "Setup";
  return "Leaderboard";
}

function Leaderboard({ players, games }: { players: Player[]; games: Game[] }) {
  const finished = games.filter((game) => game.status === "done").length;
  return (
    <section className="stack">
      <p className="lede">
        {finished === 0
          ? "Play a game, then tap Score Games to enter who finished where."
          : `${finished} of ${games.length} games scored. Prize picks follow the ranking.`}
      </p>
      <ol className="board">
        {players.map((player) => (
          <li
            key={player.id}
            className={`board-row rank-${Math.min(player.rank, 4)}`}
          >
            <div className={medalClass(player.rank)} aria-hidden="true">
              {player.rank}
            </div>
            <div
              className="avatar"
              style={{ background: player.color }}
              aria-hidden="true"
            >
              {player.initials}
            </div>
            <div className="who">
              <strong>{player.name}</strong>
              <div className="badges">
                <span className="pick">{ordinal(player.pick)} Pick</span>
                {player.tied && <span className="tied">Tied</span>}
              </div>
            </div>
            <div className="score">
              <b>{player.points}</b>
              <span>
                {player.wins} {player.wins === 1 ? "win" : "wins"}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function GameList({
  games,
  onOpen,
}: {
  games: Game[];
  onOpen: (id: string) => void;
}) {
  return (
    <section className="stack">
      <p className="lede">Tap a game, then tap players in finish order.</p>
      <ul className="games">
        {games.map((game) => (
          <li key={game.id}>
            <button type="button" className="game-row" onClick={() => onOpen(game.id)}>
              <span>
                <strong>{game.name}</strong>
                <em>
                  {game.status === "done"
                    ? `Done · ${game.winnerName ?? "Winner"} wins`
                    : game.status === "in_progress"
                      ? "In progress"
                      : "Up Next"}
                </em>
              </span>
              <span className={`status ${game.status}`}>
                {game.status === "done" ? "Done" : game.status === "in_progress" ? "Now" : "Next"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScoreGame({
  game,
  players,
  playersById,
  placesNeeded,
  pointsPreview,
  onBack,
  onSave,
  onClear,
}: {
  game: Game;
  players: Player[];
  playersById: Map<string, Player>;
  placesNeeded: number;
  pointsPreview: number[];
  onBack: () => void;
  onSave: (order: string[]) => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const order = [...game.placements]
    .sort((a, b) => a.place - b.place)
    .map((placement) => placement.playerId);
  const remaining = Math.max(placesNeeded - order.length, 0);

  const tapPlayer = (playerId: string) => {
    const index = order.indexOf(playerId);
    if (index >= 0) {
      void onSave(order.slice(0, index));
      return;
    }
    if (order.length >= placesNeeded) return;
    void onSave([...order, playerId]);
  };

  return (
    <section className="stack score-game">
      <button type="button" className="back" onClick={onBack}>
        ← All games
      </button>
      <p className="lede">
        Tap players from 1st to {ordinal(placesNeeded)}. Tap again to undo.
        {pointsPreview.length > 0
          ? ` Points: ${pointsPreview.join(", ")}.`
          : ""}
      </p>
      <p className="progress">
        {remaining === 0
          ? "Game complete"
          : `${order.length} placed · ${remaining} to go`}
      </p>
      <div className="player-grid">
        {players
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((player) => {
            const place = order.indexOf(player.id) + 1;
            const placed = place > 0;
            return (
              <button
                key={player.id}
                type="button"
                className={`player-card ${placed ? "placed" : ""}`}
                onClick={() => tapPlayer(player.id)}
              >
                <span
                  className="avatar"
                  style={{ background: player.color }}
                  aria-hidden="true"
                >
                  {player.initials}
                </span>
                <strong>{player.name}</strong>
                <em>
                  {placed
                    ? `${ordinal(place)} · ${pointsPreview[place - 1] ?? 0} pts`
                    : "Tap to place"}
                </em>
              </button>
            );
          })}
      </div>
      {order.length > 0 && (
        <ol className="finish-order">
          {order.map((playerId, index) => {
            const player = playersById.get(playerId);
            if (!player) return null;
            return (
              <li key={playerId}>
                <span>{ordinal(index + 1)}</span>
                <b>{player.name}</b>
              </li>
            );
          })}
        </ol>
      )}
      <button
        type="button"
        className="ghost danger"
        onClick={() => {
          if (order.length === 0) return;
          if (window.confirm("Clear this game's scores?")) void onClear();
        }}
      >
        Clear Game
      </button>
    </section>
  );
}

function Setup({
  state,
  onRenamePlayer,
  onAddPlayer,
  onRemovePlayer,
  onRenameGame,
  onAddGame,
  onRemoveGame,
  onMode,
  onCustomPoints,
  onReset,
}: {
  state: AppState;
  onRenamePlayer: (id: string, name: string) => Promise<void>;
  onAddPlayer: () => Promise<void>;
  onRemovePlayer: (id: string) => Promise<void>;
  onRenameGame: (id: string, name: string) => Promise<void>;
  onAddGame: () => Promise<void>;
  onRemoveGame: (id: string) => Promise<void>;
  onMode: (mode: ScoringMode) => Promise<void>;
  onCustomPoints: (points: number[]) => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const setupPlayers = [...state.players].sort((a, b) => a.sortOrder - b.sortOrder);
  const [customDraft, setCustomDraft] = useState(
    state.settings.customPoints.join(", "),
  );

  useEffect(() => {
    setCustomDraft(state.settings.customPoints.join(", "));
  }, [state.settings.customPoints]);

  return (
    <section className="stack setup">
      <p className="lede">
        Rename everyone here. Share the link so both phones stay in sync.
      </p>

      <div className="card">
        <h2>Players</h2>
        <ul className="edit-list">
          {setupPlayers.map((player) => (
            <li key={player.id}>
              <span
                className="avatar small"
                style={{ background: player.color }}
                aria-hidden="true"
              >
                {player.initials}
              </span>
              <NameField
                value={player.name}
                label={`Name for ${player.name}`}
                onSave={(name) => onRenamePlayer(player.id, name)}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove ${player.name}`}
                onClick={() => {
                  if (window.confirm(`Remove ${player.name}?`)) {
                    void onRemovePlayer(player.id);
                  }
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="ghost" onClick={() => void onAddPlayer()}>
          Add player
        </button>
      </div>

      <div className="card">
        <h2>Games</h2>
        <ul className="edit-list">
          {state.games.map((game) => (
            <li key={game.id}>
              <NameField
                value={game.name}
                label={`Name for ${game.name}`}
                onSave={(name) => onRenameGame(game.id, name)}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove ${game.name}`}
                onClick={() => {
                  if (window.confirm(`Remove ${game.name}?`)) {
                    void onRemoveGame(game.id);
                  }
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="ghost" onClick={() => void onAddGame()}>
          Add game
        </button>
      </div>

      <div className="card">
        <h2>Scoring</h2>
        <div className="modes">
          {MODE_OPTIONS.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={`mode ${state.settings.scoringMode === mode.id ? "active" : ""}`}
              onClick={() => void onMode(mode.id)}
            >
              <strong>{mode.title}</strong>
              <span>{mode.detail}</span>
            </button>
          ))}
        </div>
        {state.settings.scoringMode === "custom" && (
          <label className="custom-points">
            Points for 1st, 2nd, 3rd…
            <input
              value={customDraft}
              onChange={(event) => setCustomDraft(event.target.value)}
              onBlur={() => {
                const points = customDraft
                  .split(/[,\s]+/)
                  .filter(Boolean)
                  .map((value) => Number(value));
                void onCustomPoints(points);
              }}
            />
          </label>
        )}
      </div>

      <button
        type="button"
        className="ghost danger"
        onClick={() => {
          if (window.confirm("Reset all scores? Player and game names stay.")) {
            void onReset();
          }
        }}
      >
        Reset All Scores
      </button>
    </section>
  );
}

function NameField({
  value,
  label,
  onSave,
}: {
  value: string;
  label: string;
  onSave: (name: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  return (
    <input
      className="name-input"
      value={draft}
      aria-label={label}
      maxLength={32}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        focused.current = false;
        const next = draft.trim();
        if (next && next !== value) void onSave(next);
        else setDraft(value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          (event.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}
