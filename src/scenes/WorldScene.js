// ─────────────────────────────────────────────
// WorldScene.js — 96x104 Cyberpunk Megacity + Southern Wilds Open World
// GTA Vehicles, Traffic, Wanted Heat & NCPD Chases,
// 6 Wild Districts, 5 Syndicate Bosses, Shops, Medi-Bays & Caches.
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { TILE_SIZE, MAP_WIDTH, MAP_HEIGHT, TILES, ENCOUNTER_RATE, COLORS, GAME_WIDTH, GAME_HEIGHT } from '../config.js'
import Player from '../entities/Player.js'
import Vehicle from '../entities/Vehicle.js'
import Creature from '../entities/Creature.js'
import { fuseCreatures } from '../systems/FusionSystem.js'
import SaveManager from '../systems/SaveManager.js'
import SoundFX from '../systems/SoundFX.js'
import SpriteForge from '../systems/SpriteForge.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'
import AtmosphereSystem from '../systems/AtmosphereSystem.js'
import { FishingSystem } from '../systems/FishingSystem.js'
import { ActivitySystem, RACE_CHECKPOINTS } from '../systems/ActivitySystem.js'
import { SideMissionSystem, SIDE_MISSIONS } from '../systems/SideMissionSystem.js'
import { buildStaticBuildingColliders, resolveEntityCollisions, moveWithCollision } from '../systems/SolidCollision.js'
import { StartGuide } from '../systems/StartGuide.js'
import { ActionCombatSystem, ARPG_SKILLS, initEnemyCombatStats } from '../systems/ActionCombatSystem.js'
import GamepadManager, { GP } from '../systems/GamepadManager.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }
import { applySouthernWilds, SOUTHERN_DISTRICTS, SOUTHERN_ROAMING } from '../systems/PlanetBiomes.js'

function generateCityMap() {
  const map = Array.from({ length: MAP_HEIGHT }, () => Array(MAP_WIDTH).fill(TILES.WALK))

  const fill = (x, y, w, h, tile) => {
    for (let r = Math.max(0, y); r < Math.min(y + h, MAP_HEIGHT); r++) {
      for (let c = Math.max(0, x); c < Math.min(x + w, MAP_WIDTH); c++) {
        map[r][c] = tile
      }
    }
  }

  // Horizontal boulevards (3 tiles wide)
  for (const ry of [8, 22, 36, 52, 64]) {
    fill(0, ry, MAP_WIDTH, 3, TILES.ROAD)
  }
  // Vertical avenues (3 tiles wide)
  for (const rx of [8, 24, 42, 60, 78]) {
    fill(rx, 0, 3, MAP_HEIGHT, TILES.ROAD)
  }

  // Crosswalks at key intersections
  for (const rx of [8, 24, 42, 60, 78]) {
    for (const ry of [8, 22, 36, 52, 64]) {
      fill(rx - 1, ry, 1, 3, TILES.CROSSWALK)
      fill(rx + 3, ry, 1, 3, TILES.CROSSWALK)
    }
  }

  // Downtown Plaza + Lotus Koi Pond
  fill(12, 12, 10, 8, TILES.PLAZA)
  fill(12, 17, 4, 3, TILES.WATER)
  fill(16, 17, 1, 1, TILES.PLAZA)

  // Skyscrapers (WALL) in city blocks
  const buildings = [
    // Downtown perimeter
    [2, 2, 4, 4], [13, 2, 9, 4], [2, 13, 4, 7],
    // Rust Alleys (West-South)
    [2, 27, 4, 7], [13, 27, 4, 5], [19, 27, 3, 7],
    [2, 41, 4, 8], [13, 41, 5, 5], [19, 43, 3, 7],
    // Uptown / Cyber-Industrial (North-Center)
    [29, 2, 5, 4], [36, 2, 4, 4],
    [29, 12, 5, 4], [36, 12, 4, 6], [29, 17, 5, 3],
    // Central Towers
    [29, 26, 6, 4], [29, 30, 3, 4], [36, 26, 4, 7],
    [29, 41, 6, 5], [36, 41, 4, 7],
    // Industrial North-East
    [65, 2, 6, 4], [73, 2, 3, 5],
    [65, 12, 5, 4], [65, 17, 7, 3],
    // Southside Docks blocks
    [29, 57, 6, 5], [47, 57, 6, 5], [65, 57, 6, 5],
  ]
  for (const [bx, by, bw, bh] of buildings) fill(bx, by, bw, bh, TILES.WALL)

  // Neon Park (large grass arena center-east) + Arched Koi Pond
  fill(46, 11, 13, 10, TILES.GRASS)
  fill(52, 11, 1, 10, TILES.PLAZA)
  fill(46, 15, 13, 2, TILES.PLAZA)
  fill(53, 17, 5, 4, TILES.WATER)
  fill(55, 17, 1, 4, TILES.PLAZA)

  // Grass encounter zones per district
  fill(12, 33, 6, 2, TILES.GRASS)       // Rust Alleys pocket
  fill(12, 47, 6, 4, TILES.GRASS)       // Rust Alleys yard
  fill(46, 26, 12, 8, TILES.GRASS)      // Cyber-Industrial courtyard
  fill(46, 41, 12, 9, TILES.GRASS)      // Apex Spire approach
  fill(65, 26, 11, 9, TILES.GRASS)      // Waterfront north marsh
  fill(65, 41, 11, 9, TILES.GRASS)      // Waterfront south marsh
  fill(12, 56, 10, 6, TILES.GRASS)      // Southside turf

  // East Waterfront Harbor + Piers
  fill(84, 0, 12, MAP_HEIGHT, TILES.WATER)
  fill(82, 22, 6, 3, TILES.PLAZA) // North Pier
  fill(82, 36, 6, 3, TILES.PLAZA) // Mid Pier
  fill(82, 52, 6, 3, TILES.PLAZA) // Boss Nerissa Pier

  // The Southern Wilds: jungle, shores, the sea, and the Isle of Tides
  applySouthernWilds(fill)

  // 5 Boss Arenas (BOSS_PAD)
  map[28][39] = TILES.BOSS_PAD // Boss 1 Voltara (Cyber-Industrial border)
  map[45][6]  = TILES.BOSS_PAD // Boss 2 Kaelen (Rust Alleys)
  map[53][86] = TILES.BOSS_PAD // Boss 3 Nerissa (Waterfront Pier)
  map[12][52] = TILES.BOSS_PAD // Boss 4 Vex (Neon Park Dome)
  map[45][52] = TILES.BOSS_PAD // Boss 5 Architect Zero-One (Apex Spire)

  return map
}

const DISTRICTS = [
  { name: 'Downtown Core',    x: 0,  y: 0,  w: 28, h: 24, pool: [1, 4, 5],       minLv: 3,  maxLv: 6 },
  { name: 'Neon Park',        x: 44, y: 10, w: 18, h: 14, pool: [4, 1, 5, 10],   minLv: 4,  maxLv: 8 },
  { name: 'The Rust Alleys',  x: 0,  y: 24, w: 28, h: 48, pool: [2, 3, 7, 9],    minLv: 6,  maxLv: 11 },
  { name: 'Synth Waterfront', x: 62, y: 0,  w: 34, h: 72, pool: [5, 11, 6, 1],   minLv: 9,  maxLv: 14 },
  { name: 'Cyber-Industrial', x: 28, y: 0,  w: 34, h: 38, pool: [6, 8, 12, 13, 14], minLv: 12, maxLv: 18 },
  { name: 'Apex Spire',       x: 28, y: 38, w: 34, h: 34, pool: [13, 14, 15, 16],   minLv: 16, maxLv: 23 },
  ...SOUTHERN_DISTRICTS,
]

