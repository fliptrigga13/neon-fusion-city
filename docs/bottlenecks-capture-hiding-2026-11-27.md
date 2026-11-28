# Bottlenecks, capture balance, and the hiding design, 2026-11-27

Read from the source of neon-fusion-city on 2026-11-27, for the overhaul
brief. File references are to the published source tree.

## System bottlenecks

1. WorldScene.js is the god file: 2,026 lines holding world building,
   vehicle and creature spawns, mission hooks, combat plumbing, the
   activity tick, and saving. Every new system lands in it. The overhaul
   should split creature spawning and behavior out first.
2. Spawning is static. Vehicles and wild creatures come from hand placed
   lists built once when the world loads (WorldScene.js, the spawns
   array). Nothing respawns by time, weather, or district. The only
   dynamic element is SideMissionSystem.spawnDynamicEvent (airdrop,
   alpha beast, drift blitz). This is the gap the spawn director fills.
3. Roaming creature behavior has one state. Engaging a wild creature sets
   state to chase (WorldScene._engageRoamingCreature). No wander,
   patrol, flee, hide, or curiosity states exist. Creature.js is a stat
   model only; behavior lives in the scene.
4. Per frame churn in combat plumbing. ActionCombatSystem.getSnapshot
   builds a fresh object, copies cooldown arrays, and maps damage
   numbers into new objects every call for the HUD. Lock on and skill
   targeting rescan the full enemy list with filter and sort per call
   (cycleLockTarget, castSkill). Fine at today's creature counts; it
   will bite when the spawn director raises them. Fix with a reused
   snapshot buffer and a distance sorted cache refreshed on a timer.
5. Two combat systems means two of everything: two capture formulas,
   two balance curves, two places to fix. See below.

## Capture balance, as the code runs it today

World combat (ActionCombatSystem.js, projectile hit resolution):
rate is 1.0, guaranteed, once the target is at 55 percent health or
below. Above that, rate = max(0.45, 1.0 minus 0.55 times health ratio):
45 percent at full health, about 56 percent at 80 percent health, about
67 percent at 60 percent. Bosses cannot be captured. The curve is nearly
flat until the cliff at 55 percent, so weakening a creature barely helps
until it suddenly guarantees success.

Structured battle (BattleEngine.attemptCapture):
chance = min(0.95, catchRate times (healthMissing times 1.45 plus 0.25)
times statusBonus), with catchRate 0.45 and statusBonus 1.3 when the
creature has a status. At full health that is about 11 percent. At half
health about 44 percent. At 10 percent health about 70 percent, about 91
percent with a status. It never guarantees, and a failed throw costs the
turn and invites a counterattack.

The finding: the same Data Cube is two different games. In the world it
is generous and cliff shaped; in battle it is stingy and smooth. A
player cannot learn one capture instinct. The overhaul's one battle
language should adopt one curve. Recommendation, matching the game's
direction (capture as invitation): keep the smooth battle curve shape,
raise its floor, and let study and befriending raise the rate: a
creature the player has scanned, fed, or calmed is easier to invite
than a stranger, and a creature at rest is easier than one mid chase.
Health weakening stays one factor among several, never the whole game,
so capture stops rewarding beating a creature down first.

## Hiding: does not exist yet, and how it should arrive

There is no hiding, stealth, crouch, or concealment anywhere in the
source (zero matches across WorldScene and ActionCombatSystem). Design
it as play, in both directions:

- The player hides: sakura shade, torii shadow, market stalls, and tall
  neon grass break line of sight. Hiding is how you watch a creature
  without scaring it, which feeds the study system: hidden observation
  unlocks dex notes and raises invitation rates.
- Creatures hide: shy species duck into cover when approached openly;
  finding them becomes a gentle puzzle of sound cues, tracks, and
  patience instead of a chase. A hidden creature found by observation,
  not by flushing it out, trusts the player sooner.
- Hide and seek as a game inside the game: some creatures play. A
  creature that wants to be found leaves clues; the journal tracks the
  game. This is the all ages energy the direction asks for: pursuit and
  surprise with nobody getting hurt.

Implementation sketch: a hidden flag from cover tiles in SolidCollision
(the static AABB set already knows where the solid cover is), a line of
sight check in the creature behavior update, and two new behavior
states, hide and observe, beside chase. Small, and it unlocks study,
befriending, and the puzzle step kind the mission overhaul wants.
