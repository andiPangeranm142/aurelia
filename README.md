# ✦ Aurelia — The Gilded Astrolabe

**A daily ritual for a community that loves the night sky — built for [Reddit's Game of the Day Hackathon 2026](https://redditgameofday2026.devpost.com/).**

Every day at midnight UTC, the same alignment is dealt to every player — one shared sky, one shared ceremony. Drag the three brass rings of the astrolabe until each glyph meets the golden marker, watch the rings lock gold one by one, and keep your streak alive.

## How to play

1. Open the daily post — a fresh game is published automatically every day at midnight UTC.
2. Drag a ring to rotate it; it snaps to the nearest 45° segment, with a flick of inertia on a fast spin. Prefer taps? Use the chevrons under the instrument to nudge one step at a time (arrow keys work too, when a ring is focused).
3. A ring that lands on its target glyph locks gold with a shimmer and can no longer move.
4. Lock all three rings to finish. Each ring is worth **100 points**, plus a **speed bonus of up to +50** (the bonus drains 5 points per second from your first touch), plus a **+100 perfect bonus** when you finish within the minimum moves + 3 — a max of **450 points per day**.
5. Share your result: copy the share text, or post it as a comment on the daily thread.

## Features

- **A new sky every day** — the target triple is picked by a date seed from a 50-day no-repeat rotation, so every player gets the same three glyphs each day, Wordle-style. Starting offsets are date-seeded too, and difficulty cycles easy / medium / hard (easy: every ring 1–2 steps away; medium: 1–4 steps, total 6–9; hard: total 10+).
- **A tactile instrument, not a quiz** — drag-to-rotate with snap + inertia, tap-to-nudge fallback, keyboard nudging, ring lock with a gold shimmer and a soft chime.
- **Streaks & flair** — play consecutive days to build a streak. Hit 3, 7, or 30 days and the app awards you a subreddit flair: ✦ Stargazer, ✦ Celestial Navigator, ✦ Master of the Heavens.
- **Leaderboards** — daily leaderboard (score, ties broken by finish time) and an all-time longest-streak board, with Snoovatar avatars.
- **Player stats** — games played, average score, best streak, perfect days, average moves.
- **Yesterday's alignment** — missed a day? See yesterday's target glyphs, starting positions, difficulty, and minimum moves.
- **No login required to play** — anyone can play the full game and see their score; logging in saves your streak, stats, and leaderboard rank.
- **Eight hand-drawn glyphs** — Sun, Moon, Star, Comet, Planet, Eclipse, Meteor, Constellation, drawn as SVG line art. No emoji in the instrument.

## Tech

- **Devvit Web** — React 19 + Tailwind CSS 4 + Vite on the client, Hono on the server, Redis for scores/streaks/stats.
- **No external APIs, no LLM at runtime.** The daily puzzle is a deterministic pure function of the date (unit-tested); scoring is verified server-side.
- **Daily scheduler** — a Devvit cron task publishes the new game post every day at 00:00 UTC (idempotent, Redis marker).

## Project layout

```
src/
  client/            React app (splash = feed view, game = expanded view)
    components/      Astrolabe, ResultScreen, LeaderboardPanel, YesterdayPanel, …
    lib/             typed API client, formatting, lock chime, clipboard
  server/            Hono API routes, scheduler, flair, post creation
    core/            Redis store, flair, daily post
  shared/            API types + pure game logic (seed, rotation, scoring) + tests
tools/
  verify-rotation.mjs  validates the 50-day target rotation
```

## Commands

- `npm run dev` — playtest on Reddit (requires `devvit login` first)
- `npm run build` — build client + server
- `npm run test` — unit tests for the game logic + rotation verification
- `npm run test:unit` — unit tests only
- `npm run verify:rotation` — rotation verification only
- `npm run test:types` — TypeScript check
- `npm run lint` — ESLint
- `npm run deploy` — type-check, lint, and upload a new version

## Limits (honest)

- The speed bonus and move count are reported by the client and checked only against the day's minimum (moves below the minimum are rejected); a determined player could report slower, honest numbers are assumed.
- The lock chime needs a user gesture and a browser with WebAudio; silence is the fallback, never an error.
- Typefaces (Cinzel + Cormorant Garamond) are self-hosted via Fontsource and bundled with the app — no network font requests at runtime.
- Light mode is intentionally not offered — the game is dark by design (a night sky).

## License

BSD-3-Clause — see [LICENSE](./LICENSE).
