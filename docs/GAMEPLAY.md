# Gameplay guide

This reference describes the rules implemented by the individual game controllers and the combined Event Challenge. The individual games keep their own scoring functions; Event Challenge combines their completed results without changing those rules.

Before a standalone game starts, players may enter a nickname. Event Challenge asks for the same optional name during player setup. A nonblank nickname is saved with the score; leaving the field blank assigns the next device-local label (`Guest 1`, `Guest 2`, and so on). The counter is persisted when local storage is available and checks existing leaderboard labels before allocating. If storage is blocked, only an in-memory fallback is available; simultaneous tabs do not coordinate the counter atomically. No login or personal contact information is requested.

## Reaction Test

### How to play

1. Start the challenge and let the blue countdown finish: 3, 2, 1, then GO. Each number lasts one second and GO lasts 500 ms.
2. Wait while the panel is amber. The wait is randomly selected from 1,500 to 4,000 ms. Responding early consumes the round as a false start.
3. When the panel turns green, click or tap it, or press Space or Enter. You have three seconds to respond. Choose **Next round** after each of the first four results.
4. Complete five rounds to see the score, grade and reaction-time statistics. A retry starts a new attempt.

The timer starts when the green signal appears and uses `performance.now()`. Only valid responses count toward average and best reaction time. Hiding the tab interrupts the current round; restarting it replays that round without a penalty. Leaving or reloading discards unfinished progress.

### Scoring

For a positive finite reaction time `t` in milliseconds below 3,000, the round score is:

```text
valid points = clamp(round(600 × ((3000 − t) / 2900)³), 1, 600)
total        = clamp(sum(valid points) − 100 × false starts, 0, 3000)
```

A response at or after 3,000 ms is a miss worth zero. A false start earns zero and subtracts 100 points from the run. The penalty applies to the total regardless of when it occurs. For example, 200 ms earns 540 points; 1,550 ms earns 75. Five perfect responses earn the 3,000-point maximum.

| Grade | S | A | B | C | D | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Minimum points | 2,700 | 2,400 | 2,100 | 1,800 | 1,200 | 0 |

## Precision Tap

### How to play

After a three-second countdown, hit 30 timed targets across three eight-second stages. Tap or click the target, press its displayed number from 1 to 9 while the play area has focus, or focus the target and activate it with Space or Enter. Each target accepts one shot. A wrong number, a press outside the target or an unanswered target is a miss; misses break the current streak. The next target appears on its fixed schedule.

| Stage | Elapsed time | Targets | Diameter | Time per target |
| --- | --- | ---: | ---: | ---: |
| 1 | 0–8 s | 8 | 88 CSS px | 1,000 ms |
| 2 | 8–16 s | 10 | 76 CSS px | 800 ms |
| 3 | 16–24 s | 12 | 64 CSS px | 666 or 667 ms |

Targets use a numbered 3 × 3 layout, with positions varied within the field; consecutive targets always change columns. A completed run lasts 24 seconds after the countdown (27 seconds including it). Hiding the tab or leaving the page cancels unfinished play; only a completed run saves a score.

### Scoring

Each hit earns 80 base points. Every uninterrupted group of five hits adds 100 points. The accuracy multiplier scales the subtotal; accuracy is computed from all resolved targets, so misses lower the score.

```text
accuracy = hits / resolved targets
blocks   = sum(floor(length / 5)) over uninterrupted hit streaks
subtotal = 80 × hits + 100 × blocks
score    = round(subtotal × (1 + accuracy) / 2)
```

Five hits followed by one miss produce 458 points (83% displayed accuracy). A perfect run earns `30 × 80 + 6 × 100 = 3,000` points. The scorer rejects invalid outcomes and sequences longer than 30.

| Grade | S | A | B | C | D | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Minimum points | 2,700 | 2,400 | 2,100 | 1,800 | 1,200 | 0 |

## Memory Flash

### How to play

