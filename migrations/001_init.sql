create table if not exists app_meta (
  id integer primary key default 1 check (id = 1),
  revision bigint not null default 1,
  scoring_mode text not null default 'full',
  custom_points jsonb not null default '[8,7,6,5,4,3,2,1]'::jsonb
);

create table if not exists players (
  id text primary key,
  name text not null,
  color text not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists games (
  id text primary key,
  name text not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists game_placements (
  game_id text not null references games(id) on delete cascade,
  player_id text not null references players(id) on delete cascade,
  place integer not null check (place >= 1),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id),
  unique (game_id, place)
);

insert into app_meta (id, revision, scoring_mode, custom_points)
values (1, 1, 'full', '[8,7,6,5,4,3,2,1]'::jsonb)
on conflict (id) do nothing;

insert into players (id, name, color, sort_order) values
  ('player-1', 'Player 1', '#D4654A', 1),
  ('player-2', 'Player 2', '#2A7F74', 2),
  ('player-3', 'Player 3', '#3B6EA5', 3),
  ('player-4', 'Player 4', '#C4922A', 4),
  ('player-5', 'Player 5', '#7B4F9A', 5),
  ('player-6', 'Player 6', '#C45478', 6),
  ('player-7', 'Player 7', '#4E7A38', 7),
  ('player-8', 'Player 8', '#C56A2D', 8)
on conflict (id) do nothing;

insert into games (id, name, sort_order) values
  ('game-1', 'Game 1', 1),
  ('game-2', 'Game 2', 2),
  ('game-3', 'Game 3', 3),
  ('game-4', 'Game 4', 4),
  ('game-5', 'Game 5', 5),
  ('game-6', 'Game 6', 6),
  ('game-7', 'Game 7', 7),
  ('game-8', 'Game 8', 8),
  ('game-9', 'Game 9', 9),
  ('game-10', 'Game 10', 10)
on conflict (id) do nothing;
