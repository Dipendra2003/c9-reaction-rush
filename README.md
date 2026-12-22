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
- Local individual and Event Challenge leaderboards, kept separate by mode.
- Installable PWA with a build-generated service worker for prepared offline play.
- Responsive controls, keyboard interaction, reduced-motion preference and optional sound.
- No sign-in, remote score submission or backend; nicknames and scores remain on this device.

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

## Offline use and distribution

1. Run `npm run build` followed by `npm run preview`, or serve `dist/` over HTTPS.
2. Visit once online and wait for **Ready for offline use** in Settings. The header reflects browser connectivity separately.
3. Disconnect and reload. Finish any individual game or the full Event Challenge, then open the local leaderboard and select its mode tab to see the saved score. Navigation and preferences also remain available.

Development mode skips registration. The production worker preloads the generated shell, local fonts, artwork, manifest and icons. A changed build gets its own cache. Close older tabs to activate a pending update. Keep `sw.js` and `index.html` revalidatable on the host.

The bolt mark, helmet and mode artwork are original SVGs. The build ships dependency notices in `dist/licenses.md`, with Inter, Anton and Tailwind notices under `dist/licenses/`.

## Accessibility and responsive design

The interface supports keyboard-operable game controls, visible focus, semantic labels and status announcements, a reduced-motion preference, and touch-friendly layouts for mobile through desktop. Sound can be disabled in settings. The automated browser suite exercises desktop, tablet and mobile Chromium profiles; this is not a claim of testing every browser engine or physical device.

## Known limitations

- Scores, event nicknames and preferences are stored per browser and origin. They do not sync across devices; clearing site data removes them.
- The Event Challenge is advertised as **3–4 minutes**. Actual active play can reach 229.5 seconds before player-paced transitions; individual game rules are not shortened for the combined run.
- Offline play requires a successful initial production visit to install and cache the service worker's asset set. Service workers require HTTPS on deployed hosts (localhost is suitable for development).
- The configured E2E projects use Chromium for desktop, tablet and mobile profiles. Other browser engines and physical devices are not covered by that suite.

## License

This project is licensed under the MIT License. See the root [LICENSE](LICENSE) file for the complete license text.
