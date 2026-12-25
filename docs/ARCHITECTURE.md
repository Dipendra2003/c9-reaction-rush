# Architecture

## Application structure

`index.html` loads `src/main.tsx`, which mounts the React application inside a shared error boundary. `src/app/App.tsx` selects pages from hash routes in `src/app/navigation.ts`; the four playable pages are imported eagerly, while historical result pages are lazy-loaded. Shared layout and reusable controls live in `src/app/` and `src/components/`.

| Area | Responsibility |
| --- | --- |
| `src/features/modes/` | Arcade selection and the Reaction Test, Precision Tap and Memory Flash modules |
| `src/features/event/` | Combined event lifecycle, guest/nickname handling, scoring and event views |
| `src/game/` | Mode identifiers, score validation/ranking and the shared attempt session |
| `src/features/leaderboard/` | Separate local persistence, validated result snapshots and views for individual and event records |
| `src/features/settings/`, `src/services/` | Sound/reduced-motion preferences, guarded browser storage and audio feedback |
| `src/offline/`, `build/offline.ts` | Service-worker registration/runtime and build-time precache generation |

## Game and session lifecycle

Each individual mode has its own challenge controller, timing/input rules, scoring module and UI. The controller owns game-specific play; `GameSession` in `src/game/session.ts` only represents one attempt, validates final points, supplies an attempt ID and completion timestamp, and allows one finish or cancellation. It does not implement gameplay timers.

`EventChallenge` in `src/features/event/challenge.ts` coordinates the existing production controllers in a fixed order: Reaction Test → Precision Tap → Memory Flash. It retains completed entries and event statistics in memory, forwards game progress to the next briefing, and creates one combined report after Memory Flash ends. It does not substitute scores or write the component games as standalone leaderboard attempts. Reset/interruption drops unfinished event state.

## Scoring and leaderboard persistence

The three individual scoring modules remain independent: Reaction Test uses its reaction-time curve and false-start penalty; Precision Tap derives points from ordered hit/miss outcomes, streak bonuses and accuracy; Memory Flash awards points for fully recalled levels. Their functions also provide each mode's grades and maximum score.

`src/features/event/scoring.ts` validates one unique completed entry per mode and normalizes each mode to an equal 3,000-point weight. The current caps are each 3,000, so combined scores range from 0 to 9,000 and currently preserve points one-for-one. Event grade thresholds are evaluated on that total; formulas, thresholds and worked examples are documented in [Gameplay](GAMEPLAY.md).

The shared leaderboard factory in `src/features/leaderboard/leaderboard.ts` validates records, rejects reused attempt IDs, sorts higher scores first and earlier completions first on ties, then writes through `src/services/storage.ts`. Individual records use `c9-reaction-rush:leaderboard:v1`; Event Challenge records (including their component attempt IDs) use `c9-reaction-rush:event-leaderboard:v1`. Settings use a separate versioned key. These rankings and preferences are browser-local, not global.

New individual records can include the player's normalized nickname and a mode-specific result snapshot: Reaction Test rounds, Precision Tap target outcomes, or Memory Flash cleared levels, ending and elapsed time. Event records include the same three child snapshots plus the event elapsed time. `resultDetails.ts` validates snapshot shape and bounds and recomputes each individual score from the saved outcomes; Event validation also checks the combined score. These optional fields are additive: the existing keys and legacy score rows remain readable, and records without snapshots keep their scores and rank.

Leaderboard point links navigate to `#/results/{mode}/{attemptId}`. The route parser supports direct navigation and reload; `HistoricalResultsPage` reads the matching record from the appropriate existing store and reuses the individual or Event result components in read-only mode. Missing or legacy detail data displays “Details unavailable for this run”; historical views do not recreate gameplay, submit scores, or write to storage.

`PlayerNameField` is shared by standalone game setup and Event Challenge setup. Blank names are assigned sequential `Guest N` labels using the versioned `c9-reaction-rush:guest-sequence:v1` counter and the highest numbered Guest already present in either leaderboard. The counter persists across reloads when browser storage is available; blocked storage uses an in-memory fallback, and simultaneous tabs do not have an atomic allocation lock. Existing saved names are not changed.

