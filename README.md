# C9 Reaction Rush

A local-first, offline-ready mini-game arcade prepared for the Cloud9 × JetBrains Sky's the Limit Hackathon 2026.

**Hackathon category:** Category 3 — Event Mini Game.

## Problem and solution

Event booths need short, approachable activities that are easy to start, understand and hand off between players. C9 Reaction Rush brings three skill-based mini-games together in a browser arcade, with a combined challenge, clear instructions and device-local scoreboards. Core play needs no account, backend or network connection after the PWA has been prepared for offline use.

## Screenshots

| Arcade homepage | Reaction Test | Precision Tap |
| --- | --- | --- |
| ![Arcade homepage](docs/screenshots/arcade-homepage.png) | ![Reaction Test gameplay](docs/screenshots/reaction-test-gameplay.png) | ![Precision Tap gameplay](docs/screenshots/precision-tap-gameplay.png) |

| Memory Flash | Event Challenge results | Device-local leaderboard |
| --- | --- | --- |
| ![Memory Flash gameplay](docs/screenshots/memory-flash-gameplay.png) | ![Event Challenge results](docs/screenshots/event-challenge-results.png) | ![Device-local leaderboard](docs/screenshots/leaderboard.png) |

[View the mobile homepage screenshot](docs/screenshots/mobile-homepage.png).

## Game modes

| Mode | Challenge |
| --- | --- |
| **Reaction Test** | Respond to the green cue across five rounds while avoiding false starts. |
| **Precision Tap** | Hit 30 timed targets across three stages, with shrinking targets and faster windows. |
| **Memory Flash** | Watch and repeat increasingly long tile sequences on a 3 × 3 board. |
| **Event Challenge** | Play all three existing games in sequence and receive one combined result. |

## Highlights

- Independent challenges or a guided three-game event run, with a clean player handoff.
- Separate device-local leaderboards for the three games and Event Challenge; select a saved score to reopen that attempt's read-only results.
- Optional nicknames across all modes; blank names receive sequential `Guest N` labels on this device.
- Installable PWA with a build-generated service worker for prepared offline play.
- Responsive controls, keyboard interaction, reduced-motion preference and optional sound.
- No sign-in, remote score submission or backend; names and scores remain on this device.

## Technology

React, TypeScript and Vite form the application foundation. Styling uses project CSS and the Tailwind Vite integration; Framer Motion provides restrained transitions, and Lucide React supplies interface icons. Vitest, Testing Library and Playwright cover domain logic, component integration and browser workflows.

## Development setup

Use a Node.js version accepted by `package.json` (`22.22.2+` in the 22.x line, `24.15.0+` in the 24.x line, or `26.0.0+`) and npm. On Windows with PowerShell script execution disabled, use `npm.cmd` and `npx.cmd`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The arcade, leaderboard and settings use hash routes, so they work on a static host. No credentials, environment files, accounts or backend are required.

## Gameplay reference

See [Gameplay](docs/GAMEPLAY.md) for the controls, timers, individual scoring formulas and grades, Event Challenge normalization, and worked examples. The Event Challenge uses the three existing game controllers in sequence and advertises a **3–4 minute** session.

## Testing instructions

Install the Playwright Chromium shell once before running browser tests, then use the project scripts below:

```sh
npx playwright install chromium --only-shell
npm test
npm run test:coverage
npm run test:e2e
npm run check
```

`npm run test:e2e` builds the app and runs Playwright. `npm run check` runs lint, Vitest with V8 coverage, the production build/type checks and E2E suite. `npm run build` type-checks and writes static assets to `dist/`; `npm run preview` serves an existing build. Vitest coverage is for unit and integration tests.

## Architecture overview

The React application uses hash-based navigation, separate controllers and scoring modules for each game, and an Event Challenge coordinator that composes those existing games. Leaderboards and settings use separate browser-local storage. See [Architecture](docs/ARCHITECTURE.md) for lifecycle, persistence, offline and test details, and [Gameplay](docs/GAMEPLAY.md) for rules and scoring.

## PWA installation, offline use and updates

The Web App Manifest (`public/manifest.webmanifest`) names the app and requests a standalone display mode. Installation is offered through browser-supported install controls and is browser/device dependent. Deployed installation and Service Worker functionality require HTTPS; `localhost` is a secure-context exception for local production-preview testing.

The custom Service Worker is generated during `npm run build`; development mode does not register it. The production worker precaches a versioned set of built assets, local fonts, artwork, manifest and icons. After a successful online visit and cache preparation, game modes, Event Challenge, navigation, settings and device-local scoreboards work offline. A failed initial cache install, an unavailable or evicted cached asset, or a request outside the precache can prevent full offline use. Offline clients cannot discover a newly deployed version until they reconnect.

