import { TILE_SIZE } from '../config.js'

export const SIDE_MISSIONS = [
  {
    id: 'ramen_express',
    title: 'Midnight Ramen Express',
    giverName: 'Chef Kenji',
    giverTx: 13,
    giverTy: 13,
    description: 'Deliver steaming Neo-Ramen bowls to 2 district hungry engineers before they cool.',
    timedSeconds: 120,
    rewardCredits: 950,
    rewardText: '+₩950 & 2 Hyper-Tonics',
    color: '#fb923c',
    steps: [
      { kind: 'waypoint', label: 'Deliver Bowl #1 -> Neon Park Engineer', tx: 52, ty: 15, radiusTiles: 2.8 },
      { kind: 'waypoint', label: 'Deliver Bowl #2 -> Harbor Dock Chief', tx: 81, ty: 24, radiusTiles: 3.0 },
    ],
  },
  {
    id: 'stray_voltix',
    title: 'Overcharged Rogue Voltix',
    giverName: 'Officer Vance',
    giverTx: 19,
    giverTy: 13,
    description: 'Track down & defeat the malfunctioning Alpha Voltix discharging near Industrial Sector.',
    timedSeconds: 0,
    rewardCredits: 1200,
    rewardText: '+₩1200 & 1 Ultra Orb',
    color: '#22d3ee',
    steps: [
      { kind: 'battle_target', label: 'Neutralize Rogue Voltix (lv 9)', tx: 36, ty: 44, radiusTiles: 3.2, creatureId: 1, level: 9 },
    ],
  },
  {
    id: 'courier_drop',
    title: 'Encrypted Blackbox Relay',
    giverName: 'Fixer Jin',
    giverTx: 18,
    giverTy: 18,
    description: 'Retrieve 2 dead-drop microdrives across Midtown and relay back to Downtown.',
    timedSeconds: 0,
    rewardCredits: 1050,
    rewardText: '+₩1050 & +140 XP',
    color: '#a855f7',
    steps: [
      { kind: 'waypoint', label: 'Secure Relay A -> Sunset Strip Alley', tx: 18, ty: 44, radiusTiles: 2.8 },
      { kind: 'waypoint', label: 'Secure Relay B -> Skyspire Terrace', tx: 66, ty: 18, radiusTiles: 2.8 },
      { kind: 'waypoint', label: 'Return Blackbox -> Fixer Jin', tx: 18, ty: 18, radiusTiles: 2.6 },
    ],
  },
  {
    id: 'smuggler_chase',
    title: 'Syndicate Courier Intercept',
    giverName: 'Ranger Ada',
    giverTx: 49,
    giverTy: 16,
    description: 'Intercept the fleeing syndicate muscle car near the Waterfront Avenue loop.',
    timedSeconds: 0,
    rewardCredits: 1350,
    rewardText: '+₩1350 & 1 Rare Capsule',
    color: '#ec4899',
    steps: [
      { kind: 'intercept', label: 'Intercept Syndicate Car on East Ave', tx: 78, ty: 32, radiusTiles: 3.8 },
    ],
  },
  {
    id: 'city_recon',
    title: 'Neo-Veridia Bio-Survey',
    giverName: 'Botanist Hana',
    giverTx: 12,
    giverTy: 15,
    description: 'Use [X] Kiroshi Scanner on 3 living creatures or lush flora specimens.',
    timedSeconds: 0,
    rewardCredits: 850,
    rewardText: '+₩850 & 3 Nano Patches',
    color: '#10b981',
    steps: [
      { kind: 'scan_count', label: 'Scan 3 Flora / Roaming Creatures with [X]', targetCount: 3, progress: 0 },
    ],
  },
]

const DYNAMIC_POOLS = [
  { type: 'airdrop', title: 'AIRDROP CRATE', hint: 'Open supply pod [E] before timeout!', color: '#facc15', rewardCredits: 550, duration: 55 },
  { type: 'alpha_beast', title: 'ALPHA ROAMING BEAST', hint: 'Battle & capture rare boosted creature!', color: '#f472b6', rewardCredits: 700, duration: 60 },
  { type: 'drift_blitz', title: 'DRIFT BLITZ CHALLENGE', hint: 'Hit a Tier 2+ Drift Boost [SPACE] anywhere!', color: '#22d3ee', rewardCredits: 500, duration: 45 },
]

