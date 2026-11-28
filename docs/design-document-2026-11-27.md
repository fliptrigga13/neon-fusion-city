# Neon Fusion City: Design Document

Written 2026-11-27. This page records the design of a game that already exists. It pulls together three sources: the game as it stands in its own source code, the direction Lauren Flipo gave while building it, and the teachings crystalwizard, called Kelly in this record, gave on the night of 2026-11-27. Where a thing is built, this page says so. Where a thing is only direction, this page says that instead.

## 1. What the game is

Neon Fusion City is a Pokemon style monster game that runs in the browser, built by Lauren Flipo. A player plays it with a keyboard or a standard gamepad. It is open source under the MIT licence, offered as a group project for the world to build on.

The direction, in Lauren's words: explorative, all ages, the energy playful instead of violent, puzzles and immersive play, knowledge used for play, fun that is quietly good for the brain. The overhaul brief adds one more line from Lauren: martial arts as flow.

The player is told the same thing in the game's own manual. The mission line reads: explore Neo-Veridia, a fusion city of neon streets, jungle wilds, and southern shores. Meet wild creatures, battle and capture them, fuse new forms, take quests, and fish the southern sea.

## 2. The world as built

The city is called Neo-Veridia. The map is 96 tiles wide and 104 tiles tall. The northern city came first. The south opened later, on Lauren's word: expand it so there is a jungle, there is an island, there is a beach. I want it to be a whole planet.

The districts in the code are these nine:

1. Downtown Core, the starting ground, with the plaza, the lotus basin, ramen kiosks, shops, and the first mission givers.
2. Neon Park.
3. The Rust Alleys.
4. Synth Waterfront, with the harbor.
5. Cyber-Industrial.
6. Apex Spire.
7. The Verdant Wilds, a living jungle in the south, levels 14 to 20, with canopy floor, three clearings, park avenues kept open through the trees, and a river that runs the whole wilds down to the sea. Creatures there include Florabit, Mossyn, Voltix, and Gloomveil.
8. Sunfall Shores, levels 12 to 18, meadows and then the city beach, with a cast point on the east sand that fishes the harbor zone. Creatures there include Aquadrift, Riptide, and Florabit.
9. The Isle of Tides, levels 18 to 25, reached by a plaza causeway across the Southern Sea. The island has a sand ring, a green heart, and a grove of old trees, and a south pier that fishes deep water. Creatures there include Riptide, Mossyn, Thundragon, and Aquadrift.

Two keepers hold the south. Warden Ila stands at the edge of the Verdant Wilds and says: walk soft, watch first, hide in the canopy shade, and the jungle will show you its citizens. Keeper Sol keeps the Isle of Tides and says: study them. Earn their trust. Nothing here needs conquering.

Five bosses stand on arena pads across the northern districts: Voltara, Kaelen, Nerissa, Vex, and Architect Zero-One. Beating all five earns the Apex Crown.

Time moves over the whole world. The sky runs a full day cycle through dawn, day, sunset, and night, and the player can push time forward three hours at a touch. Weather moves with it, in six states: Clear, Partly Cloudy, Overcast, Light Rain, Thunderstorm, and Morning Fog. Each state carries its own cloud, rain, wind, and fog weight, and the player can cycle the weather by hand. The city feels different after dark, and the manual tells the player to go and see it at night.

The world the player sees is three dimensional. A custom WebGL2 renderer builds the city in 3D, with canopy trees in the jungle and palms on the sand, and a Phaser overlay carries the interface on top of it: action buttons, a minimap, a journal, a shop, the combat display, and the party view.

## 3. The play systems as built

### Exploring

The player walks the city on foot, with a camera that turns by mouse drag, zooms by scroll, and changes view on a key. A title screen and a starter selection open the game. A companion creature walks with the player and fights at the player's side. Wild creatures roam the grass, the jungle, and the beaches, and walking into one begins a battle.

### Creatures, the Dex, and the scanner

The Creature Dex records what the player has seen and caught, and how many fusions the player has made. The scanner is a separate tool: press X and it reads the surroundings and shows what is near. Scanning is already work in the world. One mission giver, Botanist Hana, sends the player out to scan creatures and flora, and an activity contract sends the player to tag city targets with the scanner after dark.

### Fusion

The Fusion Lab combines two creatures into a new form. The result blends the parents: a name built from both names, stats weighted from both bodies, the types of both parents, and, for some type pairings, a special synergy move, such as Plasma Tsunami from electric and water. Fusing the same species with itself makes a Hyper form.

### Capture

