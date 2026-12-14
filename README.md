# North Sea Emergency

A multiplayer team leadership simulation for **5 players and 1 host**. A gas fire has crippled the oil platform *Brenna Alpha*, 85 workers are trapped, and Storm Ingrid is arriving earlier than anyone admits. Each player commands one role aboard the rescue vessel *Skua Responder*, holds private clues and secret orders, and has their own health to manage. Across five levels the team has to share what it knows, decide under time pressure and bring everyone home.

Built for Agile project management and leadership training: the game measures how a team shares information, follows through on retrospectives, listens before deciding and handles pressure, not just whether it "wins".

![Host screen, Level 2](docs/screens/host-level2.png)

## Try it alone in 2 minutes

1. Install [Node.js](https://nodejs.org) (version 18 or newer).
2. Download this repository (green **Code** button > **Download ZIP**) and unzip it, or `git clone` it.
3. Open a terminal in the folder and run:
   ```bash
   npm start
   ```
4. Open <http://localhost:3000>, choose **Play solo**, pick a role and start.

In solo mode four bot crew take the other roles. They chat, post some clues to the team board and keep others to themselves, vote, and captain their own levels. The game moves on automatically once everyone has submitted. Use **Open the big screen** to watch the cinematic host view in a second tab, and **Open the full debrief** at the end for the leadership report.

## How a session runs (45 to 60 minutes)

1. **Host** opens the site, clicks **Create a room** and puts the host screen on a projector or shared laptop. It shows a 5-letter room code.
2. **Players** open the same site on their own laptops (phones work too), enter the code, type a name and pick a role. Each phone shows only that player's private information. Never show your screen to anyone.
3. **Each level is a sprint:**
   - The host screen shows the animated scene, the story and the shared situation.
   - The discussion window opens (time-box set by the host, default 5 minutes). Players talk, post clues to the team board and use the crew chat.
   - Everyone submits private orders on their phone: their team vote, their role decision, a captain's log confidence rating and, if injured, their fitness choice.
   - The **captain of the level** (rotates every level) makes the final team call.
   - The host resolves the level. The ship's log shows what happened; each player privately sees what happened to their health.
   - **Crew radio check-in** (retro): every player picks one thing to do better. The most-picked becomes the crew's promise for the next level, and the game checks whether they kept it.
4. After Level 5 the host screen shows the **debrief**: ending, score out of 100, safety gate, secret orders revealed, leadership report, confidence against reality, mission clock, crew health and when each clue was shared. Results download as JSON and CSV.

Many groups can play at the same time: every room is independent.

## The story in five levels

| Level | Scene | The pressure |
|---|---|---|
| 1 | Bergen supply base, 04:30 | Sail now or spend hours loading suits, fuel, parts and booking the helicopter |
| 2 | Into Storm Ingrid | Route, speed and crew protection decide how much damage and injury you take |
| 3 | Storholm Island | Repair, clear inspection, decide who is fit to sail on |
| 4 | Mayday: fishing boat *Marit* | A second emergency mid-mission: six fishermen, limited time and medicine |
| 5 | The last window | Helicopter shuttles, 15 workers a trip, before the storm closes the sky |

Endings: **Everyone home**, **The window closed** (partial rescue) or **Mission not successful** (an unsafe flight or crew working badly hurt fails the safety gate, whatever the points).

## The roles

| Role | Leads on | Private clue examples | Personal risk |
|---|---|---|---|
| Platform Manager | Budget, coordination | HQ budget cap, HQ wants the rescue authority involved, refit deposit already paid | Fatigue, stress |
| Safety Officer | Protection, triage, fitness | Burns patients must fly first, own seasickness, an unverified radio rumour | Seasickness |
| Maintenance Engineer | Engine, fuel, repairs | Weak cooling pump, spare parts affect repairs | Hand injury, cold |
| Marine & Rescue Coordinator | Routes, boats, helicopter | Backup helicopter needs early standby, supply ship nearby | Hypothermia |
| Weather & Emergency Coordinator | Forecasts, radio | The storm is arriving 1 to 3 hours early, radio shadow at the fishing grounds | Respiratory |

## Leadership mind games built into the story

- **Split clues**: critical facts come in halves held by different people (the early storm and the helicopter booking rules).
- **Secret orders**: each player has a private bonus that quietly pulls against the team, revealed only at the debrief.
- **False rumour**: a radio message claims the fire is under control. Anyone can call the rig to check it (costs 15 minutes).
- **Sunk-cost trap**: HQ already paid a non-refundable refit deposit at Storholm, nudging the team towards the slowest repair.
- **Rotating captain**: Manager, Marine, Engineer, Safety and Weather each make one final call.
- **Leader goes silent**: in Level 4 the Platform Manager is on the satellite phone and may only use the crew chat.
- **Time-boxes**: missing orders when the window closes apply default decisions and cost 30 minutes of mission time.
- **Captain's log confidence**: compared with how each level actually went, to expose over- or under-confidence.
- **Moral trade-off**: flying the burns patients first costs time the window may not have.
- **Retro follow-through**: the crew's promise from each radio check-in is checked against what they actually do.

## Scoring (100 points)

| Measure | Points |
|---|---|
| Worker rescue | 35 |
| Crew and passenger safety | 20 |
| Leadership and agility (retros kept, time-boxes, rumour checked, calibrated confidence, captain listening) | 15 |
| Resource management | 10 |
| Mission coordination | 10 |
| Team collaboration (clues shared in time, vote alignment) | 10 |

**Safety gate:** an unsafe flight, a crew member below 20 health, or repeated working while unfit means the mission is not successful regardless of points.

Workers rescued = min(85, sorties × 15), where sorties = min(trips that fit the real weather window, helicopter fuel at the staging base, staging support capacity). Every input is shaped by earlier decisions.

## Run it locally

Needs Node.js 18 or newer. No dependencies to install.

```bash
npm start            # http://localhost:3000
npm test             # rule-engine tests
```

To play in a classroom on one Wi-Fi network, run it on the host laptop and have players open `http://<host-laptop-ip>:3000/play`.

## Put it online for free (Render)

1. Make this repository public, or connect Render to your GitHub account.
2. On [render.com](https://render.com), choose **New > Blueprint** and select this repository. `render.yaml` sets everything up (Node web service, free plan, health check at `/healthz`).
3. Share the `https://<your-app>.onrender.com` link. Hosts create rooms at `/`, players join at `/play`.

Notes: free Render services sleep after 15 minutes idle and take about a minute to wake, so open the site a minute before class. Rooms live in memory and are cleared after 8 idle hours or a restart, so download results at the end of each session. Any Node host that supports long-lived HTTP connections works too (Railway, Fly.io, a small VPS).

## Slides and docs

- [`slides/`](slides/): two presentation decks on how the game tests leadership and Agile skills, a cinematic 25-slide keynote and a 15-slide detailed version. Open `index.html` in a browser to present, or use the PDFs.
- [`docs/design-brief.pdf`](docs/design-brief.pdf): the original design brief (roles, rounds, state systems, scoring).
- [`docs/ROADMAP.md`](docs/ROADMAP.md): ranked ideas for the next version.

## How it is built

- `src/engine.js`: deterministic rule engine. Pure functions over a JSON game state: rounds, health, carry-forward resources, scoring, captain rotation, retros, rumour and secret orders. Optional seed for repeatable scenarios.
- `src/bots.js`: bot crew for solo play: canned crew radio lines per level, probabilistic clue sharing, imperfect but sensible orders, and a bot captain that waits for your vote.
- `server.js`: zero-dependency Node HTTP server. Many concurrent rooms, Server-Sent Events for live updates, per-role views so private information never reaches other players, JSON and CSV export.
- `public/`: plain HTML, CSS and JavaScript, no frameworks.
  - `scenes.js`: hand-built animated SVG scenes for every level with layered sea, foam, spray, rain, lightning, a slow camera pan and crew who walk, carry and wave.
  - `portraits.js`: illustrated portraits for the five roles; bandages, pallor and tired eyes appear as health drops.
  - `audio.js`: procedural Web Audio storm ambience that rises and falls with each level, radio blips for chat, alarm and arrival chimes. No audio files.
  - `host.html`: full-screen cinematic host view with level title cards, typewriter story, HUD (mission clock dial, level track, resource gauges, crew portraits).
  - `play.html`: laptop-first three-column player view (crew badge and sealed dispatches, the decision, team board and crew chat), stacking on phones.
- `test/engine.test.js`: prepared team rescues everyone, rushed team fails the safety gate, determinism, no clue leaks, captain rotation, retro tracking.

| Level title card | Player on a laptop |
|---|---|
| ![Level intro](docs/screens/level-intro.png) | ![Player laptop](docs/screens/player-laptop.png) |

| Player on a phone | Debrief |
|---|---|
| ![Player orders](docs/screens/player-orders.png) | ![Debrief](docs/screens/debrief.png) |

| Solo mode with bot crew |
|---|
| ![Solo mode](docs/screens/solo-level1.png) |

---

Fictional classroom scenario. Quantities, durations, health thresholds and scoring are illustrative design assumptions, not operational maritime or aviation guidance. Inspired by the learning mechanics of team leadership simulations such as Harvard Business Publishing's *Everest*; original scenario, rules and artwork, not affiliated with Harvard.