Storage reads catch unavailable storage and invalid JSON/schema; writes report failure rather than throwing. Invalid existing history is not overwritten. A failed save leaves the completed results available in the UI.

## PWA and offline behavior

`public/manifest.webmanifest` requests a standalone app presentation; actual installation is mediated by browser UI and browser/device support. Deployed Service Worker installation requires HTTPS (`localhost` is a secure-context exception). The Vite plugin in `build/offline.ts` emits `dist/sw.js` after the application chunks are ready. It precaches the manifest, supported public assets and built output (excluding the worker, license notice and source maps); a SHA-256 digest of worker code, paths and asset content supplies the versioned cache key.

In production, `App` calls `registerOffline()` once at startup. The browser manages update checks; the app observes `updatefound`, installing-worker state, and an existing `registration.waiting` worker, but does not poll. A successfully installed replacement downloads its versioned precache and remains waiting while the old worker controls open clients. The update notice's **Later** action dismisses it for the current app session without activating the worker. **Update Now** sends `C9_REACTION_RUSH_ACTIVATE_UPDATE`; only that explicit message calls `skipWaiting()`. The page waits for `controllerchange` to confirm the new worker controls it before requesting a reload. Activation failure is reported; a timeout does not cancel browser activation, and the page reloads only if it observes the controller change. Update discovery and download timing remain browser-dependent.

The package major version is embedded at build time as the user-facing release label (`V1` for package version `1.x`). `VERCEL_DEPLOYMENT_ID`, or the Vercel commit SHA when unavailable, is embedded as the deployment/build identifier; local builds receive a local timestamp-derived identifier. The active/waiting workers answer a message-port query with the hash generated from their actual precache manifest, which `register.ts` exposes with registration and offline-readiness state to Settings. A missing reply is shown as unavailable rather than replaced with a guessed value.

Each standalone game acquires a shared origin-wide Web Lock before a new attempt/retry and holds it through active play. Event Challenge acquires its lock before player setup and keeps it through the complete sequence. Reaching results, exiting, interrupting, closing the page or unmounting releases the lease. Update Now requires an exclusive lock; if any tab holds a gameplay lease, no activation request is sent. If the browser lacks Web Locks, gameplay remains available but explicit update activation fails closed.

Before processing the explicit activation message, the waiting worker queries every same-scope window client through `MessageChannel`. The current app responds with a request ID and its synchronous activity state; any active, stale, malformed, incompatible, unresponsive or communication-failing client blocks `skipWaiting()`. This supplements Web Locks and fails closed for older tabs that do not implement the probe. It does not coordinate browser-native activation after all old controlled clients close; closing a game tab ends its unfinished run, and that native lifecycle remains unchanged. A successful controller change still defers this tab's reload until its local gameplay state is safe. Completed results are safe to leave.

On worker activation, the worker deletes only older cache names using its own `reaction-rush:<scope>:` prefix, then claims clients. Its cache-first handling applies to precached GET requests; other requests fall through to the network. Thus offline access depends on a successful precache, and offline clients cannot discover deployments until connectivity returns. Game scores, historical snapshots, the Guest counter and settings are kept in `localStorage`, outside the Cache API; worker cache cleanup does not intentionally delete those keys. Clearing browser site data, storage eviction or changing origin can still remove or separate local data. Development mode skips Service Worker registration; `npm run build` plus `npm run preview` exercises the production worker on localhost.

## Testing

- `tests/unit/` covers scoring, rules, sessions, storage and offline-related units.
- `tests/integration/` exercises React pages, navigation, historical result routes, legacy records, player naming and game/event flows with Vitest, jsdom and Testing Library. Vitest includes only unit and integration test files and uses V8 coverage for `src/`.
- `tests/e2e/` uses Playwright against the production preview. Its desktop, tablet and mobile projects use Chromium; the suite includes gameplay, navigation, persistence and prepared-cache offline paths. Dedicated desktop multi-page tests exercise real Web Locks across each game route, using a deterministic Service Worker test double. They do not model browser-native two-version deployment/update timing. Failed runs retain traces for diagnosis.

Run the commands documented in the root README. `npm run check` runs lint, Vitest coverage, the production build/type checks and the Playwright suite.