# SILHOUETTE CLASH — a two-player fighting game

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dongjiayu65-coder/fighting-game-makefun/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dongjiayu65-coder/fighting-game-makefun/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

A 2D two-player fighting game in plain HTML5 Canvas, zero network requests,
zero external assets: every fighter, stage and spark is drawn procedurally.

## The hook: Perfect Clash

Block within the 5 frames (83 ms) before an opponent's attack goes Active
and the fight freezes into 0.15× slow motion for 400 ms: a shockwave, 24
rays, both fighters gain +15% energy, the attacker staggers for 0.3 s, and
for 1 second you see the attacker's next intent above their head. Read your
opponent, not just their health bar.

## Fighters

| Fighter | Style | Signature |
|---|---|---|
| BOULDER | Tank — shortest, widest, armor | Golden Avalanche (45 dmg) |
| BLADE WISP | Speed assassin — 3-hit chains | Void Requiem (teleport, 40 dmg) |
| VOLT FANG | Balanced striker — knockback | Overload Surge (48 dmg) |
| AEGIS | Defensive counter — best block, reflect | Verdict Slam (38, +20 counter) |

Best of 3 rounds, 60 seconds a round. Energy builds by hitting (+8%),
being hit (+5%) and blocking (+4%, AEGIS +8%). At 100% energy, Special
becomes the Ultimate.

## Controls

| | P1 | P2 |
|---|---|---|
| Move / jump / crouch | A D / W / S | ← → / ↑ / ↓ |
| Light / heavy | F / G | K / L |
| Block (hold) | H | ; |
| Special / Ultimate | R | O |

Menus: arrows or A/D to pick, F/K to confirm. After a match: F/K rematch,
H/; character select, R/O title screen. Leave the title screen alone for
15 seconds and a demo match (AI vs AI) starts; any key exits it.

## Modes

- **1 PLAYER** — fight the AI (EASY / NORMAL / HARD). Win and the
  difficulty steps up a tier; lose and it stays.
- **2 PLAYERS** — same keyboard, both players.
- **DEMO** — attract mode, AI vs AI, full Best of 3.

## Stages

Iron Temple (dusk temple courtyard) and Neon Circuit (pulsing neon
circuit board). Both are drawn in code; the ground line is y=680 on a
1280×800 canvas.

## Running it

Any static server works, no build step:

```
node serve.ts        # http://localhost:8901
```

## Self-tests

The game carries a debug harness driven by URL parameters (normal play is
unaffected):

- `?autotest=flow|demo|ladder|clash|input|fps|all` — runs the named
  self-test and reports PASS/FAIL to the console and `document.title`.
- `?shot=select|clash|ko|ult|demo|battle` — poses a deterministic scene
  for screenshots.

Screenshots in `screenshots/` are renders of this game's own code.

## Balance notes

- Hitstop: light 80 ms, heavy 120 ms, special 120 ms, ultimate 200 ms.
- AEGIS block energy is a flat 8% (its own value, not stacked on the
  generic +4%).
- Thousand Cuts hits four times for 5.5 each; only the first and last ticks
  trigger full hitstop, so the combo does not turn to glue.
