# CLAMOR — CrazyGames listing

Copy each section into the matching field of the CrazyGames developer portal.

---

## Game name

CLAMOR

## Short description

Swing your sword with your mouse, win the roaring crowd and fight to survive in a brutal first-person gladiator arena.

## Description

CLAMOR is a first-person gladiator fighting game where your sword moves with your hand. Sweep the mouse to slash, click to stab and raise your guard to parry. The harder you swing, the harder you hit.

Fight trial after trial against recruits, shield-bearers, spearmen, net-throwers, berserkers, brutes and arena wolves. Every fifth trial a named Champion steps onto the sand with heavy armour, deadly combos and a furious second phase.

The crowd decides your fate. Exciting fights fill the crowd meter: parries, decapitations, kicking foes into the spiked walls and long combos. A wild crowd multiplies your coins and throws you bread, wine, weapons and laurels. A bored crowd boos and pelts you with rotten fruit. When a beaten foe begs for mercy, the crowd votes with its thumbs. Will you obey?

Something new happens in every trial:
- The Emperor's decrees change the rules: rain of arrows, fire grates, wolf hunts, eclipses, giant heads and more.
- Crowd wishes give you bonus challenges.
- The day moves from blazing noon to golden dusk, a blood moon, a thunderstorm and a solar eclipse.

After each trial, strike one of three god-tablets to claim a blessing. Choose from 21 stackable powers, such as lightning parries, returning spear throws, shockwave kicks and slow time.

Between fights, spend your coins at the Lanista's ledger:
- 11 weapons, from the gladius and spear to the war hammer, the two-handed falx and the burning Sol Invictus
- permanent training upgrades
- ranks to climb and feats to earn

Your progress saves automatically.

Features:
- First-person sword physics: speed, weight and momentum decide every hit
- Parries, shield breaks, kicks, dodges and weapon throws
- Ragdolls and dismemberment (blood can be reduced or turned off in Options)
- A living colosseum with thousands of cheering spectators and an Emperor who passes judgement
- Endless trials with bosses, decrees, crowd wishes and roguelite blessings
- 11 weapons, 8 upgrade paths, 26 feats and 14 ranks
- Plays on desktop and mobile

## Controls

**Desktop**
- Move: W A S D
- Sprint: Shift
- Swing sword: hold left mouse button and move the mouse (faster sweeps hit harder)
- Thrust: click left mouse button
- Guard: hold right mouse button (tap just before a blow lands to parry)
- Kick: F
- Dodge: Space
- Throw weapon: G or middle mouse button
- Take weapon / claim blessing / spare a foe: E
- Pause: Esc
- Mute: M

**Mobile**
- Move: drag on the left side of the screen (push fully forward to sprint)
- Swing sword: swipe on the right side (keep dragging to turn)
- Thrust: tap on the right side
- Guard: hold GUARD (tap just before a blow lands to parry)
- Kick, Dodge, Throw: on-screen buttons
- Take / claim / spare: the TAKE button appears when available
- Pause: pause button in the top corner
- Play in landscape

## Suggested categories & tags

Category: Action (or Fighting)

Tags: 3D, first-person, sword, gladiator, fighting, physics, arena, roguelite, medieval, blood, boss, mouse, mobile

## Content note

The game contains stylised low-poly blood and dismemberment. Players can reduce or disable both in Options → "Blood & dismemberment".

## Technical notes for review

- CrazyGames HTML5 SDK v3: loading events, gameplay start/stop, happytime, midgame ads (only after a death, at most every 3 minutes), rewarded ads (Revive, Double Spoils), mute setting respected
- Progress saves through the SDK data module (`SDK.data`), so it follows logged-in players across devices
- Desktop uses pointer lock after the player's first click. Mobile has full touch controls and asks for landscape
- One self-contained index.html (about 1.3 MB, 480 KB zipped): scripts, styles and fonts are inlined, 3D assets and audio are generated at runtime, and the only external request is the SDK
