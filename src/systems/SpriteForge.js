// ─────────────────────────────────────────────
// SpriteForge.js — Procedural Pixel-Art Tileset,
// Vehicles, Props, Particles, and 256-Combo Fusion Sprites
// ─────────────────────────────────────────────
import { TILE_SIZE, COLORS, TYPE_COLORS } from '../config.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }

function hexCss(num) {
  const n = typeof num === 'string' ? parseInt(num, 16) : (num || 0x06B6D4)
  return '#' + (n >>> 0).toString(16).padStart(6, '0')
}

function shadeHex(num, factor) {
  const n = typeof num === 'string' ? parseInt(num, 16) : (num || 0x06B6D4)
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 0xff) * factor)))
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 0xff) * factor)))
  const b = Math.max(0, Math.min(255, Math.round((n & 0xff) * factor)))
  return `rgb(${r},${g},${b})`
}

function makeCanvas(scene, key, w, h, drawFn) {
  if (scene.textures.exists(key)) return scene.textures.get(key)
  const tex = scene.textures.createCanvas(key, w, h)
  if (!tex) return null
  const ctx = tex.getContext()
  ctx.imageSmoothingEnabled = false
  drawFn(ctx, w, h)
  tex.refresh()
  return tex
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h))
}

function drawTileset(scene) {
  const S = TILE_SIZE // 32
  makeCanvas(scene, 'city_tileset', S * 10, S, (ctx) => {
    // 0: ROAD
    px(ctx, 0, 0, S, S, '#131322')
    px(ctx, 0, 0, S, 2, 'rgba(139,92,246,0.35)')
    px(ctx, 0, S - 2, S, 2, 'rgba(139,92,246,0.35)')
    px(ctx, 4, 15, 9, 2, 'rgba(6,182,212,0.55)')
    px(ctx, 19, 15, 9, 2, 'rgba(6,182,212,0.55)')

    // 1: WALK (sidewalk cyber grid)
    let ox = S * 1
    px(ctx, ox, 0, S, S, '#1b1c2c')
    px(ctx, ox, 0, S, 1, '#292b44')
    px(ctx, ox, 0, 1, S, '#292b44')
    px(ctx, ox + 15, 15, 2, 2, '#343657')

    // 2: WALL (cyber skyscraper rooftop with glowing neon trim)
    ox = S * 2
    px(ctx, ox, 0, S, S, '#0f1021')
    px(ctx, ox + 2, 2, S - 4, S - 4, '#1b1d36')
    px(ctx, ox + 5, 5, 6, 4, '#06B6D4')
    px(ctx, ox + 14, 5, 6, 4, '#8B5CF6')
    px(ctx, ox + 23, 5, 4, 4, '#EC4899')
    px(ctx, ox + 5, 13, 22, 10, '#121329')
    px(ctx, ox, S - 3, S, 3, 'rgba(236,72,153,0.45)')

    // 3: GRASS (bioluminescent cyber-flora encounter turf)
    ox = S * 3
    px(ctx, ox, 0, S, S, '#0a291b')
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        px(ctx, ox + c * 8 + 2, r * 8 + 2, 2, 5, '#10B981')
        px(ctx, ox + c * 8 + 5, r * 8 + 3, 1, 4, '#34D399')
      }
    }

    // 4: WATER (deep harbor with neon cyan wave streaks)
    ox = S * 4
    px(ctx, ox, 0, S, S, '#07172b')
    px(ctx, ox + 3, 7, 10, 2, 'rgba(6,182,212,0.45)')
    px(ctx, ox + 18, 14, 11, 2, 'rgba(59,130,246,0.55)')
    px(ctx, ox + 6, 23, 14, 2, 'rgba(6,182,212,0.38)')

    // 5: PLAZA (hex cyber-plaza tile)
    ox = S * 5
    px(ctx, ox, 0, S, S, '#1f1d38')
    px(ctx, ox + 2, 2, S - 4, S - 4, '#252347')
    px(ctx, ox + 8, 8, 16, 16, 'rgba(139,92,246,0.22)')
    px(ctx, ox + 13, 13, 6, 6, 'rgba(6,182,212,0.4)')

    // 6: CROSSWALK (neon zebra crossing)
    ox = S * 6
    px(ctx, ox, 0, S, S, '#131322')
    for (let y = 3; y < 29; y += 7) {
      px(ctx, ox + 3, y, S - 6, 4, 'rgba(226,232,240,0.68)')
    }

    // 7: BOSS_PAD (Syndicate arena sigil)
    ox = S * 7
    px(ctx, ox, 0, S, S, '#1d0d24')
    px(ctx, ox + 2, 2, S - 4, S - 4, '#361347')
    px(ctx, ox + 4, 4, S - 8, S - 8, '#EC4899')
    px(ctx, ox + 7, 7, S - 14, S - 14, '#1b0b22')
    px(ctx, ox + 12, 12, 8, 8, '#FACC15')

    // 8: SAND (sun-warmed shore with shell sparkle)
    ox = S * 8
    px(ctx, ox, 0, S, S, '#c9a86a')
    px(ctx, ox + 3, 5, 3, 2, '#e6cc8f')
    px(ctx, ox + 14, 11, 4, 2, '#b8935a')
    px(ctx, ox + 24, 6, 2, 2, '#f4e3bb')
    px(ctx, ox + 8, 21, 4, 2, '#e6cc8f')
    px(ctx, ox + 20, 25, 3, 2, '#f4e3bb')
    px(ctx, ox + 27, 18, 2, 2, '#b8935a')

    // 9: JUNGLE (deep canopy floor, layered fronds, one glow bloom)
    ox = S * 9
    px(ctx, ox, 0, S, S, '#062e16')
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        px(ctx, ox + c * 8 + 1, r * 8 + 1, 6, 3, '#0d5c2a')
        px(ctx, ox + c * 8 + 3, r * 8 + 5, 2, 3, '#16a34a')
      }
    }
    px(ctx, ox + 13, 13, 3, 3, '#f0abfc')
    px(ctx, ox + 24, 22, 2, 2, '#67e8f9')
  })
}

