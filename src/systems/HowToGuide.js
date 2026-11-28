// ─────────────────────────────────────────────
// HowToGuide.js — the optional "How to do" menu content.
// Pure data, no Phaser: crystalwizard asked for a how-to menu she can
// open when she wants one — never a forced tutorial. UIScene renders it
// in a drop-down panel on the left, modeled on her Butter Cat manual:
// the mission first, then the controls as key-first one-liners, then
// the deeper sections. Every key named here is a real binding
// (WorldScene / UIScene / dock), verified against the input code.
// ─────────────────────────────────────────────

export const HOWTO_SECTIONS = [
  {
    id: 'mission',
    title: 'The mission',
    lines: [
      'Explore Neo-Veridia, a fusion city of neon streets,',
      'jungle wilds, and southern shores.',
      'Meet wild creatures, battle and capture them, fuse',
      'new forms, take quests, and fish the southern sea.',
    ],
  },
  {
    id: 'controls',
    title: 'Controls',
    lines: [
      'Move: WASD or Arrow Keys',
      'Talk / get in a car: E',
      'Slash: Space or Click',
      'Lock on: Tab or Right-click',
      'Skills: 1-4',
      'Dodge: Shift',
      'Heal potion: H',
      'Fish at a pier: G',
      'Fusion Lab: F',
      'Creature Dex: C',
      'Journal: J',
      'Scanner: X',
      'Skip time (+3 hours): T',
      'Weather: B',
      'Save: K',
      'Sound on/off: M',
      'Camera view: V',
      'Close menus: Esc',
    ],
  },
  {
    id: 'move',
    title: 'Getting around',
    lines: [
      'Walk with WASD or the arrow keys.',
      'Drag the mouse to turn the camera. Scroll to zoom.',
      'V changes the camera view.',
    ],
  },
  {
    id: 'talk',
    title: 'People and cars',
    lines: [
      'Press E beside a person to talk to them.',
      'Press E beside a car to get in and drive.',
      'People hand out work. It lands in your journal.',
    ],
  },
  {
    id: 'creatures',
    title: 'Meeting creatures',
    lines: [
      'Wild creatures roam the grass, the jungle, and the beaches.',
      'Walk into one and a battle begins.',
      'Your companion walks with you and fights at your side.',
    ],
  },
  {
    id: 'capture',
    title: 'Battles and capture',
    lines: [
      'In battle, choose your moves from the menu.',
      'To make a creature yours, weaken it first, then pick',
      'CAPTURE to throw a capture cube. Cubes live in your Bag.',
    ],
  },
  {
    id: 'action',
    title: 'Out in the open',
    lines: [
      'Space or click: slash. Tab or right-click: lock on.',
      'Keys 1 to 4: your skills. Shift: dodge. H: heal potion.',
      'Backspace cancels a fishing cast or a race.',
    ],
  },
  {
    id: 'fish',
    title: 'Fishing',
    lines: [
      'Find a pier at the water\u2019s edge and press G to cast.',
      'Hold Space or the mouse to keep the marker in the',
      'green zone until the CATCH bar fills.',
    ],
  },
  {
    id: 'fusion',
    title: 'Fusion',
    lines: [
      'Press F to open the Fusion Lab.',
      'Combine two creatures and see what new one comes out.',
    ],
  },
  {
    id: 'journal',
    title: 'Quests and the journal',
    lines: [
      'Press J to open your journal: side missions, contracts,',
      'your fish log, and the race board for street races.',
      'The tracker under the minimap follows your contract.',
    ],
  },
  {
    id: 'scan',
    title: 'The scanner',
    lines: [
      'Press X to scan your surroundings and see what is near.',
    ],
  },
  {
    id: 'sky',
    title: 'Time and sky',
    lines: [
      'T moves time forward three hours. B changes the weather.',
      'The city feels different after dark. Go see it at night.',
    ],
  },
  {
    id: 'south',
    title: 'The Southern Wilds (new)',
    lines: [
      'Walk south past the harbor. The Verdant Wilds jungle,',
      'Sunfall Shores beach, and the causeway to the Isle of',
      'Tides are open. Warden Ila keeps the jungle.',
      'Keeper Sol keeps the island. Nothing there needs conquering.',
    ],
  },
  {
    id: 'save',
    title: 'Saving and sound',
    lines: [
      'K saves your game. M turns the sound on and off.',
    ],
  },
  {
    id: 'close',
    title: 'Closing menus',
    lines: [
      'Esc closes whatever menu is open. This one too.',
      'Nothing here is a forced tour. Come back any time.',
    ],
  },
]
