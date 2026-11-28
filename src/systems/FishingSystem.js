import fishData from '../data/fish.json' with { type: 'json' }
import { MAP_WIDTH, MAP_HEIGHT, TILES, TILE_SIZE } from '../config.js'

export const FISH_SPECIES = fishData

export const FISHING_PIERS = [
  { id: 'downtown_koi', name: 'Downtown Lotus Basin', zone: 'koi_pond', tx: 16, ty: 17, castDx: -1, castDy: 0 },
  { id: 'park_koi', name: 'Neon Park Koi Bridge', zone: 'park_pond', tx: 55, ty: 16, castDx: 0, castDy: 1 },
  { id: 'north_pier', name: 'Harbor North Pier', zone: 'harbor', tx: 83, ty: 23, castDx: 1, castDy: 0 },
  { id: 'deep_pier', name: 'Deepwater Triton Pier', zone: 'deep_pier', tx: 83, ty: 37, castDx: 1, castDy: 0 },
  { id: 'sunfall_cast', name: 'Sunfall Shores Cast', zone: 'harbor', tx: 80, ty: 95, castDx: 0, castDy: 1 },
  { id: 'isle_pier', name: 'Isle of Tides South Pier', zone: 'deep_pier', tx: 70, ty: 102, castDx: 0, castDy: 1 },
]

const RARITY_WEIGHT = {
  Common: 44,
  Uncommon: 28,
  Rare: 16,
  Epic: 9,
  Legendary: 3,
}

export class FishingSystem {
  constructor(savedLog = null) {
    this.log = {
      catches: { ...(savedLog?.catches || {}) },
      bestWeight: { ...(savedLog?.bestWeight || {}) },
      totalCaught: savedLog?.totalCaught || 0,
      totalWeight: savedLog?.totalWeight || 0,
    }
    this.resetSession()
  }

  resetSession() {
    this.state = 'idle' // idle | casting | waiting | bite | reeling | caught | escaped
    this.zone = 'koi_pond'
    this.pierId = null
    this.targetFish = null
    this.castTimer = 0
    this.biteTimer = 0
    this.biteWindow = 0
    this.hookZonePos = 0.45
    this.hookZoneVel = 0
    this.hookZoneWidth = 0.28
    this.fishPos = 0.5
    this.fishVel = 0
    this.fishTarget = 0.5
    this.fishRetargetTimer = 0
    this.progress = 0.32
    this.tension = 0.15
    this.reelingInput = false
    this.bobberPos = null // { x, y, z }
    this.lastCatch = null
    this.message = ''
  }

  isActive() {
    return this.state !== 'idle'
  }

