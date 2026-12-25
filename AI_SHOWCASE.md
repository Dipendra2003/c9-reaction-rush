# AI-Powered Workflow Story

## C9 Reaction Rush · WebStorm, JetBrains AI Ultimate, OpenAI Codex + Junie Lite

C9 Reaction Rush is a browser-based mini-game arcade prepared for the Cloud9 × JetBrains Sky's the Limit Hackathon 2026, Category 3 — Event Mini Game. Its original goal was to make an event-booth activity quick to understand, easy to hand off between visitors, and playable without accounts or a backend. The project brings together Reaction Test, Precision Tap, and Memory Flash, with a guided Event Challenge and device-local scoreboards.

This is a retrospective of the workflow recorded in the project history. It distinguishes the developer's decisions from AI assistance and does not attribute every implementation detail to an AI tool.

## Tools and responsibilities

WebStorm was the primary IDE throughout development. JetBrains AI Ultimate access was obtained through the hackathon and was part of the development workflow. OpenAI Codex was used within WebStorm through JetBrains AI during the earlier development period while the available credits lasted. After those credits were exhausted, the workflow transitioned to JetBrains Junie Lite, also within WebStorm. ChatGPT supported planning, architecture discussions, technical guidance, and preparation of development prompts. These roles are distinct: WebStorm is the IDE; Codex and Junie Lite are coding agents; JetBrains AI Ultimate provided access to JetBrains AI; ChatGPT supported the development process. The available project history documents Junie's assistance in the examples below, but does not establish specific Codex implementation tasks, so none are attributed to Codex here. The project uses Vite, Vitest, Testing Library, and Playwright; these are project tools, not claims about AI-tool capabilities.

| Role | Contribution |
| --- | --- |
| Developer | Set the product goal and phase boundaries, reviewed work, and made scope, licensing, publication, privacy, and player-data decisions. |
| WebStorm (IDE) | Served as the primary development environment throughout the project. |
| JetBrains AI Ultimate access | Obtained through the hackathon and used as part of the development workflow. |
| OpenAI Codex (AI coding agent) | Used within WebStorm through JetBrains AI during the earlier development period while available credits lasted; specific implementation tasks are not attributed without supporting evidence. |
| JetBrains Junie Lite (AI coding agent) | Used within WebStorm after those credits were exhausted; assisted with scoped codebase inspection, changes, and verification documented below. |
| ChatGPT (supporting tool) | Used for planning, architecture discussions, technical guidance, and preparing development prompts. |

## Examples from the development workflow

### Three independent games

The recorded combined-mode work began with the three individual games already present. Rather than replace them, Junie inspected their controllers, scoring modules, and tests, then treated each as an existing production flow:

- **Reaction Test** uses five signal-response rounds, including false-start handling and reaction-time scoring.
- **Precision Tap** runs 30 timed targets across three stages and scores actual hit/miss outcomes, streaks, and accuracy.
- **Memory Flash** asks players to repeat sequences on a 3 × 3 board and awards points for completed levels.

These distinctions mattered: the integration was expected to run real gameplay, not synthesize results or silently change the games' rules. The individual scoring functions remained separate.

### Event Challenge integration

For the combined event phase, the scoped task was to coordinate the existing modes in order—Reaction Test → Precision Tap → Memory Flash—and show one combined result. Junie worked with the existing `EventChallenge` lifecycle, game controllers, and leaderboard architecture rather than duplicating game logic. The separate event scorer normalizes each completed game's score to an equal 3,000-point weight, for a 9,000-point maximum; with the current 3,000-point cap for each game, the completed points carry through one-for-one. Missing, invalid, or duplicate results are rejected. The individual game scoring rules and leaderboard records remain separate and intact.

The product choice to advertise a **3–4 minute** challenge was checked against the implemented timers. The maximum timed play is 229.5 seconds before player-paced transitions, so the estimate is not a hard cap. That limitation was documented instead of shortening the existing games to meet an arbitrary target.