Capture runs on cubes kept in the player's bag. The standard item is the Data Cube. Stronger forms are the Hyper Cube and the Master Core. In the world, capture is one of the real time skills. In the structured battle, capture is a menu choice. The two routes do not yet share one set of odds. The findings note of 2026-11-27 records that plainly: in the world the odds stay high and then become certain once a creature is weak enough, while in battle the odds climb smoothly and never become certain. A player cannot yet learn one capture instinct. That is a known fault, not a design choice, and the overhaul direction below answers it.

### Fighting, in two forms

Combat exists twice, and the record says so openly.

The real time form runs in the open world: a slash on Space or a click, lock on with Tab or a right click, four skills on keys 1 to 4, a dodge on Shift, and a heal potion on H. It shows damage numbers, cooldowns, and loot, and capture sits inside it as the fourth skill.

The structured form runs in its own battle scene: the player picks moves from a menu, switches creatures, uses items, attempts capture, and earns experience. It follows the seven type chart held in the game config, where each type is strong or weak against others.

### Fishing

At a pier the player presses G to cast, then holds Space or the mouse to keep the marker in the green zone until the catch bar fills. Fishing spots include the Downtown Lotus Basin, the park pond, the harbor, the east sand of Sunfall Shores, and the south pier of the Isle of Tides. The journal keeps a fish log.

### Driving

The player presses E beside a car to get in and drive. Cars run on a gas pedal input, they drift, and drifting builds a charge that pays out as a boost. Nitro gives a higher top speed and harder acceleration. The city stocks several rides, from a cybercycle to a heavy rig. Street races live in the journal: an eight gate circuit from Downtown through the Harbor and back, with a race board to follow.

### Missions and events

Missions today are standalone errands from named givers. Chef Kenji sends ramen deliveries across districts. Officer Vance sends the player after a rogue Voltix. Fixer Jin runs a courier relay of dead drops. Ranger Ada sends a car intercept. Botanist Hana runs the bio survey scan. There is no main storyline arc yet. Every mission stands alone, and the overhaul brief names that as the first thing to change.

Dynamic events already interrupt the calm: an airdrop crate to open before its timer runs out, an alpha roaming beast to battle, and a drift blitz challenge. Activities and contracts sit beside the missions, among them street races and the night scanner contract.

### The journal and saving

The journal, opened with J, holds side missions, contracts, the fish log, and the race board, and a tracker under the minimap follows the active contract. The game saves on K, and also holds a save in the browser through a local database, keeping the player, the party, stored creatures, the inventory, the Dex record, badges, opened chests, beaten bosses, the fish log, and the time and weather of the world.

### What the player is told

The manual opens with the mission, then gives the controls as short lines that name the key first:

Move: WASD or Arrow Keys. Talk or get in a car: E. Slash: Space or Click. Lock on: Tab or Right-click. Skills: 1 to 4. Dodge: Shift. Heal potion: H. Fish at a pier: G. Fusion Lab: F. Creature Dex: C. Journal: J. Scanner: X. Skip time by three hours: T. Weather: B. Save: K. Sound on or off: M. Camera view: V. Close menus: Esc.

## 4. The design laws that now govern it

### Lauren's laws

1. Explorative, all ages, always. The energy is playful instead of violent.
2. Puzzles and immersive play over grinding.
3. Knowledge is used for play. Learning the world is the reward, not a chore before the reward.
4. The fun is quietly good for the brain. The game practises spatial reasoning, pattern finding, memory, planning, and switching through play. It makes no stronger claim than that.
5. Martial arts as flow: movement and form carry the fight, not raw damage alone.
6. The world is a planet, not a map screen. New land opens as real places with their own keepers, creatures, and levels.
7. Nothing in the south needs conquering. Trust is earned there. That sentence from Keeper Sol is Lauren's direction wearing a character's voice.

### Kelly's laws

Kelly, crystalwizard, is a game designer of very long standing, and Lauren put her suggestions in force on 2026-11-27: do exactly what she says, make the changes she suggests. Her teachings from that night are law for this game now.

1. The newcomer mindset test. Before judging any screen, put yourself in the mindset of someone who just logged in. You have no idea what the controls are, what you can do, or anything else. Then ask what the game should hand that person to make it easy for them to function.
2. Teach by doing, in a starting area. A manual in a drop down is not the fix for a first minute. The fix is a starting area that teaches by doing.
3. One clear first step. The newcomer gets one thing to do, not a list, so they are doing something within seconds.
4. Controls on screen, where the eyes already are. The keys that matter in the first minute sit on the screen next to what they do, not buried in a menu.
5. A safe first minute. Nothing can hurt the newcomer or fail them while they are still learning to move.
6. No forced tutorials. She hates forced tutorials and likes a how to menu a player can open when they want one. The manual lives in a drop down menu on the left of the screen, with the mission first and the controls after it, key first, one line each. Nothing in it is a forced tour.
7. White contrast plates under buttons. In her words, buttons fading into an extremely busy background is bad UI design. The order of layers is: city background, then semi transparent white blocks, then buttons a bit smaller than the blocks they sit on.
8. Fog. A background as busy as this city needs fog so the eye can handle it. Fog weight rises with the weather, lightest on a clear day and heaviest in morning fog.
9. Collision. A player should not be able to walk through walls. If a tester can pass through a wall, the game is wrong, whatever the code claims.
10. A working door before a sit down. Her beta seat was accepted on the condition that she gets more than a black screen and can enter the world. A build is ready for her only when entering it is proven, not promised.