  findNearbySpot(px, py, mapGrid) {
    const tx = Math.floor(px / TILE_SIZE)
    const ty = Math.floor(py / TILE_SIZE)

    for (const pier of FISHING_PIERS) {
      const dist = Math.hypot(tx - pier.tx, ty - pier.ty)
      if (dist <= 3.2) {
        return {
          zone: pier.zone,
          name: pier.name,
          pierId: pier.id,
          bobberPos: {
            x: (pier.tx + pier.castDx * 2.1 + 0.5) * TILE_SIZE,
            y: (pier.ty + pier.castDy * 2.1 + 0.5) * TILE_SIZE,
          },
        }
      }
    }

    if (mapGrid) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = tx + dx
          const ny = ty + dy
          if (nx >= 0 && nx < MAP_WIDTH && ny >= 0 && ny < MAP_HEIGHT) {
            if (mapGrid[ny]?.[nx] === TILES.WATER) {
              const zone = nx >= 80 ? 'harbor' : nx >= 45 ? 'park_pond' : 'koi_pond'
              return {
                zone,
                name: zone === 'harbor' ? 'Waterfront Edge' : zone === 'park_pond' ? 'Neon Park Pond' : 'Downtown Koi Pond',
                pierId: 'shore',
                bobberPos: {
                  x: (nx + 0.5) * TILE_SIZE,
                  y: (ny + 0.5) * TILE_SIZE,
                },
              }
            }
          }
        }
      }
    }
    return null
  }

  pickFish(zone = 'koi_pond', weatherState = 'clear', nightFactor = 0, rng = Math.random) {
    const isNight = nightFactor >= 0.45
    let candidates = FISH_SPECIES.filter(
      (f) => f.zones.includes(zone) && (!f.nightOnly || isNight),
    )
    if (candidates.length === 0) {
      candidates = FISH_SPECIES.filter((f) => f.zones.includes(zone))
    }
    if (candidates.length === 0) {
      candidates = FISH_SPECIES.slice(0, 3)
    }

    const weighted = candidates.map((f) => {
      let w = RARITY_WEIGHT[f.rarity] || 10
      if (f.weatherBoost && f.weatherBoost.includes(weatherState)) {
        w *= 1.85
      }
      if (f.nightOnly && isNight) {
        w *= 1.45
      }
      return { fish: f, weight: w }
    })

    const total = weighted.reduce((acc, item) => acc + item.weight, 0)
    let roll = rng() * total
    for (const item of weighted) {
      roll -= item.weight
      if (roll <= 0) return item.fish
    }
    return weighted[weighted.length - 1].fish
  }

  startCast(zone = 'koi_pond', weatherState = 'clear', nightFactor = 0, bobberPos = { x: 0, y: 0 }, pierId = 'shore', rng = Math.random) {
    this.resetSession()
    this.state = 'casting'
    this.zone = zone
    this.pierId = pierId
    this.bobberPos = { x: bobberPos.x, y: bobberPos.y }
    this.targetFish = this.pickFish(zone, weatherState, nightFactor, rng)
    this.castTimer = 0.25
    this.biteTimer = 1.3 + rng() * 1.9
    this.biteWindow = 2.0
    this.message = 'Casting line...'
    return { event: 'cast', targetFish: this.targetFish }
  }

  pressAction(held = true) {
    if (this.state === 'waiting' || this.state === 'casting') {
      this.state = 'escaped'
      this.message = 'Reeled in too early!'
      return { event: 'escaped', reason: 'early' }
    }
    if (this.state === 'bite') {
      this.beginReeling()
      this.reelingInput = !!held
      return { event: 'hooked', fish: this.targetFish }
    }
    if (this.state === 'reeling') {
      this.reelingInput = !!held
      return { event: 'reeling' }
    }
    if (this.state === 'caught' || this.state === 'escaped') {
      this.resetSession()
      return { event: 'closed' }
    }
    return null
  }

  beginReeling() {
    const diff = this.targetFish?.difficulty || 1
    this.state = 'reeling'
    this.hookZoneWidth = Math.max(0.15, 0.34 - (diff - 1) * 0.036)
    this.hookZonePos = 0.42
    this.hookZoneVel = 0
    this.fishPos = 0.45
    this.fishVel = 0
    this.fishTarget = 0.55
    this.fishRetargetTimer = 0.45
    this.progress = 0.34
    this.tension = 0.18
    this.message = `Hooked ${this.targetFish?.name || 'a catch'}! Hold SPACE/Click to keep bar aligned!`
  }

  update(dt, held = false, rng = Math.random) {
    if (this.state === 'idle') return null
    const step = Math.min(0.05, Math.max(0.001, dt))

    if (this.state === 'casting') {
      this.castTimer -= step
      if (this.castTimer <= 0) {
        this.state = 'waiting'
        this.message = 'Waiting for a bite...'
        return { event: 'waiting' }
      }
      return null
    }

    if (this.state === 'waiting') {
      this.biteTimer -= step
      if (this.biteTimer <= 0) {
        this.state = 'bite'
        this.biteWindow = 2.1
        this.message = 'BITE! Press SPACE / [G] / Click to hook!'
        return { event: 'bite' }
      }
      return null
    }

    if (this.state === 'bite') {
      this.biteWindow -= step
      if (this.biteWindow <= 0) {
        this.state = 'escaped'
        this.message = `${this.targetFish?.name || 'Catch'} slipped off the hook!`
        return { event: 'escaped', reason: 'timeout' }
      }
      return null
    }

    if (this.state === 'reeling') {
      this.reelingInput = !!held
      const halfW = this.hookZoneWidth * 0.5

      // Player sweet-spot bar physics
      const accel = this.reelingInput ? 2.4 : -1.85
      this.hookZoneVel = Math.max(-0.95, Math.min(0.95, this.hookZoneVel + accel * step))
      this.hookZonePos += this.hookZoneVel * step
      if (this.hookZonePos < halfW) {
        this.hookZonePos = halfW
        this.hookZoneVel = Math.max(0, this.hookZoneVel * -0.2)
      } else if (this.hookZonePos > 1 - halfW) {
        this.hookZonePos = 1 - halfW
        this.hookZoneVel = Math.min(0, this.hookZoneVel * -0.2)
      }

      // Fish AI darting movement scaled by difficulty
      const diff = this.targetFish?.difficulty || 1
      this.fishRetargetTimer -= step
      if (this.fishRetargetTimer <= 0) {
        this.fishRetargetTimer = Math.max(0.32, 1.05 - diff * 0.14) + rng() * 0.35
        this.fishTarget = 0.1 + rng() * 0.8
      }
      const maxSpeed = 0.24 + diff * 0.085
      const delta = this.fishTarget - this.fishPos
      this.fishVel += Math.sign(delta) * Math.min(Math.abs(delta) * 4.5, maxSpeed * 3.0) * step
      this.fishVel *= Math.pow(0.25, step)
      this.fishPos = Math.max(0.06, Math.min(0.94, this.fishPos + this.fishVel * step))

      // Progress & tension update
      const aligned = Math.abs(this.fishPos - this.hookZonePos) <= halfW + 0.025
      if (aligned) {
        this.progress += step * (0.38 - (diff - 1) * 0.025)
        this.tension = Math.max(0.08, this.tension - step * 0.35)
      } else {
        this.progress -= step * (0.16 + (diff - 1) * 0.025)
        this.tension = Math.min(1.0, this.tension + step * 0.42)
      }

      if (this.progress >= 1.0) {
        return this._resolveCatch(rng)
      }
      if (this.progress <= 0) {
        this.state = 'escaped'
        this.message = 'Line snapped! Catch escaped.'
        return { event: 'escaped', reason: 'lost_progress' }
      }
    }

    return null
  }

  _resolveCatch(rng = Math.random) {
    const fish = this.targetFish
    const weight = Number(
      (fish.minWeight + rng() * (fish.maxWeight - fish.minWeight)).toFixed(2),
    )
    const prevCount = this.log.catches[fish.id] || 0
    const prevBest = this.log.bestWeight[fish.id] || 0
    const isNewSpecies = prevCount === 0
    const isNewRecord = weight > prevBest

    this.log.catches[fish.id] = prevCount + 1
    this.log.bestWeight[fish.id] = Math.max(prevBest, weight)
    this.log.totalCaught += 1
    this.log.totalWeight = Number((this.log.totalWeight + weight).toFixed(2))

    this.state = 'caught'
    this.progress = 1
    this.lastCatch = {
      fish,
      weight,
      isNewSpecies,
      isNewRecord,
      credits: fish.credits,
      rewardType: fish.rewardType,
    }
    this.message = `CAUGHT ${fish.name} (${weight} kg)! +₩${fish.credits}`
    return { event: 'caught', catchResult: this.lastCatch }
  }

  cancel() {
    this.resetSession()
  }

  getSpeciesProgress() {
    let discovered = 0
    const entries = FISH_SPECIES.map((fish) => {
      const count = this.log.catches[fish.id] || 0
      if (count > 0) discovered += 1
      return {
        ...fish,
        caughtCount: count,
        bestWeight: this.log.bestWeight[fish.id] || 0,
        discovered: count > 0,
      }
    })
    return {
      discovered,
      total: FISH_SPECIES.length,
      totalCaught: this.log.totalCaught,
      totalWeight: this.log.totalWeight,
      entries,
    }
  }

  exportLog() {
    return {
      catches: { ...this.log.catches },
      bestWeight: { ...this.log.bestWeight },
      totalCaught: this.log.totalCaught,
      totalWeight: this.log.totalWeight,
    }
  }
}
