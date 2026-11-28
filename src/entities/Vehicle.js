// ─────────────────────────────────────────────
// Vehicle.js — GTA 1/2 Top-Down Driveable Vehicles, Traffic & NCPD Enforcers
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { TILES, TILE_SIZE, MAP_WIDTH, MAP_HEIGHT } from '../config.js'

const VEHICLE_STATS = {
  car_cruiser:  { name: 'Synth Cruiser',     maxSpeed: 360, accel: 340, turnRate: 3.1, nitroMax: 470 },
  car_muscle:   { name: 'Syndicate Muscle',  maxSpeed: 340, accel: 360, turnRate: 2.8, nitroMax: 455 },
  car_bike:     { name: 'Neon Cybercycle',   maxSpeed: 390, accel: 420, turnRate: 3.8, nitroMax: 500 },
  car_enforcer: { name: 'NCPD Enforcer',     maxSpeed: 335, accel: 310, turnRate: 3.0, nitroMax: 430 },
  car_truck:    { name: 'Heavy Cyber-Rig',   maxSpeed: 280, accel: 240, turnRate: 2.2, nitroMax: 370 },
}

export default class Vehicle extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, textureKey = 'car_cruiser', mode = 'parked', angle = 0) {
    super(scene, x, y, textureKey)
    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.vehicleKey = textureKey
    this.stats = VEHICLE_STATS[textureKey] || VEHICLE_STATS.car_cruiser
    this.vehicleName = this.stats.name
    this.mode = mode // 'parked' | 'traffic' | 'enforcer' | 'player'
    this.speed = 0
    this.nitro = false
    this.driftCharge = 0
    this.driftTier = 0
    this.boostTimer = 0
    this._wasDrifting = false
    this.turnCooldown = 0
    this.flashTimer = 0
    this.setRotation(angle)
    this.setDepth(6)
    this.setCollideWorldBounds(true)
    this.body.setSize(28, 18)
    this.body.setBounce(0.35)
    this.body.setDrag(120, 120)