Settings shows the runtime application version (derived from the major version in `package.json`), deployment/build identifier, active worker's generated cache hash, any waiting worker's hash, Service Worker state and offline readiness. The app version identifies the release line; the cache hash identifies the specific built worker currently controlling the page. A deployment identifier comes from Vercel when available, otherwise the commit SHA, with a unique local build ID for local builds.

Updates are detected by the browser's normal Service Worker checks; detection and download timing are not immediate or guaranteed. When a replacement worker installs successfully, it downloads its own precache and waits while the old worker controls open clients. The app shows a compact update notice:

- **Update Now** sends an explicit activation message to the waiting worker. The page waits for that worker to control it, then reloads; it does not force activation or reload merely because an update was detected.
- **Later** dismisses the notice for the current app session only; it does not defer or prevent browser-native activation. The browser may activate the waiting worker after all tabs or windows controlled by the older worker close. If the worker is still waiting when the app is opened again, the notice can appear again.
- Active standalone and Event Challenge sessions hold a shared Web Lock for the app origin. Update Now requires an exclusive lock, so it cannot start while any current-version app tab holds an active gameplay lease. The waiting worker also asks every same-scope window client to report its activity over a private message channel before activation; an active, stale, unresponsive or incompatible tab fails closed and leaves the worker waiting. Browsers without Web Locks can still play, but explicit Update Now is blocked because safety cannot be coordinated.
- Update activation is unavailable during Reaction Test, Precision Tap or Memory Flash gameplay and throughout Event Challenge setup, briefings, gameplay and finishing. It becomes actionable when all current clients report safe or are closed. Closing the last old-controlled client can still trigger normal browser activation; closing a tab ends its unfinished run. No cross-tab gameplay state is persisted.

Activation removes older caches belonging to this app's Service Worker scope. Game scores, historical result snapshots, the Guest counter and settings are stored separately in `localStorage`; cache cleanup does not intentionally delete them. Browser site-data clearing, storage eviction or changing browser/origin can still remove or separate local data.

### Build and verify PWA updates

Run `npm run build` and `npm run preview` to test the production build locally; visit the localhost URL and wait for **Ready for offline use** in Settings. For a deployment update check, first prepare/install the current production version online, deploy a new build, then reopen the installed app while online and allow the browser time to check and download the new worker. Use **Update Now** only at a safe gameplay boundary, or choose **Later**; verify the new app version after its controlled reload.

The header badge shows the package-derived application version (`V1` for the current `1.x` release line). It does not by itself prove which deployment or Service Worker is active; use the build identifier and active cache hash in Settings for that. A real-browser deployment update should still be verified before claiming a particular deployed update lifecycle succeeded.

Useful checks: `npm test -- tests/unit/offline.test.ts tests/unit/offline-safety.test.ts tests/unit/gameplay-coordination.test.ts tests/integration/offline-update.test.tsx`, `npm run build`, and `npm run test:e2e`. Playwright includes real multi-page Chromium checks for gameplay coordination in all four modes. Those tests use a deterministic Service Worker test double; they do not simulate a real deployment update between two installed production versions. Keep `sw.js` and `index.html` revalidatable on the host.

The bolt mark, helmet and mode artwork are original SVGs. The build ships dependency notices in `dist/licenses.md`, with Inter, Anton and Tailwind notices under `dist/licenses/`.

## Accessibility and responsive design

The interface supports keyboard-operable game controls, visible focus, semantic labels and status announcements, a reduced-motion preference, and touch-friendly layouts for mobile through desktop. Sound can be disabled in settings. The automated browser suite exercises desktop, tablet and mobile Chromium profiles; this is not a claim of testing every browser engine or physical device.

## Known limitations

- Scores, event nicknames and preferences are stored per browser and origin. They do not sync across devices; clearing site data removes them.
- Historical result details are saved for attempts completed with this feature. Older leaderboard entries remain ranked, but show “Details unavailable for this run” because their original round/outcome data was not stored. Guest numbering persists when local storage is available; if storage is blocked it falls back to in-memory sequencing, and simultaneous tabs do not coordinate allocations.
- The Event Challenge is advertised as **3–4 minutes**. Actual active play can reach 229.5 seconds before player-paced transitions; individual game rules are not shortened for the combined run.
- Offline play requires a successful initial production visit to install and cache the service worker's asset set. Service workers require HTTPS on deployed hosts (localhost is suitable for development).
- The configured E2E projects use Chromium for desktop, tablet and mobile profiles. Other browser engines and physical devices are not covered by that suite.

## License

This project is licensed under the MIT License. See the root [LICENSE](LICENSE) file for the complete license text.