export class SideMissionSystem {
  constructor(saved = null) {
    this.completedIds = new Set(saved?.completedIds || [])
    this.activeMission = saved?.activeMission ? { ...saved.activeMission } : null
    this.dynamicEvent = null
    this.nextEventTimer = 18
    this.missionsCompletedTotal = saved?.missionsCompletedTotal || 0
  }

  getMissions() {
    return SIDE_MISSIONS.map((m) => ({
      ...m,
      completed: this.completedIds.has(m.id),
      active: this.activeMission?.id === m.id,
    }))
  }

  startMission(id) {
    const def = SIDE_MISSIONS.find((m) => m.id === id)
    if (!def) return null
    this.activeMission = {
      id: def.id,
      stepIdx: 0,
      timer: def.timedSeconds || 0,
      scanProgress: 0,
    }
    return this.getActiveObjective()
  }

  abandonMission() {
    this.activeMission = null
  }

  getActiveMissionDef() {
    if (!this.activeMission) return null
    return SIDE_MISSIONS.find((m) => m.id === this.activeMission.id) || null
  }

  getActiveObjective() {
    if (this.activeMission) {
      const def = this.getActiveMissionDef()
      if (def) {
        const step = def.steps[this.activeMission.stepIdx]
        if (step) {
          const tx = step.tx ?? def.giverTx
          const ty = step.ty ?? def.giverTy
          return {
            isMission: true,
            isDynamic: false,
            id: def.id,
            title: def.title,
            hint: step.kind === 'scan_count'
              ? `${step.label} (${this.activeMission.scanProgress || 0}/${step.targetCount})`
              : step.label,
            kind: step.kind,
            stepIdx: this.activeMission.stepIdx,
            totalSteps: def.steps.length,
            tx,
            ty,
            x: (tx + 0.5) * TILE_SIZE,
            y: (ty + 0.5) * TILE_SIZE,
            timer: this.activeMission.timer,
            color: def.color,
            rewardCredits: def.rewardCredits,
          }
        }
      }
    }
    if (this.dynamicEvent) {
      return {
        isMission: false,
        isDynamic: true,
        id: this.dynamicEvent.type,
        title: this.dynamicEvent.title,
        hint: this.dynamicEvent.hint,
        kind: this.dynamicEvent.type,
        tx: this.dynamicEvent.tx,
        ty: this.dynamicEvent.ty,
        x: this.dynamicEvent.x,
        y: this.dynamicEvent.y,
        timer: this.dynamicEvent.timer,
        color: this.dynamicEvent.color,
        rewardCredits: this.dynamicEvent.rewardCredits,
      }
    }
    return null
  }

  spawnDynamicEvent(px, py, forceType = null) {
    const template = forceType
      ? (DYNAMIC_POOLS.find((d) => d.type === forceType) || DYNAMIC_POOLS[0])
      : DYNAMIC_POOLS[Math.floor(Math.random() * DYNAMIC_POOLS.length)]

    const spots = [
      { tx: 16, ty: 10 }, { tx: 25, ty: 21 }, { tx: 42, ty: 18 },
      { tx: 55, ty: 15 }, { tx: 60, ty: 35 }, { tx: 24, ty: 35 },
    ]
    const pTx = Math.floor((px || 16 * TILE_SIZE) / TILE_SIZE)
    const pTy = Math.floor((py || 16 * TILE_SIZE) / TILE_SIZE)
    const nearby = spots.filter((s) => Math.hypot(s.tx - pTx, s.ty - pTy) >= 4)
    const pick = nearby[Math.floor(Math.random() * Math.max(1, nearby.length))] || spots[0]

    this.dynamicEvent = {
      ...template,
      tx: pick.tx,
      ty: pick.ty,
      x: (pick.tx + 0.5) * TILE_SIZE,
      y: (pick.ty + 0.5) * TILE_SIZE,
      timer: template.duration,
    }
    return { ...this.dynamicEvent }
  }

