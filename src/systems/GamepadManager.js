// ─────────────────────────────────────────────
// GamepadManager.js — Standard W3C Gamepad API Manager
// Zero-config support for Xbox, PlayStation, Switch Pro & Generic Controllers:
// Analog Sticks + Radial Deadzone, Edge-Triggered Buttons, Analog Triggers, & Haptic Rumble.
// ─────────────────────────────────────────────

export const GP = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
}

function applyDeadzone(v, dz = 0.18) {
  if (Math.abs(v) < dz) return 0
  const sign = v < 0 ? -1 : 1
  return sign * Math.min(1, (Math.abs(v) - dz) / (1 - dz))
}

export class GamepadManagerClass {
  constructor() {
    this.connected = false
    this.id = ''
    this.padIndex = -1
    this.prevButtons = new Uint8Array(20)
    this.currButtons = new Uint8Array(20)
    this.justButtons = new Uint8Array(20)
    this.axes = [0, 0, 0, 0]
    this.lt = 0
    this.rt = 0
    this.justConnected = false
    this._navCooldown = 0
    this._lastPollTime = 0
    this._eventsHooked = false
    this._hookEvents()
  }

  _hookEvents() {
    if (this._eventsHooked || typeof window === 'undefined') return
    this._eventsHooked = true
    window.addEventListener('gamepadconnected', (e) => {
      if (e.gamepad) {
        this.connected = true
        this.id = e.gamepad.id || 'Controller'
        this.padIndex = e.gamepad.index
      }
    })
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad && e.gamepad.index === this.padIndex) {
        this.connected = false
        this.padIndex = -1
      }
    })
  }

  _findActivePad(externalPads = null) {
    let pads = externalPads
    if (!pads) {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null
      pads = navigator.getGamepads()
    }
    if (!pads) return null
    if (this.padIndex >= 0 && pads[this.padIndex]?.connected !== false && pads[this.padIndex]) {
      return pads[this.padIndex]
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i]
      if (p && p.connected !== false) return p
    }
    return null
  }

  poll(externalPads = null, nowMs = null) {
    const now = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now())
    const dt = this._lastPollTime > 0 ? Math.min(0.1, Math.max(0.001, (now - this._lastPollTime) / 1000)) : 0.016
    this._lastPollTime = now
    this._navCooldown = Math.max(0, this._navCooldown - dt)

    const gp = this._findActivePad(externalPads)
    const wasConnected = this.connected
    this.justConnected = false

    if (!gp) {
      this.connected = false
      this.id = ''
      this.padIndex = -1
      this.prevButtons.fill(0)
      this.currButtons.fill(0)
      this.justButtons.fill(0)
      this.axes = [0, 0, 0, 0]
      this.lt = 0
      this.rt = 0
      return this._snapshot(0, 0)
    }

    this.connected = true
    this.id = gp.id || 'Controller'
    this.padIndex = gp.index ?? 0
    if (!wasConnected) this.justConnected = true

    const btns = gp.buttons || []
    for (let i = 0; i < 20; i++) {
      this.prevButtons[i] = this.currButtons[i]
      const b = btns[i]
      const pressed = b ? (typeof b === 'object' ? (Boolean(b.pressed) || (b.value || 0) > 0.45) : Boolean(b)) : false
      this.currButtons[i] = pressed ? 1 : 0
      this.justButtons[i] = pressed && !this.prevButtons[i] ? 1 : 0
    }

    const rawAxes = gp.axes || []
    this.axes = [
      applyDeadzone(rawAxes[0] || 0),
      applyDeadzone(rawAxes[1] || 0),
      applyDeadzone(rawAxes[2] || 0),
      applyDeadzone(rawAxes[3] || 0),
    ]
    this.lt = btns[GP.LT] ? (typeof btns[GP.LT] === 'object' ? (btns[GP.LT].value || (btns[GP.LT].pressed ? 1 : 0)) : 0) : 0
    this.rt = btns[GP.RT] ? (typeof btns[GP.RT] === 'object' ? (btns[GP.RT].value || (btns[GP.RT].pressed ? 1 : 0)) : 0) : 0

    // Edge/repeat-throttled menu navigation from Left Stick + D-Pad
    let rawNavX = this.currButtons[GP.RIGHT] ? 1 : this.currButtons[GP.LEFT] ? -1 : (this.axes[0] > 0.55 ? 1 : this.axes[0] < -0.55 ? -1 : 0)
    let rawNavY = this.currButtons[GP.DOWN] ? 1 : this.currButtons[GP.UP] ? -1 : (this.axes[1] > 0.55 ? 1 : this.axes[1] < -0.55 ? -1 : 0)
    let navX = 0
    let navY = 0
    if ((rawNavX !== 0 || rawNavY !== 0) && this._navCooldown <= 0) {
      navX = rawNavX
      navY = rawNavY
      this._navCooldown = 0.22
    } else if (rawNavX === 0 && rawNavY === 0) {
      this._navCooldown = 0
    }

    return this._snapshot(navX, navY)
  }

  _snapshot(navX, navY) {
    return {
      connected: this.connected,
      justConnected: this.justConnected,
      id: this.id,
      lx: this.axes[0],
      ly: this.axes[1],
      rx: this.axes[2],
      ry: this.axes[3],
      lt: this.lt,
      rt: this.rt,
      navX,
      navY,
      down: (idx) => Boolean(this.currButtons[idx]),
      just: (idx) => Boolean(this.justButtons[idx]),
    }
  }

  rumble(durationMs = 85, weak = 0.28, strong = 0.48, externalPads = null) {
    const gp = this._findActivePad(externalPads)
    if (!gp) return false
    try {
      const act = gp.vibrationActuator
      if (act && typeof act.playEffect === 'function') {
        act.playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.max(0, Math.min(1, weak)),
          strongMagnitude: Math.max(0, Math.min(1, strong)),
        }).catch(() => {})
        return true
      }
    } catch { /* ignore unsupported haptic driver */ }
    return false
  }
}

const GamepadManager = new GamepadManagerClass()
export default GamepadManager
