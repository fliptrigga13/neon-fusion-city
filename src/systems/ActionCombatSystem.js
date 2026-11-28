// ─────────────────────────────────────────────
// ActionCombatSystem.js — Real-Time Zelda × Diablo ARPG Combat Engine
// 3-Hit Katana Combo + 360° Spin Finisher, I-Frame Dodge Roll + Perfect Dodge,
// 4 Cooldown Skills (Arc Wave, Volt Nova, Blade Cyclone, Live Capture Cube),
// Enemy Telegraph Danger Zones, Diablo Elites/Bosses, & Physical Loot Orbs
// ─────────────────────────────────────────────
import { TILE_SIZE, TILES } from '../config.js'
import { resolveEntityCollisions } from './SolidCollision.js'

export const ARPG_SKILLS = [
  { id: 'arc_wave',      key: '1', name: 'ARC WAVE', cooldown: 1.8, energy: 15, color: '#22d3ee', desc: 'Piercing neon blade wave' },
  { id: 'volt_nova',     key: '2', name: 'VOLT NOVA', cooldown: 4.5, energy: 26, color: '#f472b6', desc: '360° shockwave + stun' },
  { id: 'blade_cyclone', key: '3', name: 'CYCLONE',  cooldown: 6.0, energy: 30, color: '#facc15', desc: 'Whirlwind spin shredder' },
  { id: 'capture_cube',  key: '4', name: 'CAPTURE',  cooldown: 2.2, energy: 0,  color: '#34d399', desc: 'Throw Data Cube at weakened foe' },
]

const AFFIX_LIST = ['VOLTAIC', 'BLAZING', 'ARCANE']

let _uid = 1
function nextId(prefix) {
  return `${prefix}_${_uid++}`
}

export function initEnemyCombatStats(enemy, options = {}) {
  const lv = enemy.level || 5
  const isBoss = Boolean(options.isBoss || enemy.isBoss)
  const isAlpha = Boolean(options.isAlpha || enemy.isAlpha)
  const affix = isBoss ? 'ARCANE' : (options.affix !== undefined ? options.affix : (isAlpha ? AFFIX_LIST[lv % AFFIX_LIST.length] : null))
  const maxHp = isBoss
    ? 260 + lv * 22
    : isAlpha || affix
      ? 145 + lv * 14
      : 72 + lv * 9
  const atk = isBoss ? 18 + lv * 1.4 : isAlpha || affix ? 14 + lv : 9 + lv * 0.75

  enemy.hp = maxHp
  enemy.maxHp = maxHp
  enemy.atk = Math.round(atk)
  enemy.isBoss = isBoss
  enemy.isAlpha = isAlpha || Boolean(affix)
  enemy.affix = affix
  enemy.state = 'idle'
  enemy.telegraphTimer = 0
  enemy.telegraphDuration = isBoss ? 0.72 : 0.65
  enemy.telegraphX = enemy.x || 0
  enemy.telegraphY = enemy.y || 0
  enemy.telegraphRadius = isBoss ? 68 : 48
  enemy.recoverTimer = 0
  enemy.stunTimer = 0
  enemy.hitFlash = 0
  enemy.alive = true
  return enemy
}

export class ActionCombatSystem {
  constructor() {
    this.hp = 180
    this.maxHp = 180
    this.energy = 100
    this.maxEnergy = 100
    this.invulnTimer = 0
    this.comboStep = 0
    this.comboWindow = 0
    this.attackCooldown = 0
    this.swingAnimTimer = 0
    this.swingAnimAngle = 0
    this.cycloneTimer = 0
    this.cycloneTickTimer = 0
    this.potionCooldown = 0
    this.partnerBoltTimer = 1.8
    this.perfectDodgeFlash = 0
    this.lockedTargetId = null

    this.skillCooldowns = [0, 0, 0, 0]
    this.slashArcs = []
    this.projectiles = []
    this.shockwaves = []
    this.lootDrops = []
    this.damageNumbers = []
  }

  syncMaxHp(leadCreature) {
    const lv = leadCreature?.level || 5
    const nextMax = 160 + lv * 10
    if (nextMax !== this.maxHp) {
      const ratio = this.hp / Math.max(1, this.maxHp)
      this.maxHp = nextMax
      this.hp = Math.max(1, Math.round(ratio * nextMax))
    }
  }