  update(dt, px, py) {
    const events = []
    if (this.activeMission) {
      const def = this.getActiveMissionDef()
      if (def) {
        if (this.activeMission.timer > 0) {
          this.activeMission.timer -= dt
          if (this.activeMission.timer <= 0) {
            const failedTitle = def.title
            this.activeMission = null
            events.push({ event: 'mission_failed', title: failedTitle })
          }
        }
        if (this.activeMission) {
          const step = def.steps[this.activeMission.stepIdx]
          if (step && step.kind === 'waypoint') {
            const wx = (step.tx + 0.5) * TILE_SIZE
            const wy = (step.ty + 0.5) * TILE_SIZE
            if (Math.hypot(px - wx, py - wy) <= (step.radiusTiles || 2.8) * TILE_SIZE) {
              const adv = this._advanceMissionStep()
              if (adv) events.push(adv)
            }
          } else if (step && step.kind === 'intercept') {
            const wx = (step.tx + 0.5) * TILE_SIZE
            const wy = (step.ty + 0.5) * TILE_SIZE
            if (Math.hypot(px - wx, py - wy) <= (step.radiusTiles || 3.5) * TILE_SIZE) {
              const adv = this._advanceMissionStep()
              if (adv) events.push(adv)
            }
          }
        }
      }
    }

    if (this.dynamicEvent) {
      this.dynamicEvent.timer -= dt
      if (this.dynamicEvent.timer <= 0) {
        const title = this.dynamicEvent.title
        this.dynamicEvent = null
        events.push({ event: 'dynamic_expired', title })
      }
    } else {
      this.nextEventTimer -= dt
      if (this.nextEventTimer <= 0) {
        this.nextEventTimer = 34
        const ev = this.spawnDynamicEvent(px, py)
        events.push({ event: 'dynamic_spawned', dynamicEvent: ev })
      }
    }
    return events
  }

  notifyAction(type) {
    const out = []
    if (this.activeMission) {
      const def = this.getActiveMissionDef()
      const step = def?.steps[this.activeMission.stepIdx]
      if (step?.kind === 'scan_count' && type === 'scan') {
        this.activeMission.scanProgress = (this.activeMission.scanProgress || 0) + 1
        if (this.activeMission.scanProgress >= step.targetCount) {
          const adv = this._advanceMissionStep()
          if (adv) out.push(adv)
        } else {
          out.push({
            event: 'mission_progress',
            title: def.title,
            progress: this.activeMission.scanProgress,
            target: step.targetCount,
          })
        }
      } else if (step?.kind === 'battle_target' && type === 'battle_win') {
        const adv = this._advanceMissionStep()
        if (adv) out.push(adv)
      } else if (step?.kind === 'intercept' && type === 'intercept') {
        const adv = this._advanceMissionStep()
        if (adv) out.push(adv)
      }
    }

    if (this.dynamicEvent) {
      if (
        (this.dynamicEvent.type === 'airdrop' && type === 'loot_airdrop') ||
        (this.dynamicEvent.type === 'alpha_beast' && type === 'alpha_win') ||
        (this.dynamicEvent.type === 'drift_blitz' && type === 'drift_tier')
      ) {
        const done = { ...this.dynamicEvent }
        this.dynamicEvent = null
        this.nextEventTimer = 30
        out.push({ event: 'dynamic_complete', dynamicEvent: done })
      }
    }
    return out
  }

  _advanceMissionStep() {
    const def = this.getActiveMissionDef()
    if (!def || !this.activeMission) return null
    this.activeMission.stepIdx += 1
    if (this.activeMission.stepIdx >= def.steps.length) {
      this.completedIds.add(def.id)
      this.missionsCompletedTotal += 1
      this.activeMission = null
      return { event: 'mission_complete', mission: def }
    }
    return {
      event: 'mission_step',
      mission: def,
      nextStep: def.steps[this.activeMission.stepIdx],
    }
  }

  exportState() {
    return {
      completedIds: Array.from(this.completedIds),
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      missionsCompletedTotal: this.missionsCompletedTotal,
    }
  }
}