Repeat each sequence on the numbered 3 × 3 board. The first level has three tiles; each cleared level adds one tile to the same pattern, up to 12 tiles at level 10. Tiles light for 550 ms, with a 250 ms blank gap between cues. Wait for **Your turn** before entering the sequence. Use taps/clicks, the corresponding keys 1–9, or Tab/arrow keys followed by Space or Enter. A 160 ms confirmation appears after a correct selection before the next selection is accepted. Adjacent flashes never repeat the same tile.

The 150-second limit begins when **Start challenge** is selected and includes the countdown, playback, input and between-level feedback. A wrong selection ends the run; timing out also ends it. Hiding the tab, navigating away or reloading cancels unfinished play. A completed run records one score; the pattern and individual selections are not persisted.

### Scoring

Each fully recalled level earns 40 points per tile. An incomplete level earns no points, but previously cleared levels remain scored. Correct inputs in an incomplete level are included in the result statistics, not the score. Speed does not affect points.

```text
level L length = L + 2
level points   = 40 × (L + 2)
total          = sum of level points for L = 1 through C
               = 20 × C × (C + 5)
```

`C` is the number of completed levels, from 0 to 10. Clearing levels 1 and 2, then missing on level 3, earns `120 + 160 = 280` points. A perfect run recalls 75 tiles and earns the 3,000-point maximum.

| Grade | S | A | B | C | D | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Minimum points | 3,000 | 2,080 | 1,320 | 720 | 280 | 0 |
| Minimum levels cleared | 10 | 8 | 6 | 4 | 2 | 0 |

## Event Challenge

The event sequence is Reaction Test → Precision Tap → Memory Flash. It asks for the same optional nickname (up to 16 characters); a blank field receives the next numbered Guest label. No account is required. Each existing production game controller runs with its normal rules, with a short briefing before each game. A finished event result reports all three game scores and statistics, the combined score, grade, performance label and elapsed time. Only the combined event entry is written to the separate device-local Event Challenge leaderboard.

The lobby estimates **3–4 minutes**. Timed play can take up to 52.5 seconds for Reaction Test, 27 seconds for Precision Tap including its countdown, and 150 seconds for Memory Flash, for a combined maximum of 229.5 seconds before player-paced transitions and confirmations. The estimate is not a hard cap; the individual game rules are not shortened for the event.

### Combined scoring

Each game is normalized to an equal 3,000-point weight using that game's maximum score. The current caps are all 3,000, so scores currently carry through one-for-one. One completed result per game is required; missing or duplicate modes, reused attempt IDs, invalid scores and out-of-range totals are rejected.

```text
GAME_WEIGHT = 3,000
EVENT_MAX   = GAME_WEIGHT × 3 = 9,000
normalized  = round(game.points × GAME_WEIGHT / cap[game.mode])
total       = sum(normalized for all 3 games)
```

| Grade | S | A | B | C | D | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Minimum points | 8,100 | 7,200 | 6,300 | 5,400 | 3,600 | 0 |
| Performance label | Elite | Excellent | Strong | Steady | Developing | Warming up |

| Scenario | Reaction Test | Precision Tap | Memory Flash | Calculation | Total | Grade |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Zero run | 0 | 0 | 0 | 0 + 0 + 0 | 0 | F (Warming up) |
| Mixed run | 1,520 | 292 | 120 | 1,520 + 292 + 120 | 1,932 | F (Warming up) |
| Strong run | 2,700 | 2,560 | 2,080 | 2,700 + 2,560 + 2,080 | 7,340 | A (Excellent) |
| Perfect run | 3,000 | 3,000 | 3,000 | 3,000 + 3,000 + 3,000 | 9,000 | S (Elite) |

All leaderboard records are stored in the browser on this device; there are no global rankings or backend synchronization. Event Challenge uses a separate leaderboard from the individual games.

Select a score in any leaderboard category to open that specific attempt's saved result details. New attempts retain the round or outcome data needed by the existing result screens, and the historical view is read-only. Older records remain in the rankings but show **Details unavailable for this run** when their details were never saved; the application does not reconstruct missing statistics. Historical details are available only in the same browser origin that stores the score.