  _addDamageNumber(x, y, text, color = '#ffffff', isCrit = false) {
    this.damageNumbers.push({
      id: nextId('dmg'),
      x: x + (Math.random() - 0.5) * 14,
      y: y - 10,
      text: String(text),
      color,
      isCrit,
      age: 0,
      maxAge: isCrit ? 0.95 : 0.75,
    })
    if (this.damageNumbers.length > 24) this.damageNumbers.shift()
  }

  _applyDamageToEnemy(enemy, rawDmg, knockX, knockY, allowCrit = true) {
    if (!enemy || enemy.alive === false || enemy.hp <= 0) return { hit: false, killed: false, damage: 0, isCrit: false }
    const isCrit = allowCrit && Math.random() < 0.22
    const damage = Math.max(1, Math.round(rawDmg * (isCrit ? 1.65 : (0.94 + Math.random() * 0.14))))
    enemy.hp = Math.max(0, enemy.hp - damage)
    enemy.hitFlash = 0.22
    if (enemy.state === 'idle') enemy.state = 'chase'

    if (knockX || knockY) {
      enemy.x += knockX
      enemy.y += knockY
    }

    this._addDamageNumber(
      enemy.x,
      enemy.y,
      isCrit ? `${damage}!` : `${damage}`,
      isCrit ? '#facc15' : '#ffffff',
      isCrit,
    )

    const killed = enemy.hp <= 0
    if (killed) {
      enemy.alive = false
      this._spawnLootForEnemy(enemy)
    }
    return { hit: true, killed, damage, isCrit }
  }

  _spawnLootForEnemy(enemy) {
    const lv = enemy.level || 5
    const credits = enemy.isBoss ? (enemy.reward || 500) : enemy.isAlpha ? (120 + lv * 18) : (40 + lv * 8)
    this.lootDrops.push({
      id: nextId('loot'),
      x: enemy.x + (Math.random() - 0.5) * 18,
      y: enemy.y + (Math.random() - 0.5) * 18,
      kind: 'credits',
      amount: credits,
      color: '#facc15',
      age: 0,
    })
    if (enemy.isBoss || enemy.isAlpha || Math.random() < 0.45) {
      this.lootDrops.push({
        id: nextId('loot'),
        x: enemy.x + (Math.random() - 0.5) * 22,
        y: enemy.y + (Math.random() - 0.5) * 22,
        kind: 'health',
        amount: enemy.isBoss ? 70 : 35,
        color: '#f43f5e',
        age: 0,
      })
    }
    if (enemy.isBoss || enemy.isAlpha || Math.random() < 0.30) {
      this.lootDrops.push({
        id: nextId('loot'),
        x: enemy.x + (Math.random() - 0.5) * 24,
        y: enemy.y + (Math.random() - 0.5) * 24,
        kind: 'cache',
        itemId: enemy.isBoss ? 2 : 1,
        amount: 1,
        color: enemy.isBoss ? '#a855f7' : '#22d3ee',
        age: 0,
      })
    }
  }

