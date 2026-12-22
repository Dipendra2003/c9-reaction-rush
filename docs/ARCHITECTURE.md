# Architecture

## Application structure

`index.html` loads `src/main.tsx`, which mounts the React application inside a shared error boundary. `src/app/App.tsx` selects pages from hash routes in `src/app/navigation.ts`; game pages and the Event Challenge are lazy-loaded. Shared layout and reusable controls live in `src/app/` and `src/components/`.

| Area | Responsibility |
| --- | --- |
| `src/features/modes/` | Arcade selection and the Reaction Test, Precision Tap and Memory Flash modules |
| `src/features/event/` | Combined event lifecycle, guest/nickname handling, scoring and event views |
| `src/game/` | Mode identifiers, score validation/ranking and the shared attempt session |
| `src/features/leaderboard/` | Separate local persistence and views for individual and event records |
| `src/features/settings/`, `src/services/` | Sound/reduced-motion preferences, guarded browser storage and audio feedback |
| `src/offline/`, `build/offline.ts` | Service-worker registration/runtime and build-time precache generation |

## Game and session lifecycle

Each individual mode has its own challenge controller, timing/input rules, scoring module and UI. The controller owns game-specific play; `GameSession` in `src/game/session.ts` only represents one attempt, validates final points, supplies an attempt ID and completion timestamp, and allows one finish or cancellation. It does not implement gameplay timers.

`EventChallenge` in `src/features/event/challenge.ts` coordinates the existing production controllers in a fixed order: Reaction Test → Precision Tap → Memory Flash. It retains completed entries and event statistics in memory, forwards game progress to the next briefing, and creates one combined report after Memory Flash ends. It does not substitute scores or write the component games as standalone leaderboard attempts. Reset/interruption drops unfinished event state.

## Scoring and leaderboard persistence

The three individual scoring modules remain independent: Reaction Test uses its reaction-time curve and false-start penalty; Precision Tap derives points from ordered hit/miss outcomes, streak bonuses and accuracy; Memory Flash awards points for fully recalled levels. Their functions also provide each mode's grades and maximum score.

`src/features/event/scoring.ts` validates one unique completed entry per mode and normalizes each mode to an equal 3,000-point weight. The current caps are each 3,000, so combined scores range from 0 to 9,000 and currently preserve points one-for-one. Event grade thresholds are evaluated on that total; formulas, thresholds and worked examples are documented in [Gameplay](GAMEPLAY.md).

The shared leaderboard factory in `src/features/leaderboard/leaderboard.ts` validates records, rejects reused attempt IDs, sorts higher scores first and earlier completions first on ties, then writes through `src/services/storage.ts`. Individual records use `c9-reaction-rush:leaderboard:v1`; Event Challenge records (including their component attempt IDs) use `c9-reaction-rush:event-leaderboard:v1`. Settings use a separate versioned key. These rankings and preferences are browser-local, not global.

Storage reads catch unavailable storage and invalid JSON/schema; writes report failure rather than throwing. Invalid existing history is not overwritten. A failed save leaves the completed results available in the UI.

## PWA and offline behavior

The Vite plugin in `build/offline.ts` generates `dist/sw.js` after the application bundle is ready. It embeds a content-derived cache version and paths for built assets and supported public assets. In production, `src/offline/register.ts` registers that module service worker; registration failure does not block the online app. The worker precaches its versioned asset set on install, serves included GET requests from that cache, and removes older caches for the same application scope on activation. Offline play is available after a successful online install/cache preparation; development mode does not register the worker.

## Testing

- `tests/unit/` covers scoring, rules, sessions, storage and offline-related units.
- `tests/integration/` exercises React pages, navigation and game/event flows with Vitest, jsdom and Testing Library. Vitest includes only unit and integration test files and uses V8 coverage for `src/`.
- `tests/e2e/` uses Playwright against the production preview. Its desktop, tablet and mobile projects use Chromium; the suite includes gameplay, navigation, persistence and prepared-cache offline paths. Failed runs retain traces for diagnosis.

Run the commands documented in the root README. `npm run check` runs lint, Vitest coverage, the production build/type checks and the Playwright suite.