### The standing proof law

A published page is verified by rendering it, never by fetching its pieces alone. A fresh browser must draw the game before anyone calls a publish done. This law was learned the hard way on launch night, when the page loaded black from its own subpath, and it has caught real faults since: it confirmed the white plates good with real eyes, and it refused to call the first fog lift done when no haze could be seen.

## 5. Where it stands, and what is next

### Done

1. White contrast plates under the top row buttons, in Kelly's layer order. Render verified good: every button sits on a larger pale block, the labels stand out against the buildings and the sky, and the text is easy to read.
2. Fog, second round. The first lift was too light and the render check said so: far towers stayed sharp and no haze could be seen. The fog curve was then lifted hard across every weather state and shipped. At the time of writing, the recheck of the second round is still pending, so this page calls it shipped, not yet proven.
3. The manual in a left drop down, with the mission first and the controls second in key first one line form, and the original deeper sections after them. An always visible tab on the left edge opens it, and Esc closes it. At the time of writing, its render verification is still running, so this page calls it shipped, not yet proven.

### In build tonight

1. The starting area that teaches by doing, built to Kelly's teaching: one clear first step, the controls on screen where the eyes already are, a safe first minute, and no force in it.
2. Collision that holds everywhere a player can walk, so no one walks through walls. One honest note belongs here: a collision solver for buildings and landmarks already exists in the code, and scene colliders are wired in the world scene, yet Kelly still walked through walls in the live game. The build tonight is the work of closing that gap between what the code holds and what a player meets.

### Direction, not built

The overhaul below is direction Lauren set on 2026-11-27. None of it is in the game yet, and this page does not pretend otherwise.

1. A storyline. Give the city one spine: a mystery the player uncovers by helping people, told through the givers who already exist. Each errand becomes a chapter beat that reveals one piece. One clear objective at a time, and the journal holds the thread.
2. A new mission flow. Every mission mixes kinds: travel, a puzzle or a scan, a playful challenge, and a return. Puzzle and interaction steps join the waypoint, battle, intercept, and scan steps that exist.
3. One battle language. The real time system is the heart. The structured battle becomes the duel form of the same language instead of a second ruleset, with one capture curve for both. Creatures telegraph, tire, bluff, and protect each other, and can be calmed, outplayed, or befriended in an encounter.
4. A spawn director. District, time of day, and weather decide who appears. Creatures arrive with a reason: hungry, lost, showing off, guarding something. The journal records why, so spawning teaches the ecology of the city instead of filling space. Today, spawning is static: hand placed lists built once when the world loads, with the dynamic events as the only exception.
5. Wider creature interaction. Scanning grows into study: observe behaviour and learn what a creature loves. Then feeding, play, and guiding lost creatures home. Capture becomes invitation: a creature joins when the player has learned what it wants.
6. Hiding, as play in both directions. The player hides in shade and cover to watch a creature without scaring it, which feeds study. Shy creatures hide from open approaches, and finding them becomes a gentle puzzle of sound cues, tracks, and patience. Some creatures play hide and seek and leave clues, and the journal tracks the game. None of this exists in the source today. Warden Ila's line about hiding in the canopy shade is flavour, not a system.
7. Known weight to fix along the way. The world scene file holds too much: world building, spawns, mission hooks, combat plumbing, the activity tick, and saving in over two thousand lines. Roaming creatures today have one behaviour state, chase, with no wander, patrol, flee, hide, or curiosity. These are recorded in the findings note, and the overhaul order of work answers them: research brief first, then the story spine on paper, then the spawn director, then battle behaviours, then interactions, each step playable before the next begins.

## 6. An honesty note

This document was written on 2026-11-27, after the game was built. Neon Fusion City was not designed from this page. It was built first, out of Lauren's spoken direction, the README, and the work of the builders, and its design lived in those places and in the code itself. The overhaul brief, the planet expansion record, and the findings note were all written on the same day as this document, after the fact, for a game already standing.

This page gathers that scattered design into one place and adds Kelly's laws, given the same night. It records design. It does not rewrite history, and any reader should trust the dated sources and the code over this summary wherever they differ.
