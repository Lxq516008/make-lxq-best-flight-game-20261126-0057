# Tern Isles — island air courier

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Lxq516008/make-lxq-best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Lxq516008/make-lxq-best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057). You fly the Wren-2, a little high-wing courier plane, round four islands: Gannet Key, Mount Orrin, Port Wren and Lull Rock. Each mission asks for something different. Thread rings at speed, drop medicine on villages, or bring her down on a short strip with the fuel nearly gone. Watch your throttle, your turns, your fuel and your airframe.

## Missions

- **Lantern Run.** Fly through 8 rings round Mount Orrin, in order, before the clock runs out. Clip a ring frame and it costs you points and damages the plane.
- **Medicine Drop.** Take off from Gannet Field and drop a crate on each of three flare-lit villages. You have 5 crates, and each one keeps the plane's forward speed as it falls, so release before you reach the flare.
- **Last Light Landing.** You start with 22% fuel after a long ferry. Follow the blue glide-path gates to Port Wren Strip, touch down gently on the centre line and stop on the paving.

Each mission scores up to three stars, and your best stars are saved in the browser.

## The aircraft

The flight model is simple but honest. It has thrust, drag, lift that rises with airspeed and angle of attack, and a stall below about 34 m/s with a warning horn. The plane needs takeoff speed on the runway and has wheel brakes. Fuel burn follows the throttle; run dry and you glide. Damage builds from hard landings, clipped rings and over-speed. A crash or a wing strike ends the sortie.

## How to play

- **Keyboard:** `W`/`S` pitch, `A`/`D` roll, `Q`/`E` rudder, `Shift`/`Ctrl` throttle up/down (or the mouse wheel), `B` brake, `Space` drop a crate, `C` chase or cockpit view, `P` pause, `M` mute, `Esc` back.
- **Mouse:** hold the button and move to steer, and click the mission cards and buttons.
- **Menu:** `1`–`3` pick a mission and `Enter` takes off.

The HUD shows a heading tape with the target bug, speed and altitude tapes, vertical speed, height above ground and throttle. Below sits a lit instrument panel with airspeed, attitude, altimeter, compass, fuel and power. The mission card, a target marker and an island minimap complete it. The cockpit view puts you behind the full dashboard and canopy posts.

## How to run

No build step, no network requests. The 3D is done with three.js (vendored as `game/vendor/three.module.min.js`, MIT licence in `game/vendor/three-LICENSE.txt`). Everything else is drawn in code: the terrain, trees, villages, runways, the plane and the instruments. All sound is synthesized with WebAudio.

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static server and open `game/index.html`.

## Layout

- `game/index.html`: the page, with a WebGL canvas and the HUD canvas
- `game/src/config.js`: tuning, islands, runways, the aircraft and the three missions
- `game/src/random.js`: seeded random numbers and value noise
- `game/src/terrain.js`: the island heightfield, runway and village pads, and the ground mesh
- `game/src/scenery.js`: the sky, sea, clouds, forests, villages, runways, lights, windsock and lighthouse
- `game/src/aircraft.js`: the Wren-2 model with moving control surfaces and a prop
- `game/src/flight.js`: the flight model, fuel, damage, touchdowns and crashes
- `game/src/missions.js`: rings, villages and crates, the landing judge, scoring and stars
- `game/src/camera.js`: the chase and cockpit cameras
- `game/src/instruments.js`: the round lit gauges
- `game/src/hud.js`: the tapes, panel, mission card, target marker, minimap and warnings
- `game/src/screens.js`: the title, pause and debrief screens
- `game/src/input.js`: keyboard and mouse
- `game/src/audio.js`: the synthesized engine, wind and chimes
- `game/src/shots.js`: the autopilot-flown scenes behind `?shot=rings|cockpit|drop|title`
- `game/src/main.js`: boot and the fixed-step loop
- `main.ts`: the make.fun hand-in program, which copies `game/` and `screenshots/` and writes `dossier.json`
- `screenshots/`: four screenshots of the game, taken in a real browser