function drawPlayerSprites(scene) {
  const dirs = [
    { key: 'player', dir: 'down' },
    { key: 'player_down', dir: 'down' },
    { key: 'player_up', dir: 'up' },
    { key: 'player_left', dir: 'left' },
    { key: 'player_right', dir: 'right' },
  ]
  for (const { key, dir } of dirs) {
    makeCanvas(scene, key, 32, 32, (ctx) => {
      // Drop shadow
      px(ctx, 8, 27, 16, 4, 'rgba(0,0,0,0.45)')
      // Trenchcoat / body
      px(ctx, 8, 13, 16, 13, '#1e1b4b')
      px(ctx, 10, 14, 12, 11, '#312e81')
      // Neon collar/trim
      px(ctx, 9, 13, 14, 2, '#06B6D4')
      // Legs
      px(ctx, 10, 25, 4, 5, '#0f172a')
      px(ctx, 18, 25, 4, 5, '#0f172a')
      // Head
      px(ctx, 10, 3, 12, 10, '#e2e8f0')
      px(ctx, 10, 2, 12, 4, '#0f172a') // cyber hair
      // Glowing visor by facing dir
      if (dir === 'down') {
        px(ctx, 11, 7, 10, 3, '#06B6D4')
        px(ctx, 12, 8, 8, 1, '#ffffff')
      } else if (dir === 'up') {
        px(ctx, 10, 3, 12, 9, '#0f172a')
        px(ctx, 12, 16, 8, 2, '#EC4899')
      } else if (dir === 'left') {
        px(ctx, 9, 7, 6, 3, '#06B6D4')
      } else if (dir === 'right') {
        px(ctx, 17, 7, 6, 3, '#06B6D4')
      }
    })
  }
}

