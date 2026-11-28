// ─────────────────────────────────────────────
// StartGuide.js — New-player starting sequence (pure state machine)
//
// crystalwizard's teaching: a new player gets ONE thing to do at a time,
// the controls on screen where their eyes already are, and a safe first
// minute. The sequence is an offered path, never a cage: skip() ends it
// from any step (Esc, or walking away from the plaza), and the machine is
// inert until begin() — which is what keeps loaded saves guide-free.
//
//   walk   -> 'reach'   walk to the glowing light marker
//   slash  -> 'slash'   slash a practice dummy that cannot fight back
//   pickup -> 'pickup'  pick up the cache placed nearby
// ─────────────────────────────────────────────

export const START_GUIDE_STEPS = [
  { id: 'walk', objective: 'Walk to the light', hint: 'Move: WASD or Arrow Keys' },
  { id: 'slash', objective: 'Slash the training dummy', hint: 'Slash: Space or Click' },
  { id: 'pickup', objective: 'Pick up the glowing cache', hint: 'Walk into it to pick it up' },
]

const ADVANCE_EVENTS = { walk: 'reach', slash: 'slash', pickup: 'pickup' }

export class StartGuide {
  constructor() {
    this.stepIndex = -1
    this.skipped = false
    this.finished = false
  }

  get active() {
    return this.stepIndex >= 0 && !this.finished
  }

  get step() {
    return this.active ? START_GUIDE_STEPS[this.stepIndex] : null
  }

  begin() {
    if (this.stepIndex !== -1 || this.finished) return false
    this.stepIndex = 0
    return true
  }

  // Only the current step's own event advances the sequence; anything
  // out of order is ignored so the player is handed one thing at a time.
  advance(event) {
    if (!this.active) return false
    if (ADVANCE_EVENTS[START_GUIDE_STEPS[this.stepIndex].id] !== event) return false
    this.stepIndex++
    if (this.stepIndex >= START_GUIDE_STEPS.length) this.finished = true
    return true
  }

  skip() {
    if (!this.active) return false
    this.skipped = true
    this.finished = true
    return true
  }
}