  cycleLockTarget(px, py, enemies) {
    const candidates = (enemies || [])
      .filter((e) => e && e.alive !== false && e.hp > 0 && Math.hypot(e.x - px, e.y - py) <= 16 * TILE_SIZE)
      .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))

    if (candidates.length === 0) {
      this.lockedTargetId = null
      return null
    }
    if (!this.lockedTargetId) {
      this.lockedTargetId = candidates[0].id
      return candidates[0]
    }
    const idx = candidates.findIndex((e) => e.id === this.lockedTargetId)
    if (idx === -1 || idx === candidates.length - 1) {
      this.lockedTargetId = candidates.length > 1 ? candidates[0].id : null
    } else {
      this.lockedTargetId = candidates[idx + 1].id
    }
    return candidates.find((e) => e.id === this.lockedTargetId) || null
  }

  getLockedTarget(enemies) {
    if (!this.lockedTargetId) return null
    const found = (enemies || []).find((e) => e && e.id === this.lockedTargetId && e.alive !== false && e.hp > 0)
    if (!found) this.lockedTargetId = null
    return found || null
  }

  performMeleeSlash(px, py, heading, enemies, leadCreature = null) {
    if (this.attackCooldown > 0) return { swung: false, hits: [], kills: [], comboStep: this.comboStep }

    const locked = this.getLockedTarget(enemies)
    const angle = locked ? Math.atan2(locked.y - py, locked.x - px) : heading

    const step = this.comboWindow > 0 ? (this.comboStep + 1) % 3 : 0
    this.comboStep = step
    this.comboWindow = 0.72
    this.attackCooldown = step === 2 ? 0.34 : 0.20
    this.swingAnimTimer = 0.24
    this.swingAnimAngle = angle

    const isSpin = step === 2
    const reach = isSpin ? 82 : 68
    const halfCone = isSpin ? Math.PI : 1.25 // ~143 deg front cone, 360 on finisher
    const baseAtk = leadCreature?.stats?.atk || (14 + (leadCreature?.level || 5) * 2.4)
    const mult = step === 0 ? 1.0 : step === 1 ? 1.28 : 1.85
    const arcCol = step === 0 ? '#22d3ee' : step === 1 ? '#f472b6' : '#facc15'

    this.slashArcs.push({
      x: px,
      y: py,
      angle,
      radius: reach,
      color: arcCol,
      isSpin,
      age: 0,
      maxAge: isSpin ? 0.34 : 0.22,
    })

    const hits = []
    const kills = []
    for (const e of enemies || []) {
      if (!e || e.alive === false || e.hp <= 0) continue
      const dx = e.x - px
      const dy = e.y - py
      const dist = Math.hypot(dx, dy)
      if (dist > reach + 18) continue

      if (!isSpin) {
        const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle)))
        if (diff > halfCone) continue
      }

      const push = dist > 1 ? (isSpin ? 18 : 9) / dist : 0
      const res = this._applyDamageToEnemy(e, baseAtk * mult, dx * push, dy * push, true)
      if (res.hit) {
        this.energy = Math.min(this.maxEnergy, this.energy + 10)
        hits.push({ enemy: e, damage: res.damage, isCrit: res.isCrit })
        if (res.killed) kills.push(e)
      }
    }

    return { swung: true, angle, step, isSpin, hits, kills }
  }

  triggerDodgeRoll(px, py, enemies) {
    this.invulnTimer = Math.max(this.invulnTimer, 0.30)
    let perfect = false
    for (const e of enemies || []) {
      if (!e || e.alive === false || e.state !== 'telegraph') continue
      if (Math.hypot(px - e.telegraphX, py - e.telegraphY) <= (e.telegraphRadius || 50) + 28) {
        perfect = true
        break
      }
    }
    if (perfect) {
      this.perfectDodgeFlash = 0.85
      this.energy = Math.min(this.maxEnergy, this.energy + 25)
      for (let i = 0; i < this.skillCooldowns.length; i++) {
        this.skillCooldowns[i] *= 0.5
      }
      this._addDamageNumber(px, py - 12, 'PERFECT DODGE!', '#facc15', true)
    }
    return { perfect }
  }

  usePotion(healAmount = 75) {
    if (this.potionCooldown > 0 || this.hp >= this.maxHp) return false
    const gained = Math.min(this.maxHp - this.hp, healAmount)
    this.hp += gained
    this.potionCooldown = 6.0
    return gained
  }

  castSkill(slotIdx, px, py, heading, enemies, leadCreature = null, hasDataCube = true) {
    const skill = ARPG_SKILLS[slotIdx]
    if (!skill) return { cast: false, reason: 'invalid' }
    if (this.skillCooldowns[slotIdx] > 0) return { cast: false, reason: 'cooldown' }
    if (this.energy < skill.energy) return { cast: false, reason: 'energy' }

    const locked = this.getLockedTarget(enemies)
    const angle = locked ? Math.atan2(locked.y - py, locked.x - px) : heading
    const baseAtk = leadCreature?.stats?.atk || (14 + (leadCreature?.level || 5) * 2.4)

    if (skill.id === 'capture_cube') {
      if (!hasDataCube) return { cast: false, reason: 'no_cube' }
      const target = locked || (enemies || [])
        .filter((e) => e && e.alive !== false && e.hp > 0 && !e.isBoss && Math.hypot(e.x - px, e.y - py) <= 10 * TILE_SIZE)
        .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0]
      if (!target) return { cast: false, reason: 'no_target' }

      this.energy -= skill.energy
      this.skillCooldowns[slotIdx] = skill.cooldown
      const ta = Math.atan2(target.y - py, target.x - px)
      this.projectiles.push({
        id: nextId('proj'),
        fromPlayer: true,
        x: px + Math.cos(ta) * 14,
        y: py + Math.sin(ta) * 14,
        vx: Math.cos(ta) * 440,
        vy: Math.sin(ta) * 440,
        radius: 24,
        damage: 0,
        color: '#34d399',
        life: 1.1,
        isCapture: true,
        targetId: target.id,
      })
      return { cast: true, skill, target }
    }

    this.energy -= skill.energy
    this.skillCooldowns[slotIdx] = skill.cooldown

    if (skill.id === 'arc_wave') {
      this.slashArcs.push({ x: px, y: py, angle, radius: 70, color: '#22d3ee', isSpin: false, age: 0, maxAge: 0.25 })
      this.projectiles.push({
        id: nextId('proj'),
        fromPlayer: true,
        x: px + Math.cos(angle) * 20,
        y: py + Math.sin(angle) * 20,
        vx: Math.cos(angle) * 390,
        vy: Math.sin(angle) * 390,
        radius: 28,
        damage: baseAtk * 1.9,
        color: '#22d3ee',
        life: 0.95,
        pierce: true,
        hitIds: new Set(),
      })
      return { cast: true, skill }
    }

    if (skill.id === 'volt_nova') {
      const novaRadius = 112
      this.shockwaves.push({
        x: px,
        y: py,
        radius: 18,
        maxRadius: novaRadius,
        color: '#f472b6',
        age: 0,
        maxAge: 0.45,
      })
      const kills = []
      for (const e of enemies || []) {
        if (!e || e.alive === false || e.hp <= 0) continue
        const dx = e.x - px
        const dy = e.y - py
        const dist = Math.hypot(dx, dy)
        if (dist <= novaRadius + 16) {
          const push = dist > 1 ? 24 / dist : 0
          const res = this._applyDamageToEnemy(e, baseAtk * 2.25, dx * push, dy * push, true)
          e.stunTimer = Math.max(e.stunTimer || 0, 1.35)
          e.state = 'stunned'
          if (res.killed) kills.push(e)
        }
      }
      return { cast: true, skill, kills }
    }

    if (skill.id === 'blade_cyclone') {
      this.cycloneTimer = 1.65
      this.cycloneTickTimer = 0
      return { cast: true, skill }
    }

    return { cast: false }
  }

  update(dt, px, py, heading, enemies, mapData, solidBoxes, leadCreature = null) {
    const out = {
      kills: [],
      captures: [],
      lootPicked: [],
      playerDamaged: 0,
      playerDefeated: false,
    }

    this.invulnTimer = Math.max(0, this.invulnTimer - dt)
    this.comboWindow = Math.max(0, this.comboWindow - dt)
    this.attackCooldown = Math.max(0, this.attackCooldown - dt)
    this.swingAnimTimer = Math.max(0, this.swingAnimTimer - dt)
    this.potionCooldown = Math.max(0, this.potionCooldown - dt)
    this.perfectDodgeFlash = Math.max(0, this.perfectDodgeFlash - dt)
    this.energy = Math.min(this.maxEnergy, this.energy + 14 * dt)
    for (let i = 0; i < this.skillCooldowns.length; i++) {
      this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt)
    }

    const baseAtk = leadCreature?.stats?.atk || (14 + (leadCreature?.level || 5) * 2.4)

    // Active Blade Cyclone whirlwind ticks
    if (this.cycloneTimer > 0) {
      this.cycloneTimer = Math.max(0, this.cycloneTimer - dt)
      this.cycloneTickTimer -= dt
      if (this.cycloneTickTimer <= 0) {
        this.cycloneTickTimer = 0.24
        this.slashArcs.push({
          x: px,
          y: py,
          angle: Math.random() * Math.PI * 2,
          radius: 82,
          color: '#facc15',
          isSpin: true,
          age: 0,
          maxAge: 0.22,
        })
        for (const e of enemies || []) {
          if (!e || e.alive === false || e.hp <= 0) continue
          if (Math.hypot(e.x - px, e.y - py) <= 92) {
            const res = this._applyDamageToEnemy(e, baseAtk * 0.85, 0, 0, true)
            if (res.killed) out.kills.push(e)
          }
        }
      }
    }

    // Companion creature assists in combat against nearby threats
    if (leadCreature && !leadCreature.isFainted?.()) {
      this.partnerBoltTimer -= dt
      if (this.partnerBoltTimer <= 0) {
        const threat = (enemies || []).find((e) => e && e.alive !== false && e.hp > 0 && (e.state === 'chase' || e.state === 'telegraph') && Math.hypot(e.x - px, e.y - py) <= 9 * TILE_SIZE)
        if (threat) {
          this.partnerBoltTimer = 2.1
          const a = Math.atan2(threat.y - py, threat.x - px)
          this.projectiles.push({
            id: nextId('proj'),
            fromPlayer: true,
            x: px + Math.cos(a) * 14,
            y: py + Math.sin(a) * 14,
            vx: Math.cos(a) * 340,
            vy: Math.sin(a) * 340,
            radius: 14,
            damage: baseAtk * 0.72,
            color: '#38bdf8',
            life: 0.9,
          })
        } else {
          this.partnerBoltTimer = 0.6
        }
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      p.life -= dt
      if (p.isCapture && p.targetId) {
        const t = (enemies || []).find((e) => e && e.id === p.targetId && e.alive !== false)
        if (t) {
          const a = Math.atan2(t.y - p.y, t.x - p.x)
          p.vx = Math.cos(a) * 440
          p.vy = Math.sin(a) * 440
        }
      }
      p.x += p.vx * dt
      p.y += p.vy * dt

      let remove = p.life <= 0
      if (!remove && p.fromPlayer) {
        for (const e of enemies || []) {
          if (!e || e.alive === false || e.hp <= 0) continue
          if (p.hitIds && p.hitIds.has(e.id)) continue
          if (Math.hypot(e.x - p.x, e.y - p.y) <= p.radius + 18) {
            if (p.isCapture) {
              const hpRatio = e.hp / Math.max(1, e.maxHp)
              const rate = hpRatio <= 0.55 ? 1.0 : Math.max(0.45, 1.0 - hpRatio * 0.55)
              if (!e.isBoss && Math.random() < rate) {
                e.alive = false
                e.hp = 0
                this._addDamageNumber(e.x, e.y, 'CAPTURED!', '#34d399', true)
                out.captures.push(e)
              } else {
                this._addDamageNumber(e.x, e.y, 'RESISTED!', '#fb923c', false)
              }
              remove = true
              break
            } else {
              const res = this._applyDamageToEnemy(e, p.damage, p.vx * 0.025, p.vy * 0.025, true)
              if (res.killed) out.kills.push(e)
              if (p.pierce && p.hitIds) {
                p.hitIds.add(e.id)
              } else {
                remove = true
                break
              }
            }
          }
        }
      } else if (!remove && !p.fromPlayer) {
        if (Math.hypot(px - p.x, py - p.y) <= p.radius + 14) {
          if (this.invulnTimer <= 0) {
            this.hp = Math.max(0, this.hp - p.damage)
            this.invulnTimer = 0.40
            this._addDamageNumber(px, py, `-${p.damage}`, '#ef4444', false)
            out.playerDamaged += p.damage
            if (this.hp <= 0) out.playerDefeated = true
          }
          remove = true
        }
      }
      if (remove) this.projectiles.splice(i, 1)
    }

    // Update Enemies (Hostile Diablo Elites, Bosses, and provoked Wild Creatures)
    for (const e of enemies || []) {
      if (!e || e.alive === false || e.hp <= 0) continue
      e.hitFlash = Math.max(0, (e.hitFlash || 0) - dt)
      const dist = Math.hypot(px - e.x, py - e.y)

      if (e.state === 'stunned') {
        e.stunTimer = Math.max(0, (e.stunTimer || 0) - dt)
        if (e.stunTimer <= 0) e.state = 'chase'
        continue
      }

      const aggroRange = e.isBoss ? 8.5 * TILE_SIZE : e.isAlpha ? 6.5 * TILE_SIZE : (e.hp < e.maxHp ? 8 * TILE_SIZE : 0)
      if (e.state === 'idle' && aggroRange > 0 && dist <= aggroRange) {
        e.state = 'chase'
      }
      if (e.state === 'chase') {
        if (dist > 13 * TILE_SIZE && !e.isBoss && e.hp === e.maxHp) {
          e.state = 'idle'
          continue
        }
        const a = Math.atan2(py - e.y, px - e.x)
        e.heading = a
        const moveSpeed = e.isBoss ? 84 : e.isAlpha ? 76 : 64
        const nx = e.x + Math.cos(a) * moveSpeed * dt
        const ny = e.y + Math.sin(a) * moveSpeed * dt
        if (mapData) {
          const res = resolveEntityCollisions(nx, ny, 12, mapData, solidBoxes || [], TILE_SIZE)
          e.x = res.x
          e.y = res.y
        } else {
          e.x = nx
          e.y = ny
        }

        const attackRange = e.isBoss ? 68 : 48
        if (dist <= attackRange) {
          e.state = 'telegraph'
          e.telegraphTimer = e.telegraphDuration || 0.65
          e.telegraphX = e.x + Math.cos(a) * (e.isBoss ? 24 : 16)
          e.telegraphY = e.y + Math.sin(a) * (e.isBoss ? 24 : 16)
        }
      } else if (e.state === 'telegraph') {
        e.telegraphTimer -= dt
        if (e.telegraphTimer <= 0) {
          this.shockwaves.push({
            x: e.telegraphX,
            y: e.telegraphY,
            radius: 10,
            maxRadius: e.telegraphRadius || 50,
            color: '#ef4444',
            age: 0,
            maxAge: 0.25,
          })
          if (Math.hypot(px - e.telegraphX, py - e.telegraphY) <= (e.telegraphRadius || 50)) {
            if (this.invulnTimer <= 0) {
              const dmg = Math.max(4, Math.round(e.atk || 10))
              this.hp = Math.max(0, this.hp - dmg)
              this.invulnTimer = 0.45
              this._addDamageNumber(px, py, `-${dmg}`, '#ef4444', false)
              out.playerDamaged += dmg
              if (this.hp <= 0) out.playerDefeated = true
            }
          }
          e.state = 'recover'
          e.recoverTimer = e.isBoss ? 0.85 : 1.05
        }
      } else if (e.state === 'recover') {
        e.recoverTimer -= dt
        if (e.recoverTimer <= 0) e.state = 'chase'
      }
    }

    // Update Slash Arcs, Shockwaves, Damage Numbers, and Magnetic Loot Orbs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].age += dt
      if (this.slashArcs[i].age >= this.slashArcs[i].maxAge) this.slashArcs.splice(i, 1)
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += dt
      if (this.shockwaves[i].age >= this.shockwaves[i].maxAge) this.shockwaves.splice(i, 1)
    }
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i]
      d.age += dt
      d.y -= 24 * dt
      if (d.age >= d.maxAge) this.damageNumbers.splice(i, 1)
    }
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const l = this.lootDrops[i]
      l.age += dt
      const dist = Math.hypot(px - l.x, py - l.y)
      if (dist < 110 && dist > 1) {
        l.x += ((px - l.x) / dist) * 190 * dt
        l.y += ((py - l.y) / dist) * 190 * dt
      }
      if (dist <= 32) {
        if (l.kind === 'health') {
          this.hp = Math.min(this.maxHp, this.hp + l.amount)
          this._addDamageNumber(px, py, `+${l.amount} HP`, '#34d399', false)
        }
        out.lootPicked.push(l)
        this.lootDrops.splice(i, 1)
      }
    }

    return out
  }

  getSnapshot(px, py, enemies) {
    const locked = this.getLockedTarget(enemies)
    return {
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      energy: Math.round(this.energy),
      maxEnergy: Math.round(this.maxEnergy),
      skillCooldowns: [...this.skillCooldowns],
      potionCooldown: this.potionCooldown,
      cycloneActive: this.cycloneTimer > 0,
      lockedTarget: locked ? {
        id: locked.id,
        name: locked.name,
        level: locked.level,
        hp: Math.round(locked.hp),
        maxHp: Math.round(locked.maxHp),
        isBoss: Boolean(locked.isBoss),
        affix: locked.affix || null,
      } : null,
      damageNumbers: this.damageNumbers.map((d) => ({ ...d })),
    }
  }
}