function drawVehicles(scene) {
  const specs = [
    { key: 'car_cruiser',  primary: '#06B6D4', accent: '#8B5CF6', type: 'sports' },
    { key: 'car_muscle',   primary: '#F97316', accent: '#FACC15', type: 'muscle' },
    { key: 'car_bike',     primary: '#EC4899', accent: '#06B6D4', type: 'bike' },
    { key: 'car_enforcer', primary: '#1e293b', accent: '#ffffff', type: 'enforcer' },
    { key: 'car_truck',    primary: '#475569', accent: '#10B981', type: 'truck' },
  ]
  for (const v of specs) {
    makeCanvas(scene, v.key, 48, 28, (ctx) => {
      if (v.type === 'bike') {
        px(ctx, 8, 10, 32, 8, '#0f172a')
        px(ctx, 12, 9, 22, 10, v.primary)
        px(ctx, 20, 11, 8, 6, '#e2e8f0')
        px(ctx, 36, 11, 4, 6, '#FACC15')
        px(ctx, 8, 11, 3, 6, '#EF4444')
        return
      }
      // Tires
      px(ctx, 8, 1, 9, 4, '#09090b')
      px(ctx, 31, 1, 9, 4, '#09090b')
      px(ctx, 8, 23, 9, 4, '#09090b')
      px(ctx, 31, 23, 9, 4, '#09090b')
      // Chassis facing right
      px(ctx, 3, 4, 42, 20, shadeHex(parseInt(v.primary.slice(1), 16), 0.7))
      px(ctx, 5, 5, 38, 18, v.primary)
      // Hood / stripe
      px(ctx, 28, 12, 14, 4, v.accent)
      // Windshield + cabin
      px(ctx, 15, 7, 15, 14, '#0f172a')
      px(ctx, 24, 8, 5, 12, '#38BDF8')
      // Headlights + taillights
      px(ctx, 43, 6, 3, 4, '#FEF08A')
      px(ctx, 43, 18, 3, 4, '#FEF08A')
      px(ctx, 2, 6, 2, 4, '#EF4444')
      px(ctx, 2, 18, 2, 4, '#EF4444')
      // Enforcer lightbar
      if (v.type === 'enforcer') {
        px(ctx, 19, 6, 4, 8, '#EF4444')
        px(ctx, 19, 14, 4, 8, '#3B82F6')
      }
    })
  }
}

function drawPropsAndNPCs(scene) {
  const npcs = [
    { key: 'npc_prof',   coat: '#06B6D4', hair: '#e2e8f0' },
    { key: 'npc_hacker', coat: '#8B5CF6', hair: '#EC4899' },
    { key: 'npc_ranger', coat: '#10B981', hair: '#FACC15' },
    { key: 'npc_boss',   coat: '#EF4444', hair: '#FACC15' },
  ]
  for (const n of npcs) {
    makeCanvas(scene, n.key, 32, 32, (ctx) => {
      px(ctx, 8, 27, 16, 4, 'rgba(0,0,0,0.45)')
      px(ctx, 8, 13, 16, 14, n.coat)
      px(ctx, 10, 4, 12, 9, '#f1f5f9')
      px(ctx, 9, 2, 14, 4, n.hair)
      px(ctx, 11, 7, 4, 2, '#0f172a')
      px(ctx, 17, 7, 4, 2, '#0f172a')
    })
  }

  // Medi-Bay
  makeCanvas(scene, 'prop_medibay', 48, 48, (ctx) => {
    px(ctx, 4, 4, 40, 40, '#0f172a')
    px(ctx, 6, 6, 36, 36, '#134e4a')
    px(ctx, 20, 12, 8, 24, '#10B981')
    px(ctx, 12, 20, 24, 8, '#10B981')
  })

  // CyberMart Shop
  makeCanvas(scene, 'prop_shop', 48, 48, (ctx) => {
    px(ctx, 4, 4, 40, 40, '#1e1b4b')
    px(ctx, 6, 6, 36, 12, '#06B6D4')
    px(ctx, 10, 22, 28, 18, '#0f172a')
    px(ctx, 16, 26, 16, 10, '#FACC15')
  })

  // Fusion Lab Pad
  makeCanvas(scene, 'prop_fusion', 48, 48, (ctx) => {
    px(ctx, 4, 4, 40, 40, '#1e1033')
    px(ctx, 8, 8, 32, 32, '#8B5CF6')
    px(ctx, 12, 12, 24, 24, '#0f172a')
    px(ctx, 18, 18, 12, 12, '#EC4899')
  })

  // Pay 'n' Spray Garage
  makeCanvas(scene, 'prop_paynspray', 56, 48, (ctx) => {
    px(ctx, 2, 4, 52, 40, '#27272a')
    px(ctx, 6, 6, 44, 10, '#F97316')
    px(ctx, 10, 18, 36, 24, '#09090b')
    px(ctx, 16, 24, 24, 6, '#FACC15')
  })

  // Cache chests
  makeCanvas(scene, 'prop_chest', 28, 28, (ctx) => {
    px(ctx, 3, 6, 22, 16, '#854d0e')
    px(ctx, 3, 6, 22, 5, '#FACC15')
    px(ctx, 12, 11, 4, 6, '#06B6D4')
  })
  makeCanvas(scene, 'prop_chest_open', 28, 28, (ctx) => {
    px(ctx, 3, 10, 22, 12, '#3f3f46')
    px(ctx, 3, 6, 22, 4, '#52525b')
  })

  // Capture Cube projectile icon
  makeCanvas(scene, 'item_datacube', 24, 24, (ctx) => {
    px(ctx, 4, 4, 16, 16, '#06B6D4')
    px(ctx, 6, 6, 12, 12, '#0f172a')
    px(ctx, 9, 9, 6, 6, '#EC4899')
  })
}