The later leaderboard-history and player-identity work extended the existing score records rather than replacing their storage keys or ranking behavior. New attempts retain validated, mode-specific result snapshots associated with their existing attempt IDs; selecting a leaderboard score opens the reused result presentation in read-only mode. Legacy rows remain ranked but cannot show details that were never saved. A shared optional nickname field is used by standalone and event setup, with sequential device-local Guest labels for blank input. The implementation and tests preserve that distinction between future detail availability and unrecoverable legacy data.

### UI/UX and reliability

The UI polish phase was constrained to verified presentation issues. One concrete improvement raised shared navigation and arcade controls to at least 44px and added a Playwright regression check for horizontal overflow and touch-target size at 320px. Gameplay, scoring, settings, and saved records were explicitly out of scope.

In the production-readiness audit, the available tests and lifecycle paths were reviewed for retries, cancellation, duplicate submissions, storage failures, offline use, and player handoff. A bounded endurance probe ran 96 start/unmount cycles across the games and Event Challenge. After warmup, DOM node and listener counts were reported stable at 958 and 192; post-GC heap readings moved from 3.91 MB to 5.44 MB. This is an observation from a finite probe, not proof that memory use can never grow. The audit did not exercise service-worker upgrade transitions, every browser engine, physical devices, or assistive technology.

### Documentation and release preparation

Later scoped tasks organized the README, added gameplay and architecture references, and prepared the public repository. The developer explicitly approved the MIT license before it was added. For the screenshot gallery, the developer supplied genuine production captures; Junie checked the files and README paths. The captures show actual production UI and genuine game and leaderboard results; no mock entries were added. Publication steps were separately authorized by the developer, rather than being an automatic consequence of code generation.

## Verification and production evidence

Recorded final project checks passed:

| Check | Recorded outcome |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 170/170 tests passed across 18 files |
| `npm run test:coverage` | 90.24% statements, 92.14% branches, 88.69% functions, 92.69% lines |
| `npm run build` | Passed |
| `npm run test:e2e` | 54/54 Playwright tests passed |
| `npm run check` | Passed; includes lint, coverage, production build/type checks through E2E, and E2E tests |

These are results recorded during earlier project verification, not tests rerun to create this document. The production audit measured the initial JavaScript bundle at 397.22 kB raw / 130.24 kB gzip and CSS at 22.83 kB / 6.48 kB gzip. It did not include a Lighthouse run or frame-time trace. `npm audit` reported zero vulnerabilities at the time of that audit.

Some earlier parallel test runs had timing-related timeouts. The affected tests passed on targeted reruns, and subsequent complete verification gates passed.

The deployment-readiness review confirmed the Vite build output and Vercel settings without adding deployment configuration. Later, genuine screenshots were captured from the deployed site. The automated browser suite used Chromium desktop, tablet, and mobile profiles; that should not be read as cross-browser or physical-device certification. A prepared service-worker cache was covered by offline E2E tests.

## What we learned

- **Give AI a bounded job.** Phase-specific requests and explicit exclusions made it less likely that a UI task would drift into gameplay or persistence changes.
- **Inspect before editing.** Existing controllers, scoring code, tests, and docs were the source of truth; preserving working implementations was often better than rewriting them.
- **Keep a human in the loop.** The developer chose scope, reviewed outcomes, approved licensing and publication, and made privacy decisions. Junie could assist with the work, but those approvals were not delegated.
- **Treat tests as evidence, not a guarantee.** Unit, integration, and E2E results gave useful coverage, while browser, kiosk, and long-duration limitations still needed to be stated honestly.
- **Verify the final artifact.** Documentation, screenshots, build output, and deployment settings each needed their own checks; a successful code test alone does not establish that a public submission is accurate.

## Tooling note

This project used WebStorm as its primary IDE, with JetBrains AI Ultimate access obtained through the hackathon. OpenAI Codex was used within WebStorm through JetBrains AI during the earlier development period while the available credits lasted. After those credits were exhausted, the workflow transitioned to JetBrains Junie Lite, also within WebStorm. ChatGPT supported planning, architecture discussions, technical guidance, and development prompt preparation. JetBrains AI Ultimate was part of the actual development workflow; JetBrains Air was not used.

For implementation details, see [Architecture](docs/ARCHITECTURE.md), [Gameplay](docs/GAMEPLAY.md), and the [README](README.md).