    if (mode === 'traffic') {
      this.speed = 115
    }
  }

  updateTraffic(delta, mapData, otherVehicles = []) {
    if (this.mode !== 'traffic') return
    const dt = delta / 1000
    this.turnCooldown = Math.max(0, this.turnCooldown - delta)

    // Anti-pileup spacing: brake smoothly if another car is directly ahead
    let speedMult = 1.0
    const fx = Math.cos(this.rotation)
    const fz = Math.sin(this.rotation)
    for (const o of otherVehicles) {
      if (o === this) continue
      const dx = o.x - this.x
      const dy = o.y - this.y
      const distSq = dx * dx + dy * dy
      if (distSq > 0.1 && distSq < 54 * 54) {
        const dot = (dx * fx + dy * fz) / Math.sqrt(distSq)
        if (dot > 0.72) {
          speedMult = distSq < 34 * 34 ? 0.08 : 0.42
          break
        }
      }
    }

    const lookDist = 34
    const nx = this.x + fx * lookDist
    const ny = this.y + fz * lookDist
    const tx = Math.floor(nx / TILE_SIZE)
    const ty = Math.floor(ny / TILE_SIZE)

    const blocked =
      tx < 1 || tx >= MAP_WIDTH - 1 ||
      ty < 1 || ty >= MAP_HEIGHT - 1 ||
      mapData[ty]?.[tx] === TILES.WALL ||
      mapData[ty]?.[tx] === TILES.WATER ||
      mapData[ty]?.[tx] === TILES.GRASS

    if (blocked && this.turnCooldown <= 0) {
      const turn = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2
      this.rotation += turn
      this.turnCooldown = 450
    } else if (!blocked && Math.random() < 0.008 && this.turnCooldown <= 0) {
      if (mapData[ty]?.[tx] === TILES.ROAD || mapData[ty]?.[tx] === TILES.CROSSWALK) {
        const turn = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2
        const checkX = Math.floor((this.x + Math.cos(this.rotation + turn) * TILE_SIZE) / TILE_SIZE)
        const checkY = Math.floor((this.y + Math.sin(this.rotation + turn) * TILE_SIZE) / TILE_SIZE)
        if (mapData[checkY]?.[checkX] === TILES.ROAD) {
          this.rotation += turn
          this.turnCooldown = 900
        }
      }
    }

    const vx = Math.cos(this.rotation) * this.speed * speedMult
    const vy = Math.sin(this.rotation) * this.speed * speedMult
    this.body.setVelocity(vx, vy)
    void dt
  }

  updateEnforcer(delta, playerX, playerY) {
    if (this.mode !== 'enforcer') return
    const targetAngle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY)
    const diff = Phaser.Math.Angle.Wrap(targetAngle - this.rotation)
    const dt = delta / 1000
    this.rotation += Phaser.Math.Clamp(diff, -2.5 * dt, 2.5 * dt)

    const chaseSpeed = 230
    this.body.setVelocity(Math.cos(this.rotation) * chaseSpeed, Math.sin(this.rotation) * chaseSpeed)

    // Flashing red/blue tint pulse
    this.flashTimer += delta
    if (this.flashTimer > 220) {
      this.flashTimer = 0
      this._lightPhase = !this._lightPhase
      this.setTint(this._lightPhase ? 0x93c5fd : 0xfca5a5)
    }
  }

  updatePlayerControl(delta, cursors, wasd, shiftDown, spaceDown, pad = null) {
    if (this.mode !== 'player') return { boostedTier: 0 }
    const dt = delta / 1000
    const gpGas = Boolean(pad?.connected && (pad.rt > 0.15 || pad.down(0)))
    const gpBrake = Boolean(pad?.connected && pad.lt > 0.15)
    const gpDrift = Boolean(pad?.connected && (pad.down(1) || pad.down(5)))
    const gpNitro = Boolean(pad?.connected && (pad.down(4) || pad.down(2)))
    const gpSteer = pad?.connected ? (pad.lx || (pad.down(14) ? -1 : pad.down(15) ? 1 : 0)) : 0

    const up = cursors.up.isDown || wasd.up.isDown || gpGas
    const down = cursors.down.isDown || wasd.down.isDown || gpBrake
    const left = cursors.left.isDown || wasd.left.isDown
    const right = cursors.right.isDown || wasd.right.isDown
    const activeDrift = Boolean(spaceDown || gpDrift)
    const activeShift = Boolean(shiftDown || gpNitro)

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt)
    }

    const isDrifting = Boolean(activeDrift && Math.abs(this.speed) > 95)
    let boostedTier = 0
    if (isDrifting) {
      this.driftCharge = Math.min(2.4, this.driftCharge + dt)
      this.driftTier = this.driftCharge >= 1.75 ? 3 : this.driftCharge >= 0.95 ? 2 : this.driftCharge >= 0.35 ? 1 : 0
    } else {
      if (this._wasDrifting && this.driftTier > 0) {
        boostedTier = this.driftTier
        this.boostTimer = 0.65 + boostedTier * 0.45
        this.speed = Math.max(this.speed, this.stats.nitroMax + boostedTier * 28)
      }
      this.driftCharge = 0
      this.driftTier = 0
    }
    this._wasDrifting = isDrifting

    this.nitro = Boolean((activeShift && up) || this.boostTimer > 0)
    const extraBoost = this.boostTimer > 0 ? 95 : 0
    const maxFwd = (this.nitro ? this.stats.nitroMax : this.stats.maxSpeed) + extraBoost
    const accel = this.nitro ? this.stats.accel * 1.6 : this.stats.accel

    if (up || this.boostTimer > 0) {
      this.speed = Math.min(maxFwd, this.speed + accel * dt)
    } else if (down) {
      this.speed = Math.max(-150, this.speed - accel * 1.2 * dt)
    } else {
      const drag = activeDrift ? 240 : 180
      if (Math.abs(this.speed) <= drag * dt) this.speed = 0
      else this.speed -= Math.sign(this.speed) * drag * dt
    }

    const steerFactor = Math.min(1, Math.abs(this.speed) / 90)
    const dirSign = this.speed >= -5 ? 1 : -1
    const driftBoost = activeDrift ? 1.38 : 1.0
    const steerInput = (right ? 1 : 0) - (left ? 1 : 0) + gpSteer
    if (Math.abs(steerInput) > 0.02) {
      this.rotation += Phaser.Math.Clamp(steerInput, -1, 1) * this.stats.turnRate * driftBoost * steerFactor * dirSign * dt
    }

    const targetVx = Math.cos(this.rotation) * this.speed
    const targetVy = Math.sin(this.rotation) * this.speed
    const grip = activeDrift ? 0.14 : 0.32
    const newVx = Phaser.Math.Linear(this.body.velocity.x, targetVx, grip)
    const newVy = Phaser.Math.Linear(this.body.velocity.y, targetVy, grip)
    this.body.setVelocity(newVx, newVy)
    return { boostedTier }
  }
}
