# CLAMOR — Blood, Sand & Glory

A first-person, physics-driven gladiator sword-fighting game for the browser, built for **CrazyGames** with the **CrazyGames HTML5 SDK v3** integrated.

You swing your sword with the mouse: the blade is simulated with springs, weight and momentum, and damage comes from how fast the blade is actually moving when it connects. Enemies are procedural low-poly gladiators with IK-animated attacks, physical guards, staggers and full verlet ragdolls with dismemberment. Win the crowd, survive the trials, and buy your way up from *Tiro* to *Divus*.

The game drops you straight into the arena when it loads. A recruit is already on the sand taunting you, and one click starts the fight. Menus only appear when you pause or die.

## Controls

| Input | Action |
|---|---|
| **W A S D** | Move · **Shift** to sprint |
| **Hold LMB + move mouse** | Swing the blade (faster sweep = harder hit; the ring around the crosshair shows blade speed) |
| **Click LMB** | Quick thrust (stab) |
| **Hold RMB** | Guard. Tap it just before a blow lands to **parry** |
| **F** | Kick (drive foes into the spiked walls or the fire grates) |
| **Space** | Dodge (brief invulnerability) |
| **G** / middle mouse | Throw your weapon |
| **E** | Take a weapon · claim a blessing · spare a foe who begs for mercy |
| **Esc** | Pause (the Lanista's Ledger) · **M** mute |

### Mobile & tablet (touch)

Touch mode switches on automatically on phones and tablets (and on any touchscreen the moment it's touched).

| Touch | Action |
|---|---|
| **Left thumb** (anywhere on the left) | Floating joystick. Push to the edge going forward to sprint |
| **Swipe on the right** | Swing the sword (faster swipe = harder hit). Keep dragging past the sword's reach to turn your view |
| **Tap on the right** | Thrust |
| **GUARD** (hold) | Block. Tap just before a blow lands to parry |
| **KICK · DODGE · THROW** | As on desktop |
| **TAKE** (appears when useful) | Take a weapon, claim a blessing, spare a foe |
| **❚❚** | Pause |

Gentle aim assist turns you toward the foe in front while you move or swing. Phones vibrate on hits, parries and kills where supported. Phones start on a lighter profile: lower internal resolution, no shadows, half the crowd and fewer bloom taps. Dynamic resolution keeps the frame rate up, and the profile can be raised in Options. The game asks to be held in landscape.

## What's in it

- **Physical swordplay.** The hand and blade tip are separate spring bodies, so heavy weapons lag and follow through. Hits are swept segment-vs-capsule tests at sub-frame resolution. You can parry by swinging into an enemy blade, guard, kick shields aside, stab, and throw your weapon.
- **11 player weapons.** Gladius, Sica, Clava, Spatha, Hasta, Securis, Malleus, Tridens, Falx, Rhomphaia and the burning Sol Invictus. Each has its own reach, weight, damage type, decapitation and stagger values.
- **8 enemy classes plus bosses.** Recruits, dual-dagger duelists, shield-bearers, spearmen, net-throwing retiarii, berserkers, brutes with ground slams, and arena wolves. Every five trials a named **Champion** arrives with armour, combos and an enrage phase.
- **Gore** (adjustable or off in the settings): decapitation, severed limbs, arterial spray, blood decals, impalement on the wall spikes, and corpses you can kick around.
- **The Crowd.** A favour gauge with five tiers (Taciti → Divini) multiplies your denarii. A frenzied crowd throws gifts like bread, wine, coin, weapons and laurels. A bored crowd boos and throws rotten fruit. When an enemy begs for mercy the crowd votes thumbs up or down, and the emperor gestures from his box.
- **Something always happens.** Each trial can bring a random imperial **decree**: Rain of Arrows, Sands of Fire, The Hunt (wolves), Eclipse, Swollen Heads, Featherfall, Golden Foes, Double Blood, and more. Each trial also has a **crowd wish** (a mini-challenge with a reward). The sun moves through the day every five trials: noon, golden hour, blood moon, thunderstorm with lightning, and eclipse.
- **Roguelite blessings.** After every trial, three floating god-tablets appear. Strike one to take its blessing. There are 21 blessings, each stackable, including lightning parries, returning throws, shockwave kicks, lifesteal and slow time.
- **Meta progression.** Denarii buy weapons and permanent training (8 upgrade lines). Fame raises your rank. 26 feats pay out denarii, and once you've reached later trials you can start a run there.
- **Procedural everything.** Every sound is synthesized live with WebAudio: steel clangs, flesh hits, crowd roars and boos, formant-synth voices, war drums, horns and lyre. There are no audio, model or texture files, so the whole game is about 1.4 MB.

## CrazyGames SDK integration (`src/core/sdk.js`)

| SDK call | Where |
|---|---|
| `SDK.init()` | Boot. The script is loaded from `https://sdk.crazygames.com/crazygames-sdk-v3.js`. If it can't be loaded (local dev or another host), the game runs standalone. |
| `game.loadingStart()` / `loadingStop()` | Around asset generation and shader warm-up |
| `game.gameplayStart()` | When the player clicks into the fight, resumes, or regains pointer lock |
| `game.gameplayStop()` | On pause, menu, losing focus, death, and before ads |
| `game.happytime()` | Champion kills, reaching DIVINI favour, new best trial (rate-limited) |
| `ad.requestAd('midgame')` | Only at a natural break (Rise Again after death), at most every 3 minutes, and only after runs longer than 45 s |
| `ad.requestAd('rewarded')` | **Revive** (once per run) and **Double Spoils** on the death screen |
| `game.settings.muteAudio` + settings listener | Respected. Audio is also muted while an ad plays |
| `data.getItem / setItem` | Profile save (cloud saves for logged-in users). Writes are coalesced and throttled. Falls back to `localStorage`. |

Space, the arrow keys and Tab have their default behaviour blocked so the page never scrolls.

## Build & upload

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
```

Upload `dist/index.html` (or a zip containing only that file) to the CrazyGames developer portal as an HTML5 game. Everything is inlined into that one file; the only external request is the SDK script.

Recommended portal settings: **desktop and mobile** enabled, **landscape** orientation.

### Debug URL flags

- `?nolock`: play without pointer lock
- `?autostart`: skip the click-to-fight screen
- `?bot`: autopilot fighter (used for automated testing)
- `?sim=8`: fixed-step fast simulation for testing

`npm run build:artifact` builds a standalone preview into `dist-artifact/` (no SDK, Google-hosted fonts).

## Project layout

```
src/core     sdk wrapper, save/profile, input, procedural audio engine, math utils
src/render   renderer + post-process (low-res pixel render, dither, grade, bloom), sky, procedural textures, env map
src/world    colosseum, crowd, atmosphere/time of day, particles, decals, pickups, hazards, offerings, emperor
src/actors   humanoid rig + IK, verlet ragdoll, enemy AI, wolves, player & sword physics, weapons
src/game     game loop & events, combat resolver, wave director, crowd/favour, progression & blessings
src/ui       HUD, menus (the Lanista's Ledger), stylesheet
```

## Ready-made upload

Everything for the CrazyGames developer portal is in [`crazygames-upload/`](crazygames-upload/):

- `clamor-crazygames.zip`: the game as a single self-contained `index.html` (the only file in the zip), also included unzipped
- `videos/`: gameplay trailers at 1920×1080 (landscape) and 1080×1620 (portrait, 2:3), each 18 s
- `covers/`: cover images at 1920×1080, 800×1200 and 800×800
- `LISTING.md`: the store description, controls text, tags and review notes

To rebuild after changes, run `npm run build`. It writes one self-contained `dist/index.html` (scripts, styles and fonts inlined via `vite-plugin-singlefile`); zip that single file. The trailers come from `tools/record-trailer.cjs` (scripted in `tools/trailer.js`), and the covers from `tools/covers.cjs`.