const BOSSES = [
  { id: 'voltara', name: 'Boss Voltara', tx: 39, ty: 28, badge: 'Surge Badge', reward: 400, team: [[7, 10], [6, 11]] },
  { id: 'kaelen',  name: 'Boss Kaelen',  tx: 6,  ty: 45, badge: 'Cinder Badge', reward: 600, team: [[8, 13], [2, 14, 3]] }, // [speciesA, lv, fuseWithB]
  { id: 'nerissa', name: 'Boss Nerissa', tx: 86, ty: 53, badge: 'Tide Badge', reward: 800, team: [[11, 16], [5, 17, 10]] },
  { id: 'vex',     name: 'Boss Vex',     tx: 52, ty: 12, badge: 'Bio Badge', reward: 1000, team: [[4, 19, 12], [9, 20, 13]] },
  { id: 'zeroone', name: 'Architect Zero-One', tx: 52, ty: 45, badge: 'Apex Crown', reward: 2500, team: [[13, 23, 14], [15, 24, 16], [16, 26]] },
]

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super('WorldScene')
  }

  init(data = {}) {
    this.launchData = data
    this.currentZone = ''
    this.lastGrassTile = null
    this.dialogueActive = false
    this.modalOpen = false
    this.wantedStars = 0
    this.heatCooldown = 0
    this.enforcerBattleCooldown = 0
    this.activeVehicle = null
    this.vehicles = []
    this.enforcers = []
    this.pedestrians = []
    this.wildCreatures = []
    this.wildEncounterCooldown = 0
    this.interactables = []
    this.landmarks3D = []
    this.chests3D = []
    this.npcs3D = []
    this.projectedLabels = []
    this.playerHeading = Math.PI / 2
    this.badges = []
    this.lootedChests = []
    this.defeatedBosses = []
    this.cyberdex = { seen: [], caught: [], fusionsCreated: 0 }
    this.playtime = 0
    this.respawnX = 16 * TILE_SIZE + 16
    this.respawnY = 16 * TILE_SIZE + 16
    this.atmosphere = new AtmosphereSystem({ startHour: 17.55, weatherIndex: 1 })
    this.currentAtmo = this.atmosphere.getState()
    this.fishingSystem = new FishingSystem()
    this.activitySystem = new ActivitySystem()
    this.sideMissionSystem = new SideMissionSystem()
    this.solidBoxes = buildStaticBuildingColliders(TILE_SIZE)
    this.startGuide = null
    this.guideTargets = null
    this.guideAnchor = null
    this.guideDummy = null
    this.guideCacheId = null
    this.guideMarker2D = null
    this.guideDummySprite2D = null
    this._isNewGame = false
    this.combat = new ActionCombatSystem()
    this.bossCombatEntities = []
    this._lastHudStamp = ''
    this._lastTelemetryTime = 0
  }

  async create() {
    SoundFX.unlock()
    SoundFX.playMusic('world')

    const has3D = CyberRenderer3D.isReady()
    this.cameras.main.setBackgroundColor(has3D ? 'rgba(0,0,0,0)' : COLORS.darkBg)

    this.mapData = generateCityMap()
    const tilemap = this.make.tilemap({ data: this.mapData, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE })
    const tileset = tilemap.addTilesetImage('tiles', 'city_tileset', TILE_SIZE, TILE_SIZE)
    this.worldLayer = tilemap.createLayer(0, tileset, 0, 0)
    this.worldLayer.setCollision([TILES.WALL, TILES.WATER])
    if (has3D) {
      this.worldLayer.setVisible(false)
      CyberRenderer3D.buildWorld(this.mapData)
    }

    this.physics.world.setBounds(0, 0, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE)
    this.cameras.main.setBounds(0, 0, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE)

    if (!has3D) this._placeNeonGlows()

    // Physical Building Colliders (Medi-Bays, CyberMarts, Fusion Labs, Kiosks, Pillars, Sakura Trunks)
    this.solidObstacles = this.physics.add.staticGroup()
    for (const b of this.solidBoxes) {
      const rect = this.add.rectangle(b.cx, b.cy, b.hw * 2, b.hh * 2, 0x000000, 0)
      this.physics.add.existing(rect, true)
      this.solidObstacles.add(rect)
    }

    // Player setup. The player is kinematic: WorldScene integrates the
    // displacement from Player.update() through moveWithCollision, so no
    // arcade colliders are registered for the player — arcade separation
    // would fight the axis-separated wall slide.
    this.player = new Player(this, this.respawnX, this.respawnY)
    if (has3D) this.player.setVisible(false)
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1)

    // Initialize save or new starter
    if (this.launchData.loadSave) {
      const loaded = await SaveManager.loadGame()
      if (loaded && loaded.party?.length) {
        this.player.setPosition(loaded.player.x, loaded.player.y)
        this.player.credits = loaded.player.credits ?? 200
        this.respawnX = loaded.player.respawnX ?? this.respawnX
        this.respawnY = loaded.player.respawnY ?? this.respawnY
        this.playtime = loaded.player.playtime ?? 0
        this.player.party = loaded.party
        this.player.box = loaded.box || []
        this.badges = loaded.badges || []
        this.lootedChests = loaded.lootedChests || []
        this.defeatedBosses = loaded.defeatedBosses || []
        this.cyberdex = loaded.cyberdex || { seen: [], caught: [], fusionsCreated: 0 }
        this.player.inventory = {}
        for (const item of loaded.inventory || []) {
          this.player.inventory[item.id] = item.quantity
        }
        if (typeof loaded.player.timeOfDay === 'number') {
          this.atmosphere.timeOfDay = loaded.player.timeOfDay
        }
        if (loaded.player.weatherName) {
          this.atmosphere.setWeather(loaded.player.weatherName)
        }
        if (loaded.fishLog) {
          this.fishingSystem = new FishingSystem(loaded.fishLog)
        }
        if (loaded.activities) {
          this.activitySystem = new ActivitySystem(loaded.activities)
        }
        if (loaded.sideMissions) {
          this.sideMissionSystem = new SideMissionSystem(loaded.sideMissions)
        }
        this.currentAtmo = this.atmosphere.getState()
      } else {
        this._initNewStarter()
      }
    } else {
      this._initNewStarter()
    }

    // Entities & Props
    this._createVehicles()
    this._createLandmarks()
    this._createChests()
    this._createNPCsAndBosses()
    this._createPedestrians()
    this._createWildCreatures()

    // Starting guide: offered to brand-new games only (never on Continue)
    if (this._isNewGame) this._beginStartGuide()

    // Particles
    this.exhaustParticles = this.add.particles(0, 0, 'part_spark', {
      speed: { min: 20, max: 70 },
      lifespan: 260,
      scale: { start: 1.0, end: 0 },
      emitting: false,
    }).setDepth(5)

    // Keys
    this.eKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E)
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
    this.shiftKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT)
    this.fKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F)
    this.cKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C)
    this.kKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K)
    this.mKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M)
    this.vKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.V)
    this.tKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T)
    this.bKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.B)
    this.qKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q)
    this.rKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R)
    this.escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)

    // Reliable direct keydown triggers for single-press actions (works seamlessly in keyboard + automated play)
    this.input.keyboard.on('keydown-V', () => {
      if (!this.dialogueActive && !this.modalOpen) this.cycleCamera()
    })
    this.input.keyboard.on('keydown-T', () => {
      if (!this.dialogueActive && !this.modalOpen) this.advanceTime(3)
    })
    this.input.keyboard.on('keydown-B', () => {
      if (!this.dialogueActive && !this.modalOpen) this.cycleWeather()
    })
    this.input.keyboard.on('keydown-G', () => {
      if (!this.dialogueActive && !this.modalOpen) this.tryFish()
    })
    this.input.keyboard.on('keydown-J', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.fishingSystem.isActive()) this.openJournal()
    })
    this.input.keyboard.on('keydown-X', () => {
      if (!this.dialogueActive && !this.modalOpen) this.triggerScanner()
    })
    this.input.mouse?.disableContextMenu?.()
    this.input.keyboard.on('keydown-SPACE', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle && !this.fishingSystem.isActive()) {
        this.performArpgSlash()
      }
    })
    this.input.keyboard.on('keydown-TAB', (evt) => {
      evt?.preventDefault?.()
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle) this.toggleArpgLock()
    })
    this.input.keyboard.on('keydown-ONE', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle) this.castArpgSkill(0)
    })
    this.input.keyboard.on('keydown-TWO', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle) this.castArpgSkill(1)
    })
    this.input.keyboard.on('keydown-THREE', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle) this.castArpgSkill(2)
    })
    this.input.keyboard.on('keydown-FOUR', () => {
      if (!this.dialogueActive && !this.modalOpen && !this.activeVehicle) this.castArpgSkill(3)
    })
    this.input.keyboard.on('keydown-H', () => {
      if (!this.dialogueActive && !this.modalOpen) this.useArpgPotion()
    })
    this.input.on('pointerdown', (ptr) => {
      if (this.dialogueActive || this.modalOpen || this.activeVehicle || this.fishingSystem.isActive()) return
      if (ptr.rightButtonDown?.()) {
        this.toggleArpgLock()
        return
      }
      const inPlayfield = ptr.x > 40 && ptr.y > 106 && ptr.y < GAME_HEIGHT - 86 && !(ptr.x > GAME_WIDTH - 196 && ptr.y < 224)
      if (ptr.leftButtonDown?.() && inPlayfield) {
        this.performArpgSlash()
      }
    })
    this.input.keyboard.on('keydown-BACKSPACE', () => {
      if (this.fishingSystem.isActive()) {
        this.fishingSystem.cancel()
        this.events.emit('fishing-update', null)
      } else if (this.activitySystem.raceActive) {
        this.activitySystem.cancelRace()
        this._toast('Street Race cancelled.', '#94A3B8')
      }
    })

    // Mouse drag orbit & wheel zoom for 3D camera
    this.input.on('pointermove', (ptr) => {
      if (ptr.isDown && !this.dialogueActive && !this.modalOpen && CyberRenderer3D.isReady()) {
        const dx = ptr.x - ptr.prevPosition.x
        if (Math.abs(dx) > 0.2) CyberRenderer3D.adjustCameraYaw(dx * 0.0065)
      }
    })
    this.input.on('wheel', (_ptr, _go, _dx, dy) => {
      if (!this.dialogueActive && !this.modalOpen && CyberRenderer3D.isReady()) {
        CyberRenderer3D.adjustCameraZoom(dy > 0 ? 0.1 : -0.1)
      }
    })

    // Cross-scene handlers
    this._onBattleEnd = (data) => this._handleBattleEnd(data)
    this._onModalClosed = () => {
      this.modalOpen = false
      this._escIgnoreUntil = this.time.now + 350
      this.escKey?.reset()
    }
    this.events.on('battle-end', this._onBattleEnd)
    this.events.on('modal-closed', this._onModalClosed)

    this.events.once('shutdown', () => {
      SoundFX.setRainAmbience(0)
      SoundFX.stopMusic()
      this.events.off('battle-end', this._onBattleEnd)
      this.events.off('modal-closed', this._onModalClosed)
      this.scene.stop('UIScene')
    })

    // Launch HUD after world objects exist, then sync
    this.scene.launch('UIScene', { worldScene: this })
    this.time.delayedCall(50, () => {
      this._detectZone()
      this._emitState()
      this._emitGuideUpdate()
      this.events.emit('party-update', this.player.party)
    })
  }

  _initNewStarter() {
    this._isNewGame = true
    if (this.launchData.isSurpriseFusion) {
      const spA = creaturesData.find(c => c.id === 1)
      const spB = creaturesData.find(c => c.id === 2)
      const proto = fuseCreatures(new Creature(spA, 5), new Creature(spB, 5))
      this.player.addCreature(proto)
      this.cyberdex.seen.push(1, 2)
      this.cyberdex.caught.push(1, 2)
      this.cyberdex.fusionsCreated = 1
    } else {
      const id = this.launchData.starterId || 1
      const sp = creaturesData.find(c => c.id === id) || creaturesData[0]
      this.player.addCreature(new Creature(sp, 5))
      this.cyberdex.seen.push(sp.id)
      this.cyberdex.caught.push(sp.id)
    }

    this.player.credits = 250
    this.player.addItem(1, 6) // 6 Data Cubes
    this.player.addItem(2, 1) // 1 Hyper Cube
    this.player.addItem(4, 3) // 3 Nano Patches
    this.player.addItem(7, 1) // 1 Surge Cell
  }

  // ── Starting guide (new game only) ─────────────────────────────
  // One offered step at a time in the spawn plaza: walk to the light,
  // slash a dummy that cannot fight back, pick up a cache. Esc or
  // walking away from the plaza ends it at once; while it runs, the
  // combat invulnerability timer is held so nothing can hurt the player.
  _beginStartGuide() {
    this.startGuide = new StartGuide()
    this.startGuide.begin()
    this.guideAnchor = { x: this.player.x, y: this.player.y }
    this.guideTargets = {
      walk: { x: 15 * TILE_SIZE + 16, y: 11 * TILE_SIZE + 16 },
      slash: { x: 19 * TILE_SIZE + 16, y: 12 * TILE_SIZE + 16 },
      pickup: { x: 13 * TILE_SIZE + 16, y: 14 * TILE_SIZE + 16 },
    }
    if (!CyberRenderer3D.isReady()) {
      this.guideMarker2D = this.add.circle(this.guideTargets.walk.x, this.guideTargets.walk.y, 13, 0xfacc15, 0.55)
        .setStrokeStyle(2, 0xfacc15, 0.95).setDepth(6)
      this.tweens.add({ targets: this.guideMarker2D, scale: 1.35, alpha: 0.3, duration: 620, yoyo: true, repeat: -1 })
    }
    this._emitGuideUpdate()
  }

  guideTargetPos() {
    if (!this.startGuide?.active || !this.guideTargets) return null
    return this.guideTargets[this.startGuide.step.id] || null
  }

  _guideBeacon() {
    const t = this.guideTargetPos()
    return t ? { x: t.x, y: t.y, color: '#facc15' } : null
  }

  guideSnapshot() {
    if (!this.startGuide?.active) return null
    const s = this.startGuide.step
    return { step: s.id, objective: s.objective, hint: s.hint }
  }

  _emitGuideUpdate() {
    this.events.emit('guide-update', this.guideSnapshot())
  }

  _spawnGuideDummy() {
    const sp = creaturesData.find((c) => c.id === 1) || creaturesData[0]
    const c = new Creature(sp, 3)
    SpriteForge.ensureCreatureTexture(this, c)
    const t = this.guideTargets.slash
    const dummy = initEnemyCombatStats({
      id: 'training_dummy', speciesId: sp.id, name: 'Training Dummy', type: sp.type,
      level: 3, spriteKey: c.spriteKey, x: t.x, y: t.y, homeX: t.x, homeY: t.y,
      heading: Math.PI / 2, phase: 0, timer: 999, isAlpha: false,
    })
    // Soft target: two or three slashes end it, and it can never fight back —
    // state 'dummy' is ignored by the wander loop and the combat AI alike.
    dummy.maxHp = 40
    dummy.hp = 40
    dummy.atk = 0
    dummy.state = 'dummy'
    dummy.isTrainingDummy = true
    this.guideDummy = dummy
    this.wildCreatures.push(dummy)
    if (!CyberRenderer3D.isReady()) {
      this.guideDummySprite2D = this.add.image(t.x, t.y, c.spriteKey).setDepth(6)
    }
  }

  _dropGuideCache() {
    const t = this.guideTargets.pickup
    this.guideCacheId = 'guide_cache'
    this.combat.lootDrops.push({
      id: this.guideCacheId, x: t.x, y: t.y, kind: 'cache', itemId: 1, amount: 1, color: '#34d399', age: 0,
    })
  }

  _advanceGuide(event) {
    if (!this.startGuide?.advance(event)) return
    SoundFX.playSfx('checkpoint')
    if (this.startGuide.finished) {
      this._clearGuideEntities()
      this._toast('Guide complete. Neo-Veridia is yours.', '#34D399')
    } else if (this.startGuide.step.id === 'slash') {
      this._spawnGuideDummy()
      this._toast('Slash the training dummy. It cannot hurt you.', '#FACC15')
    } else if (this.startGuide.step.id === 'pickup') {
      this._dropGuideCache()
      this._toast('Pick up the glowing cache.', '#FACC15')
    }
    if (this.guideMarker2D) {
      const t = this.guideTargetPos()
      if (t) this.guideMarker2D.setPosition(t.x, t.y)
    }
    this._emitGuideUpdate()
  }

  _endStartGuide(skipped) {
    if (!this.startGuide?.skip()) return
    this._clearGuideEntities()
    if (skipped) this._toast('Guide off. The city is yours.', '#94A3B8')
    this._emitGuideUpdate()
  }

  _clearGuideEntities() {
    if (this.guideDummy) {
      this.wildCreatures = this.wildCreatures.filter((w) => w !== this.guideDummy)
      this.guideDummy = null
    }
    if (this.guideCacheId) {
      this.combat.lootDrops = this.combat.lootDrops.filter((l) => l.id !== this.guideCacheId)
      this.guideCacheId = null
    }
    if (this.guideDummySprite2D) { this.guideDummySprite2D.destroy(); this.guideDummySprite2D = null }
    if (this.guideMarker2D) { this.guideMarker2D.destroy(); this.guideMarker2D = null }
  }

  _updateStartGuide() {
    const g = this.startGuide
    if (!g?.active) return
    const px = this.player.x
    const py = this.player.y
    // Walking away from the plaza ends the guidance at once — an offer, not a cage.
    if (Math.hypot(px - this.guideAnchor.x, py - this.guideAnchor.y) > 11 * TILE_SIZE) {
      this._endStartGuide(true)
      return
    }
    const stepId = g.step.id
    if (stepId === 'walk') {
      const t = this.guideTargets.walk
      if (Math.hypot(px - t.x, py - t.y) <= 26) this._advanceGuide('reach')
    } else if (stepId === 'slash') {
      if (this.guideDummy && this.guideDummy.alive === false) this._advanceGuide('slash')
    } else if (stepId === 'pickup') {
      if (this.guideCacheId && !this.combat.lootDrops.some((l) => l.id === this.guideCacheId)) {
        this._advanceGuide('pickup')
      }
    }
  }

  _placeNeonGlows() {
    const neonColors = [0x8B5CF6, 0x06B6D4, 0xEC4899, 0xF97316, 0x10B981]
    for (let y = 1; y < MAP_HEIGHT - 1; y++) {
      for (let x = 1; x < MAP_WIDTH - 1; x++) {
        if (this.mapData[y][x] === TILES.WALL && (x * 7 + y * 13) % 11 === 0) {
          const col = neonColors[(x + y) % neonColors.length]
          this.add.rectangle(x * TILE_SIZE + 16, y * TILE_SIZE + 16, 48, 48, col, 0.08)
            .setBlendMode(Phaser.BlendModes.ADD)
        }
      }
    }
  }

  _createVehicles() {
    this.vehiclesGroup = this.physics.add.group()
    const spawns = [
      // Parked Player Rides across Districts
      { tx: 14, ty: 10, key: 'car_cruiser', mode: 'parked', angle: 0 },
      { tx: 22, ty: 20, key: 'car_bike',    mode: 'parked', angle: -Math.PI / 2 },
      { tx: 48, ty: 10, key: 'car_muscle',  mode: 'parked', angle: 0 },
      { tx: 81, ty: 24, key: 'car_cruiser', mode: 'parked', angle: Math.PI },
      // Bustling Multi-Boulevard City Traffic (22 active AI vehicles)
      { tx: 18, ty: 9,  key: 'car_muscle',  mode: 'traffic', angle: 0 },
      { tx: 34, ty: 9,  key: 'car_cruiser', mode: 'traffic', angle: 0 },
      { tx: 52, ty: 9,  key: 'car_bike',    mode: 'traffic', angle: Math.PI },
      { tx: 72, ty: 9,  key: 'car_truck',   mode: 'traffic', angle: Math.PI },
      { tx: 14, ty: 23, key: 'car_cruiser', mode: 'traffic', angle: 0 },
      { tx: 32, ty: 23, key: 'car_bike',    mode: 'traffic', angle: Math.PI },
      { tx: 54, ty: 23, key: 'car_cruiser', mode: 'traffic', angle: 0 },
      { tx: 70, ty: 23, key: 'car_muscle',  mode: 'traffic', angle: Math.PI },
      { tx: 16, ty: 37, key: 'car_muscle',  mode: 'traffic', angle: Math.PI },
      { tx: 34, ty: 37, key: 'car_truck',   mode: 'traffic', angle: 0 },
      { tx: 52, ty: 37, key: 'car_cruiser', mode: 'traffic', angle: 0 },
      { tx: 74, ty: 37, key: 'car_bike',    mode: 'traffic', angle: Math.PI },
      { tx: 20, ty: 53, key: 'car_cruiser', mode: 'traffic', angle: 0 },
      { tx: 46, ty: 53, key: 'car_muscle',  mode: 'traffic', angle: 0 },
      { tx: 72, ty: 53, key: 'car_cruiser', mode: 'traffic', angle: Math.PI },
      { tx: 24, ty: 65, key: 'car_bike',    mode: 'traffic', angle: 0 },
      { tx: 60, ty: 65, key: 'car_truck',   mode: 'traffic', angle: Math.PI },
      { tx: 9,  ty: 18, key: 'car_bike',    mode: 'traffic', angle: Math.PI / 2 },
      { tx: 9,  ty: 34, key: 'car_truck',   mode: 'traffic', angle: Math.PI / 2 },
      { tx: 25, ty: 44, key: 'car_bike',    mode: 'traffic', angle: Math.PI / 2 },
      { tx: 43, ty: 58, key: 'car_bike',    mode: 'traffic', angle: -Math.PI / 2 },
      { tx: 61, ty: 38, key: 'car_muscle',  mode: 'traffic', angle: Math.PI / 2 },
    ]

    for (const s of spawns) {
      const v = new Vehicle(this, s.tx * TILE_SIZE + 16, s.ty * TILE_SIZE + 16, s.key, s.mode, s.angle)
      if (CyberRenderer3D.isReady()) v.setVisible(false)
      this.vehicles.push(v)
      this.vehiclesGroup.add(v)
    }

    this.physics.add.collider(this.vehiclesGroup, this.worldLayer)
    this.physics.add.collider(this.vehiclesGroup, this.solidObstacles)
    this.physics.add.collider(this.vehiclesGroup, this.vehiclesGroup, (v1, v2) => {
      if (this.activeVehicle && (v1 === this.activeVehicle || v2 === this.activeVehicle)) {
        const other = v1 === this.activeVehicle ? v2 : v1
        if (other.mode === 'enforcer') {
          this._triggerEnforcerBattle(other)
        } else if (Math.abs(this.activeVehicle.speed) > 170) {
          this.cameras.main.shake(120, 0.008)
          SoundFX.playSfx('hit')
          this._addHeat(1, 'Traffic collision reported!')
        }
      }
    })
  }

  _registerProjectedLabel(worldX, worldY, height3D, textObj) {
    if (CyberRenderer3D.isReady()) {
      textObj.setScrollFactor(0).setDepth(15)
      this.projectedLabels.push({ wx: worldX / TILE_SIZE, wy: height3D, wz: worldY / TILE_SIZE, textObj })
    }
    return textObj
  }

  _createLandmarks() {
    const has3D = CyberRenderer3D.isReady()
    const propColors = { medibay: 0x10B981, shop: 0x06B6D4, fusion: 0x8B5CF6, paynspray: 0xF97316 }
    const labelHeights = { medibay: 3.6, shop: 3.0, fusion: 5.5, paynspray: 2.9 }
    const addSpot = (tx, ty, texture, label, onInteract) => {
      const x = tx * TILE_SIZE + 16
      const y = ty * TILE_SIZE + 16
      const spr = this.add.image(x, y, texture).setDepth(3)
      if (has3D) spr.setVisible(false)
      const propType = texture.replace('prop_', '')
      this.landmarks3D.push({ x, y, propType, color: propColors[propType] || 0x06B6D4 })
      const lbl = this.add.text(x, y - 30, label, {
        fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#E2E8F0', backgroundColor: '#090a15cc', padding: { x: 5, y: 2 },
      }).setOrigin(0.5).setDepth(12)
      this._registerProjectedLabel(x, y, labelHeights[propType] || 2.8, lbl)
      this.interactables.push({ x, y, radius: 64, prompt: `[E] ${label}`, onInteract })
    }

    // 3 Medi-Bays
    const healAction = () => {
      this.player.heal()
      if (this.combat) {
        this.combat.hp = this.combat.maxHp
        this.combat.energy = this.combat.maxEnergy
      }
      this.respawnX = this.player.x
      this.respawnY = this.player.y
      SoundFX.playSfx('heal')
      this.events.emit('party-update', this.player.party)
      this._toast('Medi-Bay: Party 100% Restored & Respawn Updated!', '#10B981')
      this.saveProgress()
    }
    addSpot(12, 14, 'prop_medibay', 'MEDI-BAY (Heal)', healAction)
    addSpot(47, 15, 'prop_medibay', 'MEDI-BAY (Heal)', healAction)
    addSpot(72, 26, 'prop_medibay', 'MEDI-BAY (Heal)', healAction)

    // 2 CyberMart Shops
    const shopAction = () => {
      this.modalOpen = true
      SoundFX.playSfx('ui_select')
      this.events.emit('open-shop')
    }
    addSpot(20, 14, 'prop_shop', 'CYBERMART (Shop)', shopAction)
    addSpot(35, 24, 'prop_shop', 'CYBERMART (Shop)', shopAction)

    // 2 Fusion Lab Pads (placed off-center from player spawn so STREET 3D view opens unobstructed)
    const fusionAction = () => this.openFusionLab()
    addSpot(21, 18, 'prop_fusion', 'FUSION LAB [F]', fusionAction)
    addSpot(54, 15, 'prop_fusion', 'FUSION LAB [F]', fusionAction)

    // Pay 'n' Spray Garage
    addSpot(26, 20, 'prop_paynspray', "PAY 'N' SPRAY (100¢)", () => {
      if (this.wantedStars === 0) {
        this._toast("Zero Heat — save your credits, Runner!", '#94A3B8')
        return
      }
      if (this.player.credits < 100) {
        this._toast('Need 100¢ to respray and scrub Heat!', '#EF4444')
        return
      }
      this.player.credits -= 100
      this._clearHeat()
      SoundFX.playSfx('cash')
      if (this.activeVehicle) {
        this.activeVehicle.setTint(Phaser.Utils.Array.GetRandom([0xffffff, 0xa5f3fc, 0xf9a8d4, 0xfde047]))
      }
      this._toast("Resprayed! NCPD Heat cleared to 0★", '#FACC15')
      this._emitState()
    })

    // Street Race Starting Gate Arch Interactable
    const startGate = RACE_CHECKPOINTS[0]
    this.interactables.push({
      x: startGate.tx * TILE_SIZE + 16,
      y: startGate.ty * TILE_SIZE + 16,
      radius: 76,
      prompt: '[E] Start Neon Apex Street Race (8 Gates)',
      onInteract: () => this.startRace(),
    })
  }

  _createChests() {
    const chestSpots = [
      { id: 'c1', tx: 4,  ty: 18, credits: 150, itemId: 1, qty: 3 },
      { id: 'c2', tx: 21, ty: 4,  credits: 200, itemId: 4, qty: 2 },
      { id: 'c3', tx: 57, ty: 12, credits: 250, itemId: 2, qty: 2 },
      { id: 'c4', tx: 5,  ty: 37, credits: 220, itemId: 8, qty: 1 },
      { id: 'c5', tx: 20, ty: 50, credits: 300, itemId: 5, qty: 2 },
      { id: 'c6', tx: 39, ty: 19, credits: 320, itemId: 2, qty: 2 },
      { id: 'c7', tx: 75, ty: 8,  credits: 350, itemId: 7, qty: 2 },
      { id: 'c8', tx: 75, ty: 48, credits: 400, itemId: 6, qty: 1 },
      { id: 'c9', tx: 56, ty: 33, credits: 400, itemId: 2, qty: 3 },
      { id: 'c10', tx: 86, ty: 23, credits: 500, itemId: 3, qty: 1 }, // Hidden Master Core on North Pier!
    ]

    for (const c of chestSpots) {
      const x = c.tx * TILE_SIZE + 16
      const y = c.ty * TILE_SIZE + 16
      const opened = this.lootedChests.includes(c.id)
      const spr = this.add.image(x, y, opened ? 'prop_chest_open' : 'prop_chest').setDepth(4)
      if (CyberRenderer3D.isReady()) spr.setVisible(false)
      const chestEntry = { id: c.id, x, y, opened }
      this.chests3D.push(chestEntry)
      if (!opened) {
        this.interactables.push({
          id: c.id,
          x,
          y,
          radius: 44,
          prompt: '[E] Loot Data Cache',
          onInteract: () => {
            if (this.lootedChests.includes(c.id)) return
            this.lootedChests.push(c.id)
            chestEntry.opened = true
            spr.setTexture('prop_chest_open')
            this.player.credits += c.credits
            this.player.addItem(c.itemId, c.qty)
            SoundFX.playSfx('cash')
            this._toast(`Looted +${c.credits}¢ & Item Cache!`, '#FACC15')
            this._emitState()
            this.saveProgress()
            this.interactables = this.interactables.filter(it => it.id !== c.id)
          },
        })
      }
    }
  }

  _createNPCsAndBosses() {
    const npcs = [
      { tx: 14, ty: 13, tex: 'npc_prof', name: 'Prof. Nexus', text: 'Welcome to Neon Fusion City! Press [E] to enter parked cars, walk up to roaming wild creatures to catch them, or hit [F] for the Fusion Lab!' },
      { tx: 17, ty: 18, tex: 'npc_hacker', name: 'Hacker Zero', text: 'DNA Fusion combines Head ATK + Body DEF/HP with a +15% stat multiplier AND unlocks exclusive Fusion Synergy moves! Try [F] right now.' },
      { tx: 49, ty: 16, tex: 'npc_ranger', name: 'Ranger Ada', text: 'Syndicate Bosses stand on glowing pink arena pads across the 5 districts. Beat all 5 to earn the Apex Crown!' },
      { tx: 45, ty: 74, tex: 'npc_ranger', name: 'Warden Ila', text: 'South of the city the planet breathes. The Verdant Wilds are not empty, they are occupied. Walk soft, watch first, hide in the canopy shade, and the jungle will show you its citizens.' },
      { tx: 67, ty: 98, tex: 'npc_ranger', name: 'Keeper Sol', text: 'You crossed the causeway. The Isle of Tides keeps the oldest creatures on this planet. Study them. Earn their trust. Nothing here needs conquering.' },
    ]
    const has3D = CyberRenderer3D.isReady()
    for (const n of npcs) {
      const x = n.tx * TILE_SIZE + 16
      const y = n.ty * TILE_SIZE + 16
      const spr = this.add.image(x, y, n.tex).setDepth(7)
      if (has3D) spr.setVisible(false)
      this.npcs3D.push({ x, y, isBoss: false })
      const mark = this.add.text(x, y - 20, '!', {
        fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#FACC15',
      }).setOrigin(0.5).setDepth(12)
      if (!has3D) {
        this.tweens.add({ targets: mark, y: y - 26, duration: 750, yoyo: true, repeat: -1 })
      } else {
        this._registerProjectedLabel(x, y, 0.95, mark)
      }
      this.interactables.push({
        x, y, radius: 52, prompt: `[E] Talk: ${n.name}`,
        onInteract: () => this._showDialogue(n.name, n.text),
      })
    }

    // Named Side-Mission Givers around Downtown Core
    for (const sm of SIDE_MISSIONS) {
      if (sm.id === 'smuggler_chase') continue // Uses Ranger Ada
      const x = sm.giverTx * TILE_SIZE + 16
      const y = sm.giverTy * TILE_SIZE + 16
      this.npcs3D.push({ x, y, isBoss: false, isMissionGiver: true, questColor: sm.color })
      const tag = this.add.text(x, y - 22, `! ${sm.giverName}`, {
        fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#22D3EE', backgroundColor: '#090a15cc', padding: { x: 4, y: 2 },
      }).setOrigin(0.5).setDepth(12)
      this._registerProjectedLabel(x, y, 1.05, tag)
      this.interactables.push({
        x, y, radius: 54,
        prompt: `[E] Side Mission: ${sm.title} (${sm.giverName})`,
        onInteract: () => {
          const done = this.sideMissionSystem.completedIds.has(sm.id)
          const intro = done
            ? `${sm.description} Ready to run "${sm.title}" again?`
            : `${sm.description} Reward: ${sm.rewardText}.`
          this._showDialogue(sm.giverName, intro, () => {
            const obj = this.sideMissionSystem.startMission(sm.id)
            this._spawnMissionActors(obj)
            this._toast(`MISSION STARTED: ${sm.title}! Follow sky beacon`, sm.color)
            this._emitState()
          })
        },
      })
    }

    // 5 Syndicate Bosses (Live Real-Time Diablo Boss Fights!)
    this.bossEntities = []
    this.bossCombatEntities = []
    for (let idx = 0; idx < BOSSES.length; idx++) {
      const b = BOSSES[idx]
      const x = b.tx * TILE_SIZE + 16
      const y = b.ty * TILE_SIZE + 16
      const spr = this.add.image(x, y, 'npc_boss').setDepth(7)
      if (has3D) spr.setVisible(false)
      const defeated = this.defeatedBosses.includes(b.id)
      const tag = this.add.text(x, y - 24, defeated ? `✓ ${b.badge}` : `★ ${b.name}`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: defeated ? '#10B981' : '#FACC15',
        backgroundColor: '#090a15cc',
        padding: { x: 4, y: 2 },
      }).setOrigin(0.5).setDepth(12)
      this._registerProjectedLabel(x, y, 1.15, tag)
      const bossCombat = initEnemyCombatStats({
        id: `boss_${b.id}`,
        bossId: b.id,
        name: b.name,
        level: 11 + idx * 3,
        reward: b.reward,
        badge: b.badge,
        x, y,
        isBoss: true,
        heading: Math.PI / 2,
        tag,
      }, { isBoss: true })
      if (defeated) {
        bossCombat.alive = false
        bossCombat.hp = 0
      }
      this.npcs3D.push(bossCombat)
      this.bossCombatEntities.push(bossCombat)
      this.bossEntities.push({ ...b, x, y, spr, tag })
      this.interactables.push({
        x, y, radius: 64,
        prompt: defeated ? `✓ ${b.name} Defeated` : `[E] Lock-On Boss: ${b.name}`,
        onInteract: () => {
          if (bossCombat.alive === false) {
            this._toast(`${b.name} already defeated (${b.badge})!`, '#10B981')
            return
          }
          this.combat.lockedTargetId = bossCombat.id
          bossCombat.state = 'chase'
          this._toast(`BOSS ENGAGED: ${b.name}! Slash [SPACE/LMB] & Dodge [SHIFT]!`, '#EF4444')
        },
      })
    }
  }

  _challengeBoss(boss) {
    if (this.activeVehicle) {
      this._toast('Exit your vehicle [E] before stepping onto the Boss Arena!', '#FACC15')
      return
    }
    const enemyParty = boss.team.map(([idA, lv, idB]) => {
      const spA = creaturesData.find(c => c.id === idA)
      if (idB) {
        const spB = creaturesData.find(c => c.id === idB)
        return fuseCreatures(new Creature(spA, lv), new Creature(spB, lv))
      }
      return new Creature(spA, lv)
    })

    const intro = this.defeatedBosses.includes(boss.id)
      ? `Back for a rematch? Bring your strongest Fusion!`
      : `You dare challenge ${boss.name} for the ${boss.badge}? Let's battle!`

    this._showDialogue(boss.name, intro, () => {
      this._launchBattle({
        enemyParty,
        isTrainer: true,
        isBoss: true,
        trainerName: boss.name,
        rewardCredits: boss.reward,
        bossId: boss.id,
      })
    })
  }

  _showDialogue(speaker, text, onClose = null) {
    if (this.dialogueActive) return
    this.dialogueActive = true
    SoundFX.playSfx('ui_select')
    const cx = GAME_WIDTH / 2
    const cy = GAME_HEIGHT - 138

    const box = this.add.rectangle(cx, cy, GAME_WIDTH - 80, 96, 0x0b0c1c, 0.96)
      .setStrokeStyle(2, COLORS.neonPurple, 0.85).setScrollFactor(0).setDepth(200)
    const nameT = this.add.text(cx - (GAME_WIDTH - 120) / 2, cy - 34, speaker.toUpperCase(), {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#06B6D4',
    }).setScrollFactor(0).setDepth(201)
    const bodyT = this.add.text(cx - (GAME_WIDTH - 120) / 2, cy - 10, text, {
      fontFamily: 'monospace', fontSize: '13px', color: '#E2E8F0', wordWrap: { width: GAME_WIDTH - 140 },
    }).setScrollFactor(0).setDepth(201)
    const hintT = this.add.text(cx + (GAME_WIDTH - 120) / 2, cy + 28, '[SPACE / ENTER / A]', {
      fontFamily: 'monospace', fontSize: '11px', color: '#94A3B8',
    }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(201)

    const close = () => {
      if (!this.dialogueActive) return
      this._activeDialogueClose = null
      this.input.keyboard.off('keydown-SPACE', close)
      this.input.keyboard.off('keydown-ENTER', close)
      box.destroy(); nameT.destroy(); bodyT.destroy(); hintT.destroy()
      this.dialogueActive = false
      SoundFX.playSfx('ui_back')
      if (onClose) onClose()
    }
    this._activeDialogueClose = close
    this.input.keyboard.once('keydown-SPACE', close)
    this.input.keyboard.once('keydown-ENTER', close)
  }

  _toggleVehicle() {
    if (this.activeVehicle) {
      // Exit vehicle safely onto non-blocked nearby offset
      const offsets = [[0, 36], [0, -36], [36, 0], [-36, 0], [0, 0]]
      let ex = this.activeVehicle.x
      let ey = this.activeVehicle.y
      for (const [ox, oy] of offsets) {
        const col = resolveEntityCollisions(ex + ox, ey + oy, 9, this.mapData, this.solidBoxes, TILE_SIZE)
        if (!col.collided) {
          ex = col.x
          ey = col.y
          break
        }
      }
      this.activeVehicle.mode = 'parked'
      this.activeVehicle.speed = 0
      this.activeVehicle.body.setVelocity(0, 0)
      this.activeVehicle = null
      this.player.inVehicle = false
      this.player.setPosition(ex, ey).setVisible(true)
      this.player.body.enable = true
      this.cameras.main.startFollow(this.player, true, 0.1, 0.1)
      SoundFX.setDrivingIntensity(false, this.wantedStars)
      SoundFX.playSfx('ui_back')
      this._emitState()
      return
    }

    // Find nearest vehicle
    let nearest = null
    let bestDist = 56
    for (const v of this.vehicles) {
      if (v.mode === 'enforcer') continue
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, v.x, v.y)
      if (d < bestDist) {
        bestDist = d
        nearest = v
      }
    }
    if (!nearest) return false

    const wasTraffic = nearest.mode === 'traffic'
    nearest.mode = 'player'
    this.activeVehicle = nearest
    this.player.inVehicle = true
    this.player.setVisible(false)
    this.player.body.enable = false
    this.cameras.main.startFollow(nearest, true, 0.12, 0.12)
    SoundFX.setDrivingIntensity(true, this.wantedStars)
    SoundFX.playSfx('horn')
    this._toast(`Entered ${nearest.vehicleName}! [SHIFT] Nitro · [SPACE] Drift · [E] Exit`, '#06B6D4')

    if (wasTraffic) {
      this._addHeat(1, 'Grand Theft Auto reported!')
    }
    this._emitState()
    return true
  }

  _addHeat(amount, reason = '') {
    this.wantedStars = Math.min(5, this.wantedStars + amount)
    this.heatCooldown = 25000
    SoundFX.setDrivingIntensity(Boolean(this.activeVehicle), this.wantedStars)
    SoundFX.playSfx('siren')
    if (reason) this._toast(`${reason}  (${'★'.repeat(this.wantedStars)})`, '#EF4444')
    this._spawnEnforcer()
    this._emitState()
  }

  _clearHeat() {
    this.wantedStars = 0
    this.heatCooldown = 0
    for (const e of this.enforcers) e.destroy()
    this.enforcers = []
    SoundFX.setDrivingIntensity(Boolean(this.activeVehicle), 0)
    this._emitState()
  }

  _spawnEnforcer() {
    if (this.enforcers.length >= Math.min(3, this.wantedStars)) return
    const px = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const py = this.activeVehicle ? this.activeVehicle.y : this.player.y
    const angle = Math.random() * Math.PI * 2
    const sx = Phaser.Math.Clamp(px + Math.cos(angle) * 440, 64, MAP_WIDTH * TILE_SIZE - 64)
    const sy = Phaser.Math.Clamp(py + Math.sin(angle) * 440, 64, MAP_HEIGHT * TILE_SIZE - 64)
    const enf = new Vehicle(this, sx, sy, 'car_enforcer', 'enforcer', 0)
    if (CyberRenderer3D.isReady()) enf.setVisible(false)
    this.enforcers.push(enf)
    this.vehiclesGroup.add(enf)
  }

  cycleCamera() {
    const mode = CyberRenderer3D.cycleCameraMode()
    SoundFX.playSfx('ui_select')
    this.events.emit('cam-change', mode)
    this._toast(`3D Camera: ${mode}`, '#38BDF8')
    return mode
  }

  advanceTime(hours = 3) {
    this.atmosphere.advanceTime(hours)
    this.currentAtmo = this.atmosphere.getState()
    SoundFX.playSfx('ui_select')
    this._toast(`Time: ${this.currentAtmo.clockLabel} (${this.currentAtmo.phaseLabel})`, '#FACC15')
    this._emitState()
  }

  cycleWeather() {
    const w = this.atmosphere.cycleWeather()
    this.currentAtmo = this.atmosphere.getState()
    SoundFX.playSfx('ui_select')
    this._toast(`Weather: ${w}`, '#38BDF8')
    this._emitState()
  }

  openJournal() {
    if (this.dialogueActive || this.modalOpen) return
    this.modalOpen = true
    SoundFX.playSfx('ui_select')
    this.events.emit('open-journal')
  }

  startRace() {
    if (this.dialogueActive || this.modalOpen || this.fishingSystem.isActive()) return
    const res = this.activitySystem.startRace()
    SoundFX.playSfx('checkpoint')
    this._toast(`RACE STARTED! Hit 8 Gates (${res.checkpoint.label}) — [Backspace] Cancel`, '#FACC15')
    this._emitState()
  }

  tryFish() {
    if (this.dialogueActive || this.modalOpen || this.activeVehicle) return
    if (this.fishingSystem.isActive()) {
      const actionRes = this.fishingSystem.pressAction(true)
      if (actionRes?.event === 'hooked') {
        SoundFX.playSfx('bite')
      } else if (actionRes?.event === 'escaped') {
        SoundFX.playSfx('ui_back')
      }
      this.events.emit('fishing-update', this.fishingSystem.isActive() ? this._getFishingSnapshot() : null)
      return
    }

    const spot = this.fishingSystem.findNearbySpot(this.player.x, this.player.y, this.mapData)
    if (!spot) {
      this._toast('Move beside Downtown Koi Pond, Park Pond, or Harbor Pier to fish!', '#38BDF8')
      return
    }

    this.player.body.setVelocity(0, 0)
    this.fishingSystem.startCast(
      spot.zone,
      this.currentAtmo.weatherState,
      this.currentAtmo.nightFactor,
      spot.bobberPos,
      spot.pierId,
    )
    SoundFX.playSfx('splash')
    this.events.emit('fishing-update', this._getFishingSnapshot())
    this._toast(`Cast line into ${spot.name}... Wait for a BITE!`, '#22D3EE')
  }

  _getFishingSnapshot() {
    const fs = this.fishingSystem
    return {
      isActive: fs.isActive(),
      state: fs.state,
      zone: fs.zone,
      hookZonePos: fs.hookZonePos,
      hookZoneWidth: fs.hookZoneWidth,
      fishPos: fs.fishPos,
      progress: fs.progress,
      tension: fs.tension,
      message: fs.message,
      targetFish: fs.targetFish,
      lastCatch: fs.lastCatch,
    }
  }

  triggerScanner() {
    if (this.dialogueActive || this.modalOpen) return
    const px = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const py = this.activeVehicle ? this.activeVehicle.y : this.player.y

    let bestKey = 'district_' + (this.currentZone || 'core')
    let bestLabel = `${this.currentZone || 'Downtown Core'} · Atmo: ${this.currentAtmo.weatherName}`
    let bestDist = 11 * TILE_SIZE

    for (const fn of this.activitySystem.getAvailableFlora()) {
      const d = Math.hypot(px - fn.x, py - fn.y)
      if (d < bestDist) {
        bestDist = d
        bestKey = fn.id
        bestLabel = `FLORA: ${fn.name} (${fn.ready ? 'READY' : fn.cooldown + 's'})`
      }
    }
    for (const wc of this.wildCreatures || []) {
      const d = Math.hypot(px - wc.x, py - wc.y)
      if (d < bestDist) {
        bestDist = d
        bestKey = `wild_${wc.speciesId}`
        bestLabel = `CREATURE: ${wc.name} Lv.${wc.level} [${wc.type.toUpperCase()}]`
        if (!this.cyberdex.seen.includes(wc.speciesId)) {
          this.cyberdex.seen.push(wc.speciesId)
        }
      }
    }
    const spot = this.fishingSystem.findNearbySpot(px, py, this.mapData)
    if (spot) {
      bestKey = `pier_${spot.pierId}`
      bestLabel = `WATER: ${spot.name} (${spot.zone.replace('_', ' ')})`
    } else if (bestDist > 8 * TILE_SIZE) {
      for (const lm of this.landmarks3D) {
        const d = Math.hypot(px - lm.x, py - lm.y)
        if (d < bestDist) {
          bestDist = d
          bestKey = `lm_${lm.propType}_${Math.round(lm.x)}`
          bestLabel = `TERMINAL: ${lm.propType.toUpperCase()} NODE`
        }
      }
    }

    const scanRes = this.activitySystem.triggerScan(bestKey, bestLabel)
    SoundFX.playSfx('scan')
    CyberRenderer3D.triggerScanPulse?.(px, py)
    this.events.emit('scanner-pulse', scanRes)
    if (scanRes.completedContract) {
      this._grantContractReward(scanRes.completedContract)
    }
    this._handleMissionEvents(this.sideMissionSystem.notifyAction('scan'))
    this._emitState()
  }

  _createPedestrians() {
    const tints = [
      [0.92, 0.36, 0.56], [0.22, 0.80, 0.96], [0.96, 0.72, 0.24],
      [0.34, 0.88, 0.58], [0.76, 0.52, 0.98], [0.88, 0.90, 0.95],
    ]
    const hubs = [
      [14, 15], [16, 14], [18, 16], [19, 13], [13, 12], [21, 15],
      [15, 19], [23, 18], [10, 14], [25, 22], [48, 15], [51, 14],
      [54, 16], [56, 15], [47, 19], [57, 20], [80, 22], [81, 36],
      [16, 36], [30, 22], [38, 36], [62, 22], [68, 36], [24, 52],
    ]
    for (let i = 0; i < 32; i++) {
      const [hx, hz] = hubs[i % hubs.length]
      const px = (hx + (Math.random() - 0.5) * 2.2) * TILE_SIZE
      const py = (hz + (Math.random() - 0.5) * 2.2) * TILE_SIZE
      this.pedestrians.push({
        x: px,
        y: py,
        heading: Math.random() * Math.PI * 2,
        speed: 38 + (i % 5) * 7,
        turnTimer: 1.5 + Math.random() * 3.0,
        phase: Math.random() * Math.PI * 2,
        tint: tints[i % tints.length],
        umbTint: tints[(i + 2) % tints.length],
        walking: true,
      })
    }
  }

  _createWildCreatures() {
    const spots = [
      [12, 16, 1], [21, 16, 2], [17, 12, 3], [14, 19, 4],
      [47, 13, 5], [51, 18, 2], [57, 13, 8], [58, 19, 10],
      [4, 14, 6], [6, 20, 7], [28, 42, 9], [34, 46, 11],
      [64, 42, 12], [72, 46, 13], [80, 28, 14], [81, 42, 15],
      [15, 58, 16], [66, 14, 4],
      ...SOUTHERN_ROAMING,
    ]
    for (let i = 0; i < spots.length; i++) {
      const [tx, ty, spId] = spots[i]
      const sp = creaturesData.find(c => c.id === spId) || creaturesData[i % creaturesData.length]
      const level = 4 + Math.floor(i / 3)
      const c = new Creature(sp, level)
      SpriteForge.ensureCreatureTexture(this, c)
      const isElite = i === 0 || i === 3 || i === 5 || i === 10
      const wc = initEnemyCombatStats({
        id: `wc_${i}`,
        speciesId: sp.id,
        name: sp.name,
        type: sp.type,
        level,
        spriteKey: c.spriteKey,
        x: tx * TILE_SIZE + 16,
        y: ty * TILE_SIZE + 16,
        homeX: tx * TILE_SIZE + 16,
        homeY: ty * TILE_SIZE + 16,
        heading: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        timer: 1 + Math.random() * 2,
        isAlpha: isElite,
      }, { isAlpha: isElite })
      this.wildCreatures.push(wc)
    }
  }

  _updatePedestrians(dt) {
    for (const p of this.pedestrians) {
      p.turnTimer -= dt
      const nx = p.x + Math.cos(p.heading) * p.speed * dt
      const ny = p.y + Math.sin(p.heading) * p.speed * dt
      const col = resolveEntityCollisions(nx, ny, 8, this.mapData, this.solidBoxes, TILE_SIZE)
      if (col.collided || p.turnTimer <= 0) {
        p.heading += (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.4)
        p.turnTimer = 2.0 + Math.random() * 3.5
      } else {
        p.x = col.x
        p.y = col.y
      }
    }
  }

  _updateWildCreatures(dt) {
    this.wildEncounterCooldown = Math.max(0, this.wildEncounterCooldown - dt)
    for (let i = 0; i < this.wildCreatures.length; i++) {
      const wc = this.wildCreatures[i]
      if (wc.alive === false || wc.state !== 'idle') continue
      wc.timer -= dt
      if (wc.timer <= 0) {
        wc.timer = 1.6 + Math.random() * 2.4
        const toHome = Math.atan2(wc.homeY - wc.y, wc.homeX - wc.x)
        const distHome = Math.hypot(wc.homeX - wc.x, wc.homeY - wc.y)
        wc.heading = distHome > TILE_SIZE * 2.5 ? toHome : (Math.random() * Math.PI * 2)
      }
      const nx = wc.x + Math.cos(wc.heading) * 24 * dt
      const ny = wc.y + Math.sin(wc.heading) * 24 * dt
      const col = resolveEntityCollisions(nx, ny, 10, this.mapData, this.solidBoxes, TILE_SIZE)
      if (!col.collided) {
        wc.x = col.x
        wc.y = col.y
      } else {
        wc.heading += Math.PI * 0.7
      }
    }
  }

  _getCombatEnemies() {
    return [...(this.wildCreatures || []), ...(this.bossCombatEntities || [])]
  }

  performArpgSlash() {
    if (this.dialogueActive || this.modalOpen || this.activeVehicle || this.fishingSystem.isActive()) return
    const res = this.combat.performMeleeSlash(
      this.player.x,
      this.player.y,
      this.playerHeading,
      this._getCombatEnemies(),
      this.player.party[0],
    )
    if (!res.swung) return
    SoundFX.playSfx(res.hits.length > 0 ? (res.isSpin ? 'hit_super' : 'hit') : 'dash')
    if (res.hits.length > 0) this.cameras.main.shake(res.isSpin ? 90 : 45, res.isSpin ? 0.006 : 0.003)
    this._handleArpgCombatResult({ kills: res.kills })
  }

  toggleArpgLock() {
    if (this.dialogueActive || this.modalOpen || this.activeVehicle) return
    const tgt = this.combat.cycleLockTarget(this.player.x, this.player.y, this._getCombatEnemies())
    SoundFX.playSfx('ui_move')
    if (tgt) this._toast(`Locked On: ${tgt.name} (Lv.${tgt.level})`, '#FACC15')
  }

  castArpgSkill(slotIdx) {
    if (this.dialogueActive || this.modalOpen || this.activeVehicle) return
    const hasCube = (this.player.inventory[1] || 0) > 0 || (this.player.inventory[2] || 0) > 0 || (this.player.inventory[3] || 0) > 0
    const res = this.combat.castSkill(
      slotIdx,
      this.player.x,
      this.player.y,
      this.playerHeading,
      this._getCombatEnemies(),
      this.player.party[0],
      hasCube,
    )
    if (!res.cast) {
      if (res.reason === 'energy') this._toast('Not enough Energy!', '#38BDF8')
      else if (res.reason === 'no_cube') this._toast('Out of Data Cubes! Visit CyberMart', '#EF4444')
      else if (res.reason === 'no_target') this._toast('No wild target in range for Capture Cube!', '#FACC15')
      return
    }
    const skill = res.skill
    if (skill.id === 'capture_cube') {
      const cubeId = (this.player.inventory[1] || 0) > 0 ? 1 : (this.player.inventory[2] || 0) > 0 ? 2 : 3
      this.player.useItem(cubeId)
      SoundFX.playSfx('capture_throw')
    } else if (skill.id === 'volt_nova') {
      SoundFX.playSfx('hit_super')
      this.cameras.main.shake(120, 0.008)
    } else {
      SoundFX.playSfx('laser')
    }
    this._handleArpgCombatResult({ kills: res.kills || [] })
    this._emitState()
  }

  useArpgPotion() {
    const usedItem = this.player.useItem(4)
    const gained = this.combat.usePotion(usedItem ? 95 : 70)
    if (!gained) {
      if (usedItem) this.player.addItem(4, 1)
      return
    }
    SoundFX.playSfx('heal')
    this._toast(`Restored +${gained} HP${usedItem ? ' (Nano Patch)' : ''}!`, '#34D399')
    this._emitState()
  }

  _handleArpgCombatResult(ev) {
    if (!ev) return
    for (const k of ev.kills || []) {
      const lead = this.player.party[0]
      if (lead) {
        const xp = (k.level || 5) * (k.isBoss ? 48 : k.isAlpha ? 24 : 14)
        const up = lead.gainXp(xp)
        if (up) SoundFX.playSfx('level_up')
      }
      if (k.speciesId && !this.cyberdex.seen.includes(k.speciesId)) {
        this.cyberdex.seen.push(k.speciesId)
      }
      if (k.id === 'mission_alpha' || k.id === 'dynamic_alpha' || k.isAlpha) {
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('battle_win'))
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('alpha_win'))
      }
      if (k.isBoss && k.bossId) {
        const boss = BOSSES.find((b) => b.id === k.bossId)
        if (boss && !this.defeatedBosses.includes(boss.id)) {
          this.defeatedBosses.push(boss.id)
          this.badges.push(boss.badge)
          this.player.credits += boss.reward
          if (k.tag) k.tag.setText(`✓ ${boss.badge}`).setColor('#10B981')
          SoundFX.playSfx('catch')
          this._toast(`BOSS SLAIN! Earned ${boss.badge} +${boss.reward}¢ (${this.badges.length}/5)`, '#FACC15')
          if (this.badges.length >= 5) {
            this._showDialogue('NEON CITY BROADCAST', 'ALL 5 SYNDICATE BOSSES DEFEATED! You are the Apex Action Champion of Neon City!')
          }
          this.saveProgress()
        }
      }
    }
    for (const cap of ev.captures || []) {
      const sp = creaturesData.find((c) => c.id === cap.speciesId) || creaturesData[0]
      const mob = new Creature(sp, cap.level || 5)
      const storage = this.player.addCreature(mob)
      if (!this.cyberdex.caught.includes(sp.id)) this.cyberdex.caught.push(sp.id)
      if (!this.cyberdex.seen.includes(sp.id)) this.cyberdex.seen.push(sp.id)
      SoundFX.playSfx('capture_win')
      this._toast(
        storage.storedIn === 'party' ? `CAPTURED ${mob.name} into Party!` : `CAPTURED ${mob.name} -> PC Box`,
        '#34D399',
      )
      if (cap.isAlpha) {
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('battle_win'))
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('alpha_win'))
      }
      this.events.emit('party-update', this.player.party)
      this.saveProgress()
    }
    for (const loot of ev.lootPicked || []) {
      if (loot.kind === 'credits') {
        this.player.credits += loot.amount
        SoundFX.playSfx('cash')
      } else if (loot.kind === 'health') {
        SoundFX.playSfx('heal')
      } else if (loot.kind === 'cache') {
        this.player.addItem(loot.itemId || 1, loot.amount || 1)
        SoundFX.playSfx('cash')
        this._toast('Looted Data Cube Cache!', '#22D3EE')
      }
      this._emitState()
    }
    if (ev.playerDamaged > 0) SoundFX.playSfx('hit')
    if (ev.playerDefeated) {
      this.combat.hp = this.combat.maxHp
      this.combat.energy = this.combat.maxEnergy
      this.player.credits = Math.max(0, Math.floor(this.player.credits * 0.9))
      this.player.setPosition(this.respawnX, this.respawnY)
      this._toast('Evacuated to Medi-Bay! Health restored.', '#EC4899')
    }
  }

  _engageRoamingCreature(wc) {
    if (!wc) return
    this.combat.lockedTargetId = wc.id
    wc.state = 'chase'
  }

  _spawnMissionActors(obj) {
    if (!obj) return
    if (obj.kind === 'battle_target') {
      this.wildCreatures = this.wildCreatures.filter(w => w.id !== 'mission_alpha')
      const sp = creaturesData.find(c => c.id === 1) || creaturesData[0]
      const c = new Creature(sp, 9)
      SpriteForge.ensureCreatureTexture(this, c)
      this.wildCreatures.push(initEnemyCombatStats({
        id: 'mission_alpha', speciesId: sp.id, name: `Rogue ${sp.name}`, type: sp.type,
        level: 9, spriteKey: c.spriteKey, x: obj.x, y: obj.y, homeX: obj.x, homeY: obj.y,
        heading: 0, phase: 0, timer: 2, isAlpha: true,
      }, { isAlpha: true }))
    }
  }

  _handleMissionEvents(events) {
    if (!events || events.length === 0) return
    for (const ev of events) {
      if (ev.event === 'mission_progress') {
        this._toast(`${ev.title}: ${ev.progress}/${ev.target}`, '#22D3EE')
      } else if (ev.event === 'mission_step') {
        SoundFX.playSfx('checkpoint')
        this._toast(`${ev.mission.title} -> Next: ${ev.nextStep.label}`, '#22D3EE')
      } else if (ev.event === 'mission_complete') {
        this._grantSideMissionReward(ev.mission)
      } else if (ev.event === 'mission_failed') {
        SoundFX.playSfx('ui_back')
        this._toast(`Mission Failed (Timeout): ${ev.title}`, '#EF4444')
      } else if (ev.event === 'dynamic_spawned') {
        const d = ev.dynamicEvent
        SoundFX.playSfx('scan')
        this._toast(`LIVE EVENT: ${d.title}! ${d.hint}`, d.color)
        if (d.type === 'alpha_beast') {
          this.wildCreatures = this.wildCreatures.filter(w => w.id !== 'dynamic_alpha')
          const sp = creaturesData[Math.floor(Math.random() * creaturesData.length)]
          const c = new Creature(sp, 10)
          SpriteForge.ensureCreatureTexture(this, c)
          this.wildCreatures.push(initEnemyCombatStats({
            id: 'dynamic_alpha', speciesId: sp.id, name: `Alpha ${sp.name}`, type: sp.type,
            level: 10, spriteKey: c.spriteKey, x: d.x, y: d.y, homeX: d.x, homeY: d.y,
            heading: 0, phase: 0, timer: 2, isAlpha: true,
          }, { isAlpha: true }))
        }
      } else if (ev.event === 'dynamic_complete') {
        this._grantDynamicEventReward(ev.dynamicEvent)
      }
    }
    this._emitState()
  }

  _grantSideMissionReward(mission) {
    this.player.credits += mission.rewardCredits
    if (mission.id === 'ramen_express') this.player.addItem(5, 2)
    else if (mission.id === 'stray_voltix') this.player.addItem(2, 1)
    else if (mission.id === 'courier_drop' && this.player.party[0]) this.player.party[0].gainXp(140)
    else if (mission.id === 'smuggler_chase') this.player.addItem(3, 1)
    else if (mission.id === 'city_recon') this.player.addItem(4, 3)
    SoundFX.playSfx('catch')
    this._toast(`MISSION COMPLETE: ${mission.title} (${mission.rewardText})`, '#FACC15')
    this.events.emit('party-update', this.player.party)
    this.saveProgress()
  }

  _grantDynamicEventReward(dyn) {
    this.player.credits += dyn.rewardCredits
    this.player.addItem(2, 1)
    SoundFX.playSfx('catch')
    this._toast(`EVENT COMPLETE: ${dyn.title} (+${dyn.rewardCredits}¢ & Hyper Cube)!`, '#FACC15')
    this.saveProgress()
  }

  _grantContractReward(contract) {
    this.player.credits += contract.rewardCredits
    if (contract.id === 'angler_master') this.player.addItem(2, 2)
    else if (contract.id === 'street_racer') this.player.addItem(3, 1)
    else if (contract.id === 'botanist') this.player.addItem(5, 3)
    else if (contract.id === 'night_scanner' && this.player.party[0]) {
      this.player.party[0].gainXp(120)
    }
    SoundFX.playSfx('catch')
    this._toast(`CONTRACT COMPLETE: ${contract.title} (${contract.rewardText})`, '#FACC15')
    this.events.emit('party-update', this.player.party)
    this.saveProgress()
  }

  _triggerEnforcerBattle(enforcer) {
    if (this.enforcerBattleCooldown > 0) return
    this.enforcerBattleCooldown = 3500
    if (this.activeVehicle) this._toggleVehicle()

    const lv = 7 + this.wantedStars * 2
    const spA = creaturesData.find(c => c.id === 6) // Chromex
    const spB = creaturesData.find(c => c.id === 7) // Zapfang
    this._launchBattle({
      enemyParty: [new Creature(spA, lv), new Creature(spB, lv + 1)],
      isTrainer: true,
      isBoss: false,
      trainerName: `NCPD Enforcer (${this.wantedStars}★)`,
      rewardCredits: 150,
      enforcerRef: enforcer,
    })
  }

  openFusionLab() {
    if (this.dialogueActive || this.modalOpen) return
    SoundFX.playSfx('ui_select')
    SoundFX.setRainAmbience(0)
    this.projectedLabels.forEach(l => l.textObj.setVisible(false))
    this.events.emit('hud-visible', false)
    this.scene.pause('WorldScene')
    this.scene.launch('FusionScene', { worldScene: this })
  }

  registerFusionCreated(fusedCreature) {
    this.cyberdex.fusionsCreated = (this.cyberdex.fusionsCreated || 0) + 1
    if (fusedCreature.headId <= 16 && !this.cyberdex.caught.includes(fusedCreature.headId)) {
      this.cyberdex.caught.push(fusedCreature.headId)
    }
    this._emitState()
  }

  update(time, delta) {
    this.playtime += delta / 1000
    this.enforcerBattleCooldown = Math.max(0, this.enforcerBattleCooldown - delta)
    const pad = GamepadManager.poll()
    if (pad.justConnected) {
      this._toast('🎮 Controller Connected! L-Stick Move · X Slash · B Dodge · LT Lock · A Use/Car', '#34D399')
    }

    // Continuous 24h Day-Night Sky & Realistic Weather simulation
    this.currentAtmo = this.atmosphere.update(delta / 1000)
    if (this.currentAtmo.triggerThunder) SoundFX.playSfx('thunder')
    SoundFX.setRainAmbience(this.currentAtmo.rainIntensity)
    const hudStamp = `${this.currentAtmo.clockLabel}|${this.currentAtmo.weatherName}`
    if (hudStamp !== this._lastHudStamp) {
      this._lastHudStamp = hudStamp
      this._emitState()
    }

    if (Phaser.Input.Keyboard.JustDown(this.mKey)) {
      SoundFX.toggleMute()
      this._emitState()
    }
    if (CyberRenderer3D.isReady() && !this.dialogueActive && !this.modalOpen) {
      if (this.qKey.isDown) CyberRenderer3D.adjustCameraYaw(-delta * 0.0022)
      if (this.rKey.isDown) CyberRenderer3D.adjustCameraYaw(delta * 0.0022)
      if (pad.connected) {
        if (Math.abs(pad.rx) > 0.01) CyberRenderer3D.adjustCameraYaw(pad.rx * delta * 0.0032)
        if (Math.abs(pad.ry) > 0.01) CyberRenderer3D.adjustCameraZoom(pad.ry * delta * 0.0009)
        if (pad.just(GP.R3)) this.cycleCamera()
      }
    }

    if (this.dialogueActive) {
      if (!this.player.inVehicle) this.player.body.setVelocity(0, 0)
      if (pad.connected && (pad.just(GP.A) || pad.just(GP.B))) {
        this._activeDialogueClose?.()
      }
      if (CyberRenderer3D.isReady()) this._render3DFrame(delta, 0, false, false)
      return
    }
    if (this.modalOpen) {
      if (!this.player.inVehicle) this.player.body.setVelocity(0, 0)
      if (CyberRenderer3D.isReady()) this._render3DFrame(delta, 0, false, false)
      return
    }

    // Active Fishing Session locks movement & updates minigame physics
    if (this.fishingSystem.isActive()) {
      if (!this.player.inVehicle) this.player.body.setVelocity(0, 0)
      if (Phaser.Input.Keyboard.JustDown(this.spaceKey) || pad.just(GP.A)) {
        const res = this.fishingSystem.pressAction(true)
        if (res?.event === 'hooked') {
          SoundFX.playSfx('bite')
          GamepadManager.rumble(100, 0.35, 0.55)
        }
      }
      if (pad.just(GP.B)) {
        this.fishingSystem.cancel()
        this.events.emit('fishing-update', null)
      } else {
        const held = this.spaceKey.isDown || this.input.activePointer.isDown || pad.down(GP.A)
        const fishEv = this.fishingSystem.update(delta / 1000, held)
        if (fishEv?.event === 'bite') {
          SoundFX.playSfx('bite')
          GamepadManager.rumble(130, 0.45, 0.7)
        } else if (fishEv?.event === 'caught') {
          const cr = fishEv.catchResult
          this.player.credits += cr.credits
          if (cr.rewardType === 'heal') this.player.heal()
          else if (cr.rewardType === 'capture_orb') this.player.addItem(2, 1)
          else if (cr.rewardType === 'essence' && this.player.party[0]) this.player.party[0].gainXp(90)
          SoundFX.playSfx('catch')
          GamepadManager.rumble(180, 0.5, 0.8)
          const cDone = this.activitySystem.recordFishCatch()
          if (cDone) this._grantContractReward(cDone)
          this._toast(
            `${cr.isNewSpecies ? 'NEW SPECIES! ' : ''}${cr.fish.name} (${cr.weight}kg) +${cr.credits}¢`,
            '#FACC15',
          )
          this._emitState()
          this.saveProgress()
        } else if (fishEv?.event === 'escaped') {
          SoundFX.playSfx('ui_back')
        }
        this.events.emit('fishing-update', this.fishingSystem.isActive() ? this._getFishingSnapshot() : null)
      }
      if (CyberRenderer3D.isReady()) this._render3DFrame(delta, 0, false, false)
      return
    }

    if (Phaser.Input.Keyboard.JustDown(this.fKey) || pad.just(GP.SELECT)) {
      this.openFusionLab()
      return
    }
    if (Phaser.Input.Keyboard.JustDown(this.cKey)) {
      this.modalOpen = true
      this.events.emit('open-dex')
      return
    }
    if (pad.just(GP.START)) {
      this.openJournal()
      return
    }
    if (pad.just(GP.L3)) this.triggerScanner()
    if (pad.just(GP.DOWN)) this.advanceTime(3)
    if (pad.just(GP.LEFT)) this.cycleWeather()
    if (pad.just(GP.UP)) this.useArpgPotion()
    if (Phaser.Input.Keyboard.JustDown(this.kKey)) {
      this.saveProgress()
      this._toast('Progress saved!', '#06B6D4')
    }
    // Guide first: while the starting guide runs, Esc ends the guidance,
    // not the session (the guide is an offer, never a cage).
    if (this.startGuide?.active && Phaser.Input.Keyboard.JustDown(this.escKey)) {
      this._endStartGuide(true)
      this._escIgnoreUntil = time + 300
    }
    if (Phaser.Input.Keyboard.JustDown(this.escKey) && time > (this._escIgnoreUntil || 0)) {
      this.saveProgress()
      this.scene.stop('UIScene')
      this.scene.start('MenuScene')
      return
    }

    // Update Vehicles & Enforce Solid Collisions
    for (const v of this.vehicles) {
      if (v.mode === 'traffic') {
        v.updateTraffic(delta, this.mapData, this.vehicles)
        const vc = resolveEntityCollisions(v.x, v.y, 14, this.mapData, this.solidBoxes, TILE_SIZE)
        if (vc.collided) {
          v.setPosition(vc.x, vc.y)
          if (v.turnCooldown <= 0) {
            v.rotation += Math.PI / 2
            v.turnCooldown = 400
          }
        }
      }
    }
    this._updatePedestrians(delta / 1000)
    this._updateWildCreatures(delta / 1000)
    const px = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const py = this.activeVehicle ? this.activeVehicle.y : this.player.y
    for (const enf of this.enforcers) {
      enf.updateEnforcer(delta, px, py)
      const ec = resolveEntityCollisions(enf.x, enf.y, 14, this.mapData, this.solidBoxes, TILE_SIZE)
      if (ec.collided) enf.setPosition(ec.x, ec.y)
      if (!this.activeVehicle && Phaser.Math.Distance.Between(px, py, enf.x, enf.y) < 38) {
        this._triggerEnforcerBattle(enf)
        return
      }
    }

    // Wanted Heat cooldown
    if (this.wantedStars > 0) {
      this.heatCooldown -= delta
      if (this.heatCooldown <= 0) {
        this.wantedStars--
        this.heatCooldown = 18000
        if (this.wantedStars === 0) this._clearHeat()
        else this._toast(`Heat cooled down to ${'★'.repeat(this.wantedStars)}`, '#06B6D4')
        this._emitState()
      }
    }

    // Player or Vehicle Movement (with hard physical building collision clamping)
    let moveNorm = 0
    let drifting = false
    if (this.activeVehicle) {
      const cursors = this.player._cursors
      const wasd = this.player._wasd
      const ctrlRes = this.activeVehicle.updatePlayerControl(delta, cursors, wasd, this.shiftKey.isDown, this.spaceKey.isDown, pad)
      const vc = resolveEntityCollisions(this.activeVehicle.x, this.activeVehicle.y, 16, this.mapData, this.solidBoxes, TILE_SIZE)
      if (vc.collided) {
        this.activeVehicle.setPosition(vc.x, vc.y)
        this.activeVehicle.speed *= 0.35
      }
      this.player.setPosition(this.activeVehicle.x, this.activeVehicle.y)
      if (ctrlRes?.boostedTier > 0) {
        SoundFX.playSfx('drift_boost')
        GamepadManager.rumble(110, 0.35, 0.6)
        this._toast(`DRIFT MINI-TURBO TIER ${ctrlRes.boostedTier}!`, ctrlRes.boostedTier >= 3 ? '#FACC15' : '#22D3EE')
        if (ctrlRes.boostedTier >= 2) {
          this._handleMissionEvents(this.sideMissionSystem.notifyAction('drift_tier'))
        }
      }
      moveNorm = Math.min(1, Math.abs(this.activeVehicle.speed) / 380)
      drifting = (this.spaceKey.isDown || pad.down(GP.B) || pad.down(GP.RB)) && moveNorm > 0.25

      if (!CyberRenderer3D.isReady() && this.activeVehicle.nitro && (time % 60 < 20)) {
        const backX = this.activeVehicle.x - Math.cos(this.activeVehicle.rotation) * 24
        const backY = this.activeVehicle.y - Math.sin(this.activeVehicle.rotation) * 24
        this.exhaustParticles.explode(2, backX, backY)
      }
      if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
        SoundFX.playSfx('horn')
      }
      if (Phaser.Input.Keyboard.JustDown(this.eKey) || pad.just(GP.Y)) {
        this._toggleVehicle()
      }
    } else {
      const camYaw = CyberRenderer3D.isReady() ? CyberRenderer3D.getCameraYaw() : 0
      const moveState = this.player.update(camYaw, delta / 1000, pad)
      // Axis-separated collision: building footprints and solid tiles stop
      // the player per axis, so diagonal movement slides along walls.
      if (moveState.dx || moveState.dy) {
        const pc = moveWithCollision(this.player.x, this.player.y, moveState.dx, moveState.dy, 9, this.mapData, this.solidBoxes, TILE_SIZE)
        if (pc.x !== this.player.x || pc.y !== this.player.y) this.player.setPosition(pc.x, pc.y)
      }
      if (moveState.dashed) {
        SoundFX.playSfx('dash')
        const dodge = this.combat.triggerDodgeRoll(this.player.x, this.player.y, this._getCombatEnemies())
        if (dodge.perfect) {
          SoundFX.playSfx('drift_boost')
          GamepadManager.rumble(130, 0.45, 0.75)
          this._toast('PERFECT DODGE! Cooldowns Halved!', '#FACC15')
        }
      }
      if (moveState.vx !== 0 || moveState.vy !== 0) {
        this.playerHeading = Math.atan2(moveState.vy, moveState.vx)
        moveNorm = moveState.sprinting ? 1.0 : 0.6
      }
      if (!CyberRenderer3D.isReady() && moveState.sprinting && (time % 120 < 22)) {
        this.exhaustParticles.explode(1, this.player.x, this.player.y + 10)
      }

      // Controller Combat & Skill Mapping (Zelda × Diablo)
      if (pad.connected) {
        if (pad.just(GP.X) || pad.just(GP.RB)) {
          this.performArpgSlash()
          GamepadManager.rumble(65, 0.22, 0.38)
        }
        if (pad.just(GP.LT)) this.toggleArpgLock()
        if (pad.just(GP.LB)) this.castArpgSkill(0)
        if (pad.just(GP.RT)) {
          this.castArpgSkill(1)
          GamepadManager.rumble(120, 0.4, 0.65)
        }
        if (pad.just(GP.RIGHT)) this.castArpgSkill(2)
        if (pad.just(GP.Y)) {
          const spot = this.fishingSystem.findNearbySpot(this.player.x, this.player.y, this.mapData)
          if (spot) this.tryFish()
          else this.castArpgSkill(3)
        }
      }

      // Check interactions or nearby cars
      const prompt = this._findBestPrompt()
      this.events.emit('context-prompt', prompt)

      if (Phaser.Input.Keyboard.JustDown(this.eKey) || pad.just(GP.A)) {
        const nearestInteractable = this._findNearestInteractable()
        if (nearestInteractable) {
          nearestInteractable.onInteract()
        } else {
          this._toggleVehicle()
        }
      }
    }

    // Activity System Tick (Street Race checkpoints + Flora respawn)
    const curX = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const curY = this.activeVehicle ? this.activeVehicle.y : this.player.y
    const actEv = this.activitySystem.update(delta / 1000, curX, curY)
    if (actEv?.event === 'checkpoint') {
      SoundFX.playSfx('checkpoint')
      this._toast(`GATE ${actEv.index}/${actEv.total} -> ${actEv.next.label}`, '#22D3EE')
    } else if (actEv?.event === 'race_finish') {
      this.player.credits += actEv.credits
      SoundFX.playSfx('catch')
      this._toast(
        `FINISH! ${actEv.time.toFixed(2)}s [${actEv.tier}] +${actEv.credits}¢${actEv.isRecord ? ' NEW RECORD!' : ''}`,
        '#FACC15',
      )
      if (actEv.completedContract) this._grantContractReward(actEv.completedContract)
      this._emitState()
      this.saveProgress()
    }

    // Side Missions & Real-Time Zelda×Diablo Combat Tick
    const missionEvs = this.sideMissionSystem.update(delta / 1000, curX, curY)
    this._handleMissionEvents(missionEvs)

    const enemies = this._getCombatEnemies()
    this.combat.syncMaxHp(this.player.party[0])
    // Safe first minute: while the starting guide runs, nothing may hurt
    // the player — the combat damage checks all honour this timer.
    if (this.startGuide?.active) this.combat.invulnTimer = Math.max(this.combat.invulnTimer, 0.3)
    const combatEvs = this.combat.update(
      delta / 1000,
      curX,
      curY,
      this.playerHeading,
      enemies,
      this.mapData,
      this.solidBoxes,
      this.player.party[0],
    )
    this._handleArpgCombatResult(combatEvs)
    this.events.emit('combat-update', this.combat.getSnapshot(curX, curY, enemies))
    this._updateStartGuide()

    const activeObjective = this.sideMissionSystem.getActiveObjective()
    const objectiveDistM = activeObjective
      ? Math.round((Math.hypot(activeObjective.x - curX, activeObjective.y - curY) / TILE_SIZE) * 4)
      : 0

    if (time - this._lastTelemetryTime > 85) {
      this._lastTelemetryTime = time
      this.events.emit('telemetry-update', {
        stamina: this.player.stamina,
        maxStamina: this.player.maxStamina,
        isDriving: Boolean(this.activeVehicle),
        speedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 0.38) : 0,
        nitro: Boolean(this.activeVehicle?.nitro),
        cameraYaw: CyberRenderer3D.isReady() ? CyberRenderer3D.getCameraYaw() : 0,
        driftCharge: this.activeVehicle?.driftCharge || 0,
        driftTier: this.activeVehicle?.driftTier || 0,
        boostTimer: this.activeVehicle?.boostTimer || 0,
        raceActive: this.activitySystem.raceActive,
        raceCheckpointIdx: this.activitySystem.raceCheckpointIdx,
        raceTotal: RACE_CHECKPOINTS.length,
        raceElapsed: this.activitySystem.raceElapsed,
        activeContract: this.activitySystem.getActiveContract(),
        activeObjective,
        objectiveDistM,
      })
    }

    this._detectZone()
    if (CyberRenderer3D.isReady()) {
      this._render3DFrame(delta, moveNorm, Boolean(this.activeVehicle?.nitro), drifting)
    }
    void time
  }

  _render3DFrame(deltaMs, speedNorm, nitro, drifting) {
    const px = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const py = this.activeVehicle ? this.activeVehicle.y : this.player.y
    const heading = this.activeVehicle ? this.activeVehicle.rotation : this.playerHeading
    const lead = this.player.party[0]
    if (lead) SpriteForge.ensureCreatureTexture(this, lead)
    const enemies = this._getCombatEnemies()

    CyberRenderer3D.renderWorldFrame(this, {
      deltaMs,
      playerX: px,
      playerY: py,
      heading,
      speedNorm,
      isDriving: Boolean(this.activeVehicle),
      nitro,
      drifting,
      playerHitFlash: this.combat.invulnTimer > 0.25 ? 0.55 : 0,
      bladeSwingTimer: this.combat.swingAnimTimer,
      cycloneActive: this.combat.cycloneTimer > 0,
      atmosphere: this.currentAtmo,
      vehicles: [...this.vehicles, ...this.enforcers],
      enforcers: this.enforcers,
      landmarks: this.landmarks3D,
      chests: this.chests3D,
      npcs: this.npcs3D,
      pedestrians: this.pedestrians,
      wildCreatures: this.wildCreatures,
      leadCreature: lead,
      floraNodes: this.activitySystem.getAvailableFlora(),
      raceCheckpoint: this.activitySystem.getActiveCheckpointWorld(),
      missionBeacon: this._guideBeacon() || this.sideMissionSystem.getActiveObjective(),
      fishing: this._getFishingSnapshot(),
      combat: {
        slashArcs: this.combat.slashArcs,
        shockwaves: this.combat.shockwaves,
        projectiles: this.combat.projectiles,
        lootDrops: this.combat.lootDrops,
        lockedTarget: this.combat.getLockedTarget(enemies),
      },
    })

    for (const lbl of this.projectedLabels) {
      const p = CyberRenderer3D.projectToScreen(lbl.wx, lbl.wy, lbl.wz)
      const inHudSafeZone = p.y < 112
        || p.y > GAME_HEIGHT - 84
        || (p.x > GAME_WIDTH - 208 && p.y < 228)
        || (p.x < 395 && p.y < 126)
      if (p.visible && !inHudSafeZone && p.depth < 22 && p.x > 16 && p.x < GAME_WIDTH - 16) {
        lbl.textObj.setPosition(p.x, p.y).setVisible(true)
        const fade = Phaser.Math.Clamp(1 - (p.depth - 14) / 8, 0.25, 1)
        lbl.textObj.setAlpha(fade)
      } else {
        lbl.textObj.setVisible(false)
      }
    }
  }

  _findNearestInteractable() {
    let best = null
    let bestDist = Infinity
    for (const it of this.interactables) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, it.x, it.y)
      if (d <= it.radius && d < bestDist) {
        bestDist = d
        best = it
      }
    }
    if (!best) {
      const dyn = this.sideMissionSystem.dynamicEvent
      if (dyn && dyn.type === 'airdrop') {
        const dDyn = Phaser.Math.Distance.Between(this.player.x, this.player.y, dyn.x, dyn.y)
        if (dDyn <= 74) {
          bestDist = dDyn
          best = {
            prompt: '[E] Open Supply Airdrop Crate',
            onInteract: () => {
              this._handleMissionEvents(this.sideMissionSystem.notifyAction('loot_airdrop'))
              this.saveProgress()
            },
          }
        }
      }
    }
    if (!best) {
      for (const wc of this.wildCreatures) {
        if (wc.isTrainingDummy) continue // the guide dummy is slashed, never battled via prompt
        const dWc = Phaser.Math.Distance.Between(this.player.x, this.player.y, wc.x, wc.y)
        if (dWc <= 56 && dWc < bestDist) {
          bestDist = dWc
          best = {
            prompt: `[E] Battle ${wc.name} (Lv.${wc.level})`,
            onInteract: () => this._engageRoamingCreature(wc),
          }
        }
      }
    }
    if (!best) {
      for (const fn of this.activitySystem.getAvailableFlora()) {
        if (!fn.ready) continue
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, fn.x, fn.y)
        if (d <= 68 && d < bestDist) {
          bestDist = d
          best = {
            prompt: `[E] Forage ${fn.name} (+${fn.credits}¢)`,
            onInteract: () => {
              const res = this.activitySystem.forageNear(this.player.x, this.player.y)
              if (!res) return
              this.player.credits += res.node.credits
              this.player.addItem(4, 1)
              SoundFX.playSfx('forage')
              this._toast(`Foraged ${res.node.name} (+${res.node.credits}¢ & Nano Patch)`, '#34D399')
              if (res.completedContract) this._grantContractReward(res.completedContract)
              this._emitState()
              this.saveProgress()
            },
          }
        }
      }
    }
    return best
  }

  _findBestPrompt() {
    if (this.fishingSystem.isActive()) return '[SPACE / G] Hook & Reel · [Backspace] Cancel'
    if (this.activeVehicle) return '[E] Exit Vehicle · [SHIFT] Nitro · [SPACE] Drift/Boost'
    const it = this._findNearestInteractable()
    if (it) return it.prompt
    const fishSpot = this.fishingSystem.findNearbySpot(this.player.x, this.player.y, this.mapData)
    if (fishSpot) return `[G] Cast Line — ${fishSpot.name}`
    for (const v of this.vehicles) {
      if (v.mode !== 'enforcer' && Phaser.Math.Distance.Between(this.player.x, this.player.y, v.x, v.y) < 56) {
        return `[E] ${v.mode === 'traffic' ? 'Hijack' : 'Drive'} ${v.vehicleName}`
      }
    }
    return ''
  }

  _detectZone() {
    const px = this.activeVehicle ? this.activeVehicle.x : this.player.x
    const py = this.activeVehicle ? this.activeVehicle.y : this.player.y
    const tx = Math.floor(px / TILE_SIZE)
    const ty = Math.floor(py / TILE_SIZE)

    for (const z of DISTRICTS) {
      if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) {
        if (this.currentZone !== z.name) {
          this.currentZone = z.name
          this.events.emit('zone-change', z.name)
          this._emitState()
        }
        return z
      }
    }
    return DISTRICTS[0]
  }

  _triggerWildEncounter() {
    const alive = this.player.party.some(c => !c.isFainted())
    if (!alive) return
    const district = this._detectZone() || DISTRICTS[0]
    const spId = Phaser.Utils.Array.GetRandom(district.pool)
    const species = creaturesData.find(c => c.id === spId) || creaturesData[0]
    const lv = district.minLv + Math.floor(Math.random() * (district.maxLv - district.minLv + 1))

    this._launchBattle({
      enemyParty: [new Creature(species, lv)],
      isTrainer: false,
      isBoss: false,
      rewardCredits: 25 + lv * 4,
    })
  }

  _launchBattle(opts) {
    if (!this.player.party.some(c => !c.isFainted())) {
      this._toast('All creatures fainted! Visit a Medi-Bay!', '#EF4444')
      return
    }
    this.player.body.setVelocity(0, 0)
    this.projectedLabels.forEach(l => l.textObj.setVisible(false))
    this.events.emit('hud-visible', false)
    this.cameras.main.flash(250, 255, 255, 255)
    this.time.delayedCall(260, () => {
      this.scene.pause('WorldScene')
      this.scene.launch('BattleScene', {
        worldScene: this,
        playerParty: this.player.party,
        inventory: this.player.inventory,
        ...opts,
      })
    })
  }

  _handleBattleEnd(data) {
    this.events.emit('hud-visible', true)
    for (const id of data.seenSpeciesIds || []) {
      if (!this.cyberdex.seen.includes(id)) this.cyberdex.seen.push(id)
    }

    if (data.captured) {
      const storage = this.player.addCreature(data.captured)
      if (!this.cyberdex.caught.includes(data.captured.speciesId)) {
        this.cyberdex.caught.push(data.captured.speciesId)
      }
      this._toast(
        storage.storedIn === 'party'
          ? `${data.captured.name} joined your party!`
          : `Party full! ${data.captured.name} sent to PC Box.`,
        '#10B981'
      )
    }

    if (data.creditsEarned > 0) {
      this.player.credits += data.creditsEarned
    }

    if (data.enforcerRef) {
      const idx = this.enforcers.indexOf(data.enforcerRef)
      if (idx !== -1) this.enforcers.splice(idx, 1)
      data.enforcerRef.destroy()
      if (data.result === 'win') {
        this.wantedStars = Math.max(0, this.wantedStars - 1)
        if (this.wantedStars === 0) this._clearHeat()
      }
    }

    if (data.result === 'win') {
      if (data.isAlpha) {
        this.wildCreatures = this.wildCreatures.filter(w => w.id !== data.roamingId)
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('battle_win'))
        this._handleMissionEvents(this.sideMissionSystem.notifyAction('alpha_win'))
      }
    }

    if (data.result === 'win' && data.bossId) {
      const boss = BOSSES.find(b => b.id === data.bossId)
      if (boss && !this.defeatedBosses.includes(boss.id)) {
        this.defeatedBosses.push(boss.id)
        this.badges.push(boss.badge)
        const bEnt = this.bossEntities.find(be => be.id === boss.id)
        if (bEnt) bEnt.tag.setText(`✓ ${boss.badge}`).setColor('#10B981')
        this._toast(`BADGE EARNED: ${boss.badge}! (${this.badges.length}/5)`, '#FACC15')
        if (this.badges.length >= 5) {
          this._showDialogue('NEON CITY BROADCAST', 'ALL 5 SYNDICATE BOSSES DEFEATED! You are the undisputed Apex Fusion Champion of Neon City!')
        }
      }
    }

    if (data.result === 'lose') {
      this.player.credits = Math.max(0, Math.floor(this.player.credits * 0.9))
      this.player.heal()
      this.player.setPosition(this.respawnX, this.respawnY)
      this._clearHeat()
      this._toast('Evacuated to Medi-Bay. Party restored!', '#EC4899')
    }

    this.events.emit('party-update', this.player.party)
    this._emitState()
    this.saveProgress()
  }

  _toast(text, color = '#06B6D4') {
    this.events.emit('toast', { text, color })
  }

  _emitState() {
    const atmo = this.currentAtmo || this.atmosphere.getState()
    this.events.emit('state-update', {
      zone: this.currentZone || 'Downtown Core',
      credits: this.player.credits,
      badges: this.badges,
      wantedStars: this.wantedStars,
      weather: `${atmo.clockLabel} ${atmo.phaseLabel} · ${atmo.weatherName}`,
      muted: SoundFX.muted,
      cyberdex: this.cyberdex,
      party: this.player.party,
      boxCount: this.player.box.length,
      activeContract: this.activitySystem.getActiveContract(),
    })
  }

  saveProgress() {
    SaveManager.saveGame({
      player: {
        x: this.player.x,
        y: this.player.y,
        zone: this.currentZone,
        credits: this.player.credits,
        playtime: this.playtime,
        respawnX: this.respawnX,
        respawnY: this.respawnY,
        timeOfDay: this.atmosphere.timeOfDay,
        weatherName: this.atmosphere.weatherName,
      },
      party: this.player.party,
      box: this.player.box,
      inventory: this.player.inventory,
      cyberdex: this.cyberdex,
      badges: this.badges,
      lootedChests: this.lootedChests,
      defeatedBosses: this.defeatedBosses,
      fishLog: this.fishingSystem.exportLog(),
      activities: this.activitySystem.exportState(),
      sideMissions: this.sideMissionSystem.exportState(),
    })
  }
}
