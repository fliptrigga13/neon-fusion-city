// ─────────────────────────────────────────────
// config.js — Global game constants & type matrix for Neon Fusion City
// ─────────────────────────────────────────────

/** Size of each map tile in pixels */
export const TILE_SIZE = 32

/** Map dimensions in tiles (96x104: the city plus the southern wilds) */
export const MAP_WIDTH = 96
export const MAP_HEIGHT = 104

/** Player walk & sprint speeds in pixels / second */
export const PLAYER_SPEED = 175
export const PLAYER_SPRINT_SPEED = 275

/** Probability of a wild encounter per grass-tile step (0-1) */
export const ENCOUNTER_RATE = 0.085

/** Viewport size in pixels */
export const GAME_WIDTH = 960
export const GAME_HEIGHT = 640

/** Tile IDs matching the 10-tile city_tileset strip */
export const TILES = {
  ROAD: 0,
  WALK: 1,
  WALL: 2,
  GRASS: 3,
  WATER: 4,
  PLAZA: 5,
  CROSSWALK: 6,
  BOSS_PAD: 7,
  SAND: 8,
  JUNGLE: 9,
}

/** Starter species IDs */
export const STARTER_IDS = [1, 2, 5]

/**
 * Neon colour palette — hex values used for sprites, UI,
 * and lighting effects throughout the game.
 */
export const COLORS = {
  neonPurple: 0x8B5CF6,
  neonCyan: 0x06B6D4,
  neonPink: 0xEC4899,
  neonGreen: 0x10B981,
  neonOrange: 0xF97316,
  neonBlue: 0x3B82F6,
  neonGold: 0xFACC15,
  cyberSilver: 0x94A3B8,
  darkBg: 0x0a0a0f,
  panelBg: 0x1a1a2e,
  panelBorder: 0x2d2d4e,
  textWhite: 0xffffff,
  hpGreen: 0x10B981,
  hpYellow: 0xF59E0B,
  hpRed: 0xEF4444,
}

/**
 * Per-type color tokens (numeric hex for Phaser + CSS string for text)
 */
export const TYPE_COLORS = {
  electric: { hex: 0x06B6D4, css: '#06B6D4' },
  fire:     { hex: 0xF97316, css: '#F97316' },
  shadow:   { hex: 0x8B5CF6, css: '#8B5CF6' },
  nature:   { hex: 0x10B981, css: '#10B981' },
  water:    { hex: 0x3B82F6, css: '#3B82F6' },
  cyber:    { hex: 0x94A3B8, css: '#94A3B8' },
  normal:   { hex: 0xE2E8F0, css: '#E2E8F0' },
}

/**
 * Type effectiveness chart across all 7 types.
 * Multipliers: 1.5 = super effective, 0.5 = not very effective, 1 = neutral
 */
export const TYPE_CHART = {
  fire:     { fire: 0.5, water: 0.5, electric: 1,   nature: 1.5, shadow: 1,   cyber: 1.5, normal: 1 },
  water:    { fire: 1.5, water: 0.5, electric: 0.5, nature: 0.5, shadow: 1,   cyber: 1,   normal: 1 },
  electric: { fire: 1,   water: 1.5, electric: 0.5, nature: 1,   shadow: 0.5, cyber: 1.5, normal: 1 },
  nature:   { fire: 0.5, water: 1.5, electric: 1,   nature: 0.5, shadow: 1.5, cyber: 0.5, normal: 1 },
  shadow:   { fire: 1,   water: 1,   electric: 1.5, nature: 0.5, shadow: 0.5, cyber: 0.5, normal: 1 },
  cyber:    { fire: 0.5, water: 1,   electric: 0.5, nature: 1.5, shadow: 1.5, cyber: 0.5, normal: 1 },
  normal:   { fire: 1,   water: 1,   electric: 1,   nature: 1,   shadow: 1,   cyber: 0.5, normal: 1 },
}

/**
 * Compute combined type effectiveness multiplier against single or dual-type defenders.
 * @param {string} moveType
 * @param {string|string[]} defenderTypes
 * @returns {number}
 */
export function getTypeEffectiveness(moveType, defenderTypes) {
  const types = Array.isArray(defenderTypes) ? defenderTypes : [defenderTypes]
  const row = TYPE_CHART[moveType] || TYPE_CHART.normal
  let mult = 1
  for (const t of types) {
    mult *= row[t] ?? 1
  }
  return mult
}
