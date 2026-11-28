# neon-fusion-city overhaul brief, 2026-11-27

Lauren's direction, in his words across one evening: overhaul the storyline
and the combat mechanics, integrate dynamic creature spawning and refined
battle behaviors, streamline the narrative, restructure the mission flow,
and expand the creature interaction systems. All of it under the standing
direction for this game: explorative, all ages, the same energy playful
instead of violent, puzzles and immersive play, martial arts as flow,
knowledge used for play, fun that is quietly good for the brain.

## Where the game stands (read from the source, 2026-11-27)

- Missions live in src/systems/SideMissionSystem.js: a list of standalone
  errands from named givers (ramen delivery waypoints, one battle target,
  courier relays, a car intercept, a scan count), plus dynamic events
  (airdrop, alpha beast, drift blitz) spawned by spawnDynamicEvent.
  There is no main storyline arc; every mission stands alone.
- Combat exists twice. In the world, src/systems/ActionCombatSystem.js
  runs real time play: melee slash, lock on, dodge roll, skills, potions,
  damage numbers, loot. Separately, src/systems/BattleEngine.js with
  src/scenes/BattleScene.js runs a structured battle: moves, switching
  creatures, capture attempts, items, XP rewards.
- Creatures interact mostly through combat and the scanner. The scan
  mission and the CyberDex are the seed of something wider.
- The UI is a Phaser overlay (src/scenes/UIScene.js) over a custom WebGL2
  3D renderer: action pills for Fusion, Dex, Fish, Quests, Scan, time,
  weather and save, a minimap, a journal, a shop, combat HUD, party view.

## The overhaul

1. Storyline. Give the city one spine: a mystery the player uncovers by
   helping people, told through the givers who already exist (Kenji,
   Vance, Jin, Ada, Hana). Each errand becomes a chapter beat that reveals
   one piece. Streamline the flow: one clear objective at a time, the
   journal holds the thread, no errand exists only for credits.
2. Mission flow. Restructure steps so every mission mixes kinds: travel,
   a puzzle or scan, a playful challenge, a return. Keep the waypoint and
   scan step kinds; add puzzle and interaction step kinds.
3. Combat mechanics. One battle language, not two. The real time system
   is the heart; the structured battle becomes the duel form of the same
   language (forms, timing, balance) instead of a second ruleset. Refined
   battle behaviors: creatures telegraph, tire, bluff, protect each
   other, and can be calmed, outplayed, or befriended mid encounter.
   Martial arts as movement: stances and forms over raw damage.
4. Dynamic creature spawning. Grow spawnDynamicEvent into a spawn
   director: district, time of day, and weather decide who appears;
   creatures arrive with a reason (hungry, lost, showing off, guarding
   something), and the journal records why, so spawning teaches the
   city's ecology instead of filling space.
5. Creature interaction systems. Expand past battle: scan becomes study
   (observe behavior, learn what a creature loves), feeding, play,
   guiding lost creatures home, and fusion framed as combining traits to
   do something new. Capture becomes invitation: a creature joins when
   the player has learned what it wants.

## What does not change

The city's systems that already sing stay: driving with drift and nitro,
fishing, time and weather, the fusion lab, the journal. The overhaul
connects them to the story; it does not replace them.

## Order of work

Research brief first (running 2026-11-27), then the story spine on paper,
then the spawn director, then battle behaviors, then interactions. Each
step playable before the next begins.