function drawParticles(scene) {
  makeCanvas(scene, 'part_spark', 6, 6, (ctx) => {
    px(ctx, 1, 1, 4, 4, '#ffffff')
    px(ctx, 0, 2, 6, 2, '#06B6D4')
  })
  makeCanvas(scene, 'part_glow', 16, 16, (ctx) => {
    const grad = ctx.createRadialGradient(8, 8, 1, 8, 8, 8)
    grad.addColorStop(0, 'rgba(255,255,255,0.9)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 16, 16)
  })
  makeCanvas(scene, 'part_rain', 2, 12, (ctx) => {
    px(ctx, 0, 0, 2, 12, 'rgba(56,189,248,0.45)')
  })
}

function renderCreatureCanvas(ctx, headSpecies, bodySpecies, isFusion) {
  const cMain = hexCss(headSpecies.color)
  const cDark = shadeHex(headSpecies.color, 0.58)
  const cBright = shadeHex(headSpecies.color, 1.32)
  const cSec = hexCss(bodySpecies.secondaryColor || bodySpecies.color)
  const cBody = isFusion ? hexCss(bodySpecies.color) : cMain
  const cBodyDark = isFusion ? shadeHex(bodySpecies.color, 0.58) : cDark

  // Subtle floor shadow
  px(ctx, 16, 54, 32, 6, 'rgba(0,0,0,0.4)')

  // Dual-type aura ring for fusions
  if (isFusion) {
    px(ctx, 10, 52, 44, 3, cMain)
    px(ctx, 14, 55, 36, 2, cSec)
  }

  // Body chassis (lower 64x64: y 26..54)
  const body = bodySpecies.bodyStyle || 'biped'
  if (body === 'biped') {
    px(ctx, 20, 28, 24, 18, cBody)
    px(ctx, 16, 30, 6, 14, cBodyDark) // left arm
    px(ctx, 42, 30, 6, 14, cBodyDark) // right arm
    px(ctx, 21, 46, 8, 9, cBodyDark)  // left leg
    px(ctx, 35, 46, 8, 9, cBodyDark)  // right leg
    px(ctx, 24, 32, 16, 8, cSec)
  } else if (body === 'beast') {
    px(ctx, 14, 32, 36, 16, cBody)
    px(ctx, 10, 34, 6, 6, cSec)       // tail
    px(ctx, 16, 46, 7, 9, cBodyDark)
    px(ctx, 27, 46, 7, 9, cBodyDark)
    px(ctx, 39, 46, 7, 9, cBodyDark)
    px(ctx, 20, 34, 24, 4, cSec)
  } else if (body === 'wraith') {
    px(ctx, 18, 28, 28, 18, cBody)
    px(ctx, 14, 40, 10, 12, cBodyDark)
    px(ctx, 26, 44, 12, 10, cSec)
    px(ctx, 40, 38, 10, 13, cBodyDark)
    px(ctx, 22, 32, 20, 6, cSec)
  } else if (body === 'bot') {
    px(ctx, 18, 28, 28, 20, cBody)
    px(ctx, 12, 31, 6, 10, cSec)
    px(ctx, 46, 31, 6, 10, cSec)
    px(ctx, 22, 48, 20, 6, '#334155') // hover pad
    px(ctx, 24, 33, 16, 10, cBodyDark)
  } else if (body === 'serpent') {
    px(ctx, 22, 26, 20, 14, cBody)
    px(ctx, 16, 38, 28, 10, cBodyDark)
    px(ctx, 12, 46, 38, 8, cBody)
    px(ctx, 46, 42, 8, 8, cSec)       // tail fin
  } else {
    // golem
    px(ctx, 14, 26, 36, 22, cBody)
    px(ctx, 10, 28, 8, 18, cBodyDark)
    px(ctx, 46, 28, 8, 18, cBodyDark)
    px(ctx, 18, 48, 10, 8, cBodyDark)
    px(ctx, 36, 48, 10, 8, cBodyDark)
    px(ctx, 22, 32, 20, 10, cSec)
  }

  // Head / crown silhouette (y 8..30)
  const head = headSpecies.headStyle || 'visor'
  px(ctx, 20, 12, 24, 18, cMain)
  px(ctx, 22, 13, 10, 4, cBright) // highlight

  if (head === 'horns') {
    px(ctx, 16, 5, 5, 10, cSec)
    px(ctx, 43, 5, 5, 10, cSec)
    px(ctx, 14, 3, 4, 4, '#ffffff')
    px(ctx, 46, 3, 4, 4, '#ffffff')
  } else if (head === 'visor') {
    px(ctx, 19, 17, 26, 6, '#0f172a')
    px(ctx, 21, 18, 22, 4, cSec)
    px(ctx, 23, 19, 8, 2, '#ffffff')
  } else if (head === 'hood') {
    px(ctx, 17, 9, 30, 14, cDark)
    px(ctx, 20, 16, 24, 12, '#09090b')
    px(ctx, 24, 19, 5, 4, cSec)
    px(ctx, 35, 19, 5, 4, cSec)
  } else if (head === 'leaf') {
    px(ctx, 28, 3, 8, 10, '#34D399')
    px(ctx, 20, 6, 10, 6, '#10B981')
    px(ctx, 34, 6, 10, 6, '#10B981')
  } else if (head === 'fin') {
    px(ctx, 28, 3, 8, 11, cSec)
    px(ctx, 14, 15, 6, 10, cSec)
    px(ctx, 44, 15, 6, 10, cSec)
  } else if (head === 'mecha') {
    px(ctx, 18, 10, 28, 20, '#94A3B8')
    px(ctx, 22, 6, 4, 6, cMain)
    px(ctx, 38, 6, 4, 6, cMain)
    px(ctx, 22, 16, 20, 5, cMain)
  } else if (head === 'crown') {
    px(ctx, 20, 6, 4, 7, '#FACC15')
    px(ctx, 30, 4, 4, 9, '#FACC15')
    px(ctx, 40, 6, 4, 7, '#FACC15')
  } else if (head === 'fang') {
    px(ctx, 22, 26, 4, 5, '#ffffff')
    px(ctx, 38, 26, 4, 5, '#ffffff')
  }

  // Standard eyes unless visor/hood already rendered custom eyes
  if (head !== 'visor' && head !== 'hood') {
    px(ctx, 24, 17, 5, 5, '#ffffff')
    px(ctx, 35, 17, 5, 5, '#ffffff')
    px(ctx, 26, 18, 3, 3, '#0f172a')
    px(ctx, 37, 18, 3, 3, '#0f172a')
  }

  // Fusion reactor core badge
  if (isFusion) {
    px(ctx, 29, 34, 6, 6, '#ffffff')
    px(ctx, 30, 35, 4, 4, TYPE_COLORS[headSpecies.type]?.css || '#EC4899')
  }
}

const SpriteForge = {
  bakeAllAssets(scene) {
    drawTileset(scene)
    drawPlayerSprites(scene)
    drawVehicles(scene)
    drawPropsAndNPCs(scene)
    drawParticles(scene)

    for (const species of creaturesData) {
      makeCanvas(scene, `creature_${species.id}`, 64, 64, (ctx) => {
        renderCreatureCanvas(ctx, species, species, false)
      })
    }
  },

  ensureCreatureTexture(scene, creature) {
    if (!scene || !creature) return 'creature_1'
    const key = creature.spriteKey || `creature_${creature.speciesId || 1}`
    if (scene.textures.exists(key)) return key

    const headSpecies = creaturesData.find(c => c.id === (creature.headId || creature.speciesId)) || creaturesData[0]
    const bodySpecies = creaturesData.find(c => c.id === (creature.bodyId || creature.speciesId)) || headSpecies

    makeCanvas(scene, key, 64, 64, (ctx) => {
      renderCreatureCanvas(ctx, headSpecies, bodySpecies, Boolean(creature.isFusion))
    })
    return key
  },
}

export default SpriteForge
