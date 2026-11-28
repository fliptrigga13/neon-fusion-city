// ─────────────────────────────────────────────
// Player.js — Player sprite with directional visuals,
// sprint, party, PC box, credits, and inventory.
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { PLAYER_SPEED, PLAYER_SPRINT_SPEED } from '../config.js'

export default class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'player_down')

    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.body.setSize(14, 14)
    this.body.setOffset(9, 13)

    this.speed = PLAYER_SPEED
    this.sprintSpeed = PLAYER_SPRINT_SPEED
    this.stamina = 100
    this.maxStamina = 100
    this.dashTimer = 0
    this.dashCooldown = 0
    this.dashVx = 0
    this.dashVy = 1
    this._prevShift = false
    this.party = []
    this.box = []
    this.inventory = {}
    this.credits = 200
    this.inVehicle = false

    this._cursors = scene.input.keyboard.createCursorKeys()
    this._wasd = scene.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    })
    this._shift = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT)

    this.setDepth(8)
  }

  update(cameraYaw = 0, dtSec = 0.016, pad = null) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec))
    this.dashCooldown = Math.max(0, this.dashCooldown - dt)
    if (this.inVehicle) {
      this.body.setVelocity(0, 0)
      this._prevShift = this._shift.isDown
      return { vx: 0, vy: 0, dx: 0, dy: 0, sprinting: false, dashed: false, stamina: this.stamina }
    }

    const cursors = this._cursors
    const wasd = this._wasd

    let ix = 0
    let iy = 0

    if (cursors.left.isDown || wasd.left.isDown) ix -= 1
    if (cursors.right.isDown || wasd.right.isDown) ix += 1
    if (cursors.up.isDown || wasd.up.isDown) iy -= 1
    if (cursors.down.isDown || wasd.down.isDown) iy += 1

    if (pad?.connected) {
      if (Math.abs(pad.lx) > 0.01) ix += pad.lx
      if (Math.abs(pad.ly) > 0.01) iy += pad.ly
    }

    const rawMag = Math.hypot(ix, iy)
    const analogScale = rawMag > 0.001 ? Math.min(1, rawMag) : 0
    const fwd = -iy
    const strafe = ix
    let vx = fwd * Math.sin(cameraYaw) + strafe * Math.cos(cameraYaw)
    let vy = -fwd * Math.cos(cameraYaw) + strafe * Math.sin(cameraYaw)

    const mag = Math.hypot(vx, vy)
    if (mag > 0.001) {
      vx = (vx / mag) * analogScale
      vy = (vy / mag) * analogScale
      this.dashVx = vx / analogScale
      this.dashVy = vy / analogScale
    }

    const shiftDown = this._shift.isDown || Boolean(pad?.down(1))
    const shiftTap = (shiftDown && !this._prevShift) || Boolean(pad?.just(1))
    this._prevShift = shiftDown

    let dashed = false
    if (shiftTap && this.dashCooldown <= 0 && this.stamina >= 28 && mag > 0.001) {
      this.stamina = Math.max(0, this.stamina - 28)
      this.dashTimer = 0.16
      this.dashCooldown = 0.45
      dashed = true
    }

    let sprinting = false
    let activeSpeed = this.speed
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt)
      activeSpeed = this.sprintSpeed * 2.15
      vx = this.dashVx
      vy = this.dashVy
      sprinting = true
    } else if (shiftDown && mag > 0.001 && this.stamina > 2) {
      sprinting = true
      activeSpeed = this.sprintSpeed
      this.stamina = Math.max(0, this.stamina - 14 * dt)
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt)
    }

    // Kinematic movement: WorldScene integrates this frame's displacement
    // through moveWithCollision (axis-separated, so walls stop the player
    // and the free axis slides). The arcade body stays parked — it no
    // longer carries the player, so nothing can push through a wall.
    this.body.setVelocity(0, 0)
    const dx = vx * activeSpeed * dt
    const dy = vy * activeSpeed * dt

    if (Math.abs(vx) > Math.abs(vy)) {
      this.setTexture(vx < 0 ? 'player_left' : 'player_right')
    } else if (vy !== 0) {
      this.setTexture(vy < 0 ? 'player_up' : 'player_down')
    }

    return { vx, vy, dx, dy, sprinting, dashed, stamina: this.stamina }
  }

  addCreature(creature) {
    if (this.party.length < 6) {
      this.party.push(creature)
      return { storedIn: 'party' }
    }
    this.box.push(creature)
    return { storedIn: 'box' }
  }

  removeCreature(index) {
    if (index < 0 || index >= this.party.length) return null
    return this.party.splice(index, 1)[0]
  }

  heal() {
    this.party.forEach(c => {
      c.currentHp = c.maxHp
      c.status = null
    })
  }

  addItem(itemId, qty = 1) {
    this.inventory[itemId] = (this.inventory[itemId] || 0) + qty
  }

  useItem(itemId) {
    if (!this.inventory[itemId] || this.inventory[itemId] <= 0) return false
    this.inventory[itemId]--
    if (this.inventory[itemId] === 0) delete this.inventory[itemId]
    return true
  }
}
