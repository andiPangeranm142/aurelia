# ✦ Aurelia — The Gilded Astrolabe

**A daily ritual for a community that loves the night sky — built for [Reddit's Game of the Day Hackathon 2026](https://redditgameofday2026.devpost.com/).**

Every day at midnight UTC, the same alignment is dealt to every player — one shared sky, one shared ceremony. Drag the three brass rings of the astrolabe until each glyph meets the golden marker, watch the rings lock gold one by one, and keep your streak alive.

- **App:** https://developers.reddit.com/apps/gilded-astrolabe (v0.0.8)
- **Repo:** https://github.com/andiPangeranm142/aurelia

## How to play

1. Open the daily post — a fresh game is published automatically every day at midnight UTC.
2. Drag a ring to rotate it; it snaps to the nearest 45° segment, with a flick of inertia on a fast spin. Prefer taps? Use the chevrons under the instrument to nudge one step at a time (arrow keys work too, when a ring is focused).
3. A ring that lands on its target glyph locks gold with a shimmer and can no longer move.
4. Lock all three rings to finish. Each ring is worth **100 points**, plus a **speed bonus of up to +50** (the bonus drains 5 points per second from your first touch), plus a **+100 perfect bonus** when you finish within the minimum moves + 3 — a max of **450 points per day**.
5. Share your result: copy the share text, or post it as a comment on the daily thread.

## Features

- **A new sky every day** — the target triple is picked by a date seed from a 50-day no-repeat rotation, so every player gets the same three glyphs each day. Starting offsets are date-seeded too, and difficulty cycles easy / medium / hard.
- **A tactile instrument, not a quiz** — drag-to-rotate with snap + inertia, tap-to-nudge fallback, keyboard nudging, ring lock with a gold shimmer and a soft chime.
- **Streaks & flair** — play consecutive days to build a streak. Hit 3, 7, or 30 days and the app awards you a subreddit flair: ✦ Stargazer, ✦ Celestial Navigator, ✦ Master of the Heavens.
- **How to play overlay** — first visit shows a 3-step overlay (drag or nudge, rings lock gold at the marker, fewest moves wins); a "How to play" button in the header reopens it any time. The flag lives in localStorage (`aurelia:howto-seen`).
- **Community solve stat** — under the daily leaderboard: how many stargazers aligned today and their average moves (read-only `GET /api/community`, aggregated from the leaderboard meta already in Redis).
- **Leaderboards** — daily leaderboard (score, ties broken by finish time) and an all-time longest-streak board, with Snoovatar avatars.
- **Player stats** — games played, average score, best streak, perfect days, average moves.
- **Yesterday's alignment** — missed a day? See yesterday's target glyphs, starting positions, difficulty, and minimum moves.
- **No login required to play** — anyone can play the full game and see their score; logging in saves your streak, stats, and leaderboard rank.
- **Eight hand-drawn glyphs** — Sun, Moon, Star, Comet, Planet, Eclipse, Meteor, Constellation, drawn as SVG line art. No emoji in the instrument.

## Ready now / Proof

| Capability | Status | Evidence |
|---|---|---|
| Full game plays end to end | Working | Local playtest (real API router + client bundle): 420/450, 4 moves = minimum, PERFECT, Rank #1, streak 1 — `playtest/summary.json`, screenshots in `playtest/shots/` |
| Unit tests | 19/19 pass | `npm run test:unit` |
| Stub test (3-day streak + scheduler + community) | 32/32 assertions pass | `npm run test:stub` — streak 1→2→3, `setUserFlair` once with ✦ Stargazer, scheduler ×2 → 1 post, `/api/community` 0/0 before a solve and 1 finisher at minMoves after |
| 50-day rotation, no repeats | PASS | `npm run verify:rotation` — 50 unique triples, split 17/17/16, day 51 repeats day 1 |
| Typecheck / lint / build | Clean | `npx tsc --noEmit`, `npm run lint`, `npm run build` (exit 0) |
| Zero external requests | Verified | Fonts self-hosted (Fontsource `.woff2` in `dist/client/`); no external `src=`/`href=`/`url()` in built HTML/CSS |
| Mobile 390px | No overflow | `documentElement.scrollWidth` = 390 (game + results); astrolabe 340px; nudge buttons 44px |
| Console errors | 8 (stub-only) | Full local playtest: 8 console errors, all Journeys telemetry POSTs returning 500 in the local stub (no Devvit runtime there); 0 page errors; every game API call 200 |
| How to Play overlay + community solve stat | Fixed in v0.0.8 | First-visit overlay shown on mobile + desktop, dismissed, reopened from the header button (playtest `howto.*` all true, `howto-mobile.png` / `howto-desktop.png`); `/api/community` 0/0 before a solve, 1 finisher averaging 4 moves after, and the line "1 stargazer aligned today, averaging 4 moves." renders under the leaderboard (`leaderboard-desktop.png`) |
| App uploaded | v0.0.8 | `devvit upload` (CLI exit 0); `devvit install r/gilded_astrolabe_dev gilded-astrolabe@0.0.8` — version-update install, no uninstall; `devvit list installs` confirms `gilded_astrolabe_dev (v0.0.8)`; https://developers.reddit.com/apps/gilded-astrolabe |
| Journeys telemetry + PERFECT pill | Fixed in v0.0.7 | `permissions.journeys: true` added to `devvit.json` (baseline `devvit logs` 12h: 8× "Denied: Journey telemetry..." 08:03–08:26 WIB; none after the 08:52 WIB install — weak evidence, no plays since; receipts need 5 Dec plays). PERFECT pill now renders from server-authoritative `GameResult.perfect` (`isPerfectSolve`, moves ≤ minMoves + 3); QA playtest: perfect solve 6/6 → pill + 425/450, non-perfect 12/6 → no pill, 300/450. |
| Independent QA review | FIX → fixed | Fresh reviewer, 33/40 heuristics, 0× P0; all findings F2–F12 fixed in `9d98f0f` — see `../polish.md` |

## Judging Highlights

- **Delightful UX** — the game is an object you handle: drag the brass rings, feel them snap, watch them lock gold. The splash screen teaches the game in one line ("Drag each ring until its glyph meets the golden marker"), and a full game takes 60–90 seconds.
- **Polish** — midnight + brass-gold design system (Cinzel + Cormorant Garamond, self-hosted), radial instrument layout, zero external requests, zero console errors, pinch-zoom allowed, slider ARIA semantics, plain-row stats. An independent QA pass scored it 33/40 and every finding it raised was fixed and re-verified.
- **Reddity** — the game itself is about the sky, not about Reddit (exactly what the contest rules reward); the Reddit-ness is the shared daily ritual: the same alignment for everyone, streak flair, daily + streak leaderboards, share-to-comments, yesterday's alignment.
- **Daily Content** — a new date-seeded alignment every day on a verified 50-day no-repeat rotation, with an easy/medium/hard cycle; the scheduler publishes the daily post at 00:00 UTC (idempotent, claim-then-create so a post can never duplicate).

## Feature status

| Feature | Status |
|---|---|
| Daily alignment puzzle (drag, snap, lock, scoring) | Working |
| 50-day rotation + difficulty cycle | Working (verified) |
| Streaks + flair (3/7/30) | Working (stub-tested 3-day path; live award pending a real subreddit) |
| Daily + streak leaderboards, stats, yesterday | Working |
| Share-to-comments | Working (stub-verified; real comment pending live check) |
| Subscribe button (daily reminders) | **Removed in v0.0.6** — the button failed live with `permission not granted for [SUBSCRIBE_TO_SUBREDDIT]` (the install's platform-side grant was stale even though `devvit.json` declares it); a reinstall to re-grant would have wiped the live Redis data, so the button was removed from the UI instead. The `/api/subscribe` route stays in the server, unused by the client. |
| Scheduler daily post | Working (idempotent; first real run 30 Nov 00:00 UTC) |
| Anonymous play | Working (code + unit-verified; live end-to-end pending) |
| Public subreddit + demo post | Not yet — `r/aurelia_daily` must be created via the browser path; `devvit install` cannot create subreddits |

## Tech

- **Devvit Web** — React 19 + Tailwind CSS 4 + Vite on the client, Hono on the server, Redis for scores/streaks/stats.
- **No external APIs, no LLM at runtime.** The daily puzzle is a deterministic pure function of the date (unit-tested); scoring is verified server-side.
- **Daily scheduler** — a Devvit cron task publishes the new game post every day at 00:00 UTC (idempotent, Redis marker, claim-then-create).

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
  stub-test.mjs         3-day streak + scheduler idempotency against stubs
```

## Commands

- `npm run dev` — playtest on Reddit (requires `devvit login` first)
- `npm run build` — build client + server
- `npm run test:unit` — unit tests for the game logic
- `npm run test:stub` — 3-day streak + scheduler stub test
- `npm run verify:rotation` — rotation verification only
- `npm run test:types` — TypeScript check
- `npm run lint` — ESLint
- `npm run deploy` — type-check, lint, and upload a new version

## Limits (honest)

- The speed bonus and move count are reported by the client and checked only against the day's minimum (moves below the minimum are rejected); a determined player could report slower, honest numbers are assumed.
- The lock chime needs a user gesture and a browser with WebAudio; silence is the fallback, never an error.
- Typefaces (Cinzel + Cormorant Garamond) are self-hosted via Fontsource and bundled with the app — no network font requests at runtime.
- Light mode is intentionally not offered — the game is dark by design (a night sky).
- The screenshots in `playtest/shots/` show "GAME #0" (recorded 29 Nov UTC, before the 30 Nov epoch). They are replaced by a recapture once Game #1 is live (30 Nov 00:00 UTC); the Yesterday panel only fills from 1 Dec.
- **No subscribe button (removed in v0.0.6, 4 Dec 2026).** The button failed live with `permission not granted for [SUBSCRIBE_TO_SUBREDDIT]` — the install's platform-side permission grant was stale even though `devvit.json` declares `SUBSCRIBE_TO_SUBREDDIT`. A full uninstall + reinstall would have re-granted it but wiped the live Redis data, so the button was removed from the result screen instead (`ResultScreen.tsx` only; the `/api/subscribe` route stays in the server, unused by the client). Daily reminders still reach players through the scheduled daily post.
- Live Reddit verification (daily post, real play on the post, flair award, real share comment, anonymous play) is pending the public subreddit + a browser check; the stub test covers the same paths against the real server code.
- v0.0.3 was accepted by the Devvit CLI; the version was not independently confirmed on the developers portal (that domain blocks text fetch). The playtest-subreddit install is still v0.0.2 until reinstalled.

## License

BSD-3-Clause — see [LICENSE](./LICENSE).
