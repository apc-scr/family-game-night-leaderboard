# Family Game Night

A shared leaderboard for family game night. Open the same link on two phones to enter scores together. The board stays locked until someone enters the family password.

## Local development

```bash
npm install
env -u DATABASE_URL npm run dev
```

The app starts with 8 players and 10 games. Scores are stored in a local PGlite database under `.pglite/`. Locally, when `FAMILY_GAME_NIGHT_PASSWORD` is unset, the preview accepts a development fallback so the board can be unlocked.
