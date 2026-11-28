import { getTypeEffectiveness } from '../config.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }
import movesData from '../data/moves.json' with { type: 'json' }

let _uidCounter = 1
function nextUid() {
  return `cr_${Date.now().toString(36)}_${_uidCounter++}_${Math.floor(Math.random() * 1000)}`
}

export default class Creature {
  constructor(speciesData, level = 5, options = {}) {
    this.uid = options.uid || nextUid()
    this._baseStats = {
      ...speciesData,
      baseHp: speciesData.baseHp,
      baseAtk: speciesData.baseAtk,
      baseDef: speciesData.baseDef,
      baseSpd: speciesData.baseSpd,
    }

    this.speciesId = speciesData.id
    this.name = options.name || speciesData.name
    this.prefix = speciesData.prefix || speciesData.name.slice(0, 4)
    this.suffix = speciesData.suffix || speciesData.name.slice(-3)

    const rawTypes = options.types || speciesData.types || [speciesData.type || 'normal']
    this.types = [...new Set(Array.isArray(rawTypes) ? rawTypes : [rawTypes])]
    this.type = this.types[0]

    this.color = typeof speciesData.color === 'string' ? parseInt(speciesData.color, 16) : (speciesData.color || 0x06B6D4)
    this.secondaryColor = typeof speciesData.secondaryColor === 'string'
      ? parseInt(speciesData.secondaryColor, 16)
      : (speciesData.secondaryColor || this.color)
    this.headStyle = speciesData.headStyle || 'visor'
    this.bodyStyle = speciesData.bodyStyle || 'biped'
    this.description = options.description || speciesData.description || ''
    this.level = Math.max(1, level)

    this.isFusion = Boolean(options.isFusion || speciesData.isFusion)
    this.headId = options.headId || speciesData.headId || speciesData.id
    this.bodyId = options.bodyId || speciesData.bodyId || speciesData.id
    this.spriteKey = options.spriteKey || (this.isFusion ? `fusion_${this.headId}_${this.bodyId}` : `creature_${this.speciesId}`)
    this.trait = options.trait || speciesData.trait || { id: 'none', name: 'Standard', desc: 'Balanced core.' }
    this.tier = speciesData.tier || 1

    this._recalcStats(true)
    if (typeof options.currentHp === 'number') {
      this.currentHp = Math.max(0, Math.min(this.maxHp, Math.floor(options.currentHp)))
    }

    // Load moves
    if (Array.isArray(options.moves) && options.moves.length > 0) {
      this.moves = options.moves
        .map(m => (typeof m === 'number' ? movesData.find(mv => mv.id === m) : m))
        .filter(Boolean)
        .slice(0, 4)
    } else {
      this.moves = []
      const tackle = movesData.find(m => m.id === 0)
      if (tackle) this.moves.push(tackle)
      for (const id of speciesData.moves || []) {
        const move = movesData.find(m => m.id === id)
        if (move && !this.moves.some(existing => existing.id === move.id)) {
          this.moves.push(move)
        }
        if (this.moves.length >= 4) break
      }
    }

    this.xp = options.xp ?? 0
    this.xpToNext = this._calcXpToNext(this.level)

    // Battle state
    this.status = options.status ?? null // null | 'burn' | 'paralyze' | 'corrupt'
    this.atkStage = 0
    this.defStage = 0
    this.spdStage = 0
    this.overdrive = options.overdrive ?? 0
  }

  _calcXpToNext(lvl) {
    return Math.floor(lvl * lvl * 1.6) + 25
  }

  _recalcStats(fullHeal = false) {
    const b = this._baseStats
    const oldMax = this.maxHp || 0
    this.maxHp = b.baseHp + Math.floor((this.level * b.baseHp) / 42) + 12
    this.atk = b.baseAtk + Math.floor((this.level * b.baseAtk) / 45)
    this.def = b.baseDef + Math.floor((this.level * b.baseDef) / 45)
    this.spd = b.baseSpd + Math.floor((this.level * b.baseSpd) / 45)
    if (fullHeal) {
      this.currentHp = this.maxHp
    } else if (oldMax > 0) {
      const gained = Math.max(0, this.maxHp - oldMax)
      this.currentHp = Math.min(this.maxHp, (this.currentHp ?? this.maxHp) + gained)
    }
  }

  resetBattleState() {
    this.atkStage = 0
    this.defStage = 0
    this.spdStage = 0
    this.overdrive = 0
  }

  _stageMult(stage) {
    const clamped = Math.max(-4, Math.min(4, stage))
    return clamped >= 0 ? (2 + clamped) / 2 : 2 / (2 - clamped)
  }

  effectiveAtk() {
    let val = this.atk * this._stageMult(this.atkStage)
    if (this.status === 'burn') val *= 0.8
    return Math.max(1, Math.floor(val))
  }

  effectiveDef() {
    const val = this.def * this._stageMult(this.defStage)
    return Math.max(1, Math.floor(val))
  }

  effectiveSpd() {
    let val = this.spd * this._stageMult(this.spdStage)
    if (this.status === 'paralyze') val *= 0.6
    if (this.trait?.id === 'overclock') val *= 1.15
    return Math.max(1, Math.floor(val))
  }

  takeDamage(amount) {
    this.currentHp = Math.max(0, this.currentHp - Math.floor(amount))
  }

  heal(amount) {
    this.currentHp = Math.min(this.maxHp, this.currentHp + Math.floor(amount))
  }

  isFainted() {
    return this.currentHp <= 0
  }

  hpPercent() {
    return this.maxHp > 0 ? this.currentHp / this.maxHp : 0
  }

  gainXp(amount) {
    this.xp += amount
    let leveled = false
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext
      this.levelUp()
      leveled = true
    }
    return leveled
  }

  levelUp() {
    this.level++
    this._recalcStats(false)
    this.currentHp = this.maxHp
    this.xpToNext = this._calcXpToNext(this.level)
  }

  serialize() {
    return {
      uid: this.uid,
      speciesId: this.speciesId,
      name: this.name,
      prefix: this.prefix,
      suffix: this.suffix,
      types: [...this.types],
      color: this.color,
      secondaryColor: this.secondaryColor,
      headStyle: this.headStyle,
      bodyStyle: this.bodyStyle,
      description: this.description,
      level: this.level,
      currentHp: this.currentHp,
      xp: this.xp,
      status: this.status,
      isFusion: this.isFusion,
      headId: this.headId,
      bodyId: this.bodyId,
      spriteKey: this.spriteKey,
      trait: this.trait,
      tier: this.tier,
      baseStats: {
        id: this.speciesId,
        name: this.name,
        prefix: this.prefix,
        suffix: this.suffix,
        type: this.types[0],
        types: [...this.types],
        color: this.color,
        secondaryColor: this.secondaryColor,
        headStyle: this.headStyle,
        bodyStyle: this.bodyStyle,
        baseHp: this._baseStats.baseHp,
        baseAtk: this._baseStats.baseAtk,
        baseDef: this._baseStats.baseDef,
        baseSpd: this._baseStats.baseSpd,
        trait: this.trait,
        tier: this.tier,
        description: this.description,
      },
      moves: this.moves.map(m => m.id),
    }
  }

  static deserialize(raw) {
    if (!raw) return null
    const baseSpecies = creaturesData.find(c => c.id === raw.speciesId) || creaturesData[0]
    const speciesData = raw.baseStats
      ? { ...baseSpecies, ...raw.baseStats }
      : baseSpecies

    return new Creature(speciesData, raw.level || 5, {
      uid: raw.uid,
      name: raw.name || raw.nickname || speciesData.name,
      types: raw.types || speciesData.types || [speciesData.type],
      moves: raw.moves,
      xp: raw.xp ?? 0,
      currentHp: raw.currentHp,
      status: raw.status ?? null,
      isFusion: Boolean(raw.isFusion),
      headId: raw.headId || speciesData.headId || speciesData.id,
      bodyId: raw.bodyId || speciesData.bodyId || speciesData.id,
      spriteKey: raw.spriteKey,
      trait: raw.trait || speciesData.trait,
      description: raw.description || speciesData.description,
    })
  }

  static calculateDamage(attacker, defender, move, isOverdrive = false) {
    if (!isOverdrive && Math.random() * 100 > move.accuracy) {
      return { damage: 0, missed: true, effective: 1, crit: false }
    }

    if (!move.power || move.power <= 0) {
      return { damage: 0, missed: false, effective: 1, crit: false }
    }

    const level = attacker.level
    const power = isOverdrive ? Math.round(move.power * 1.8) : move.power
    const effectiveness = getTypeEffectiveness(move.type, defender.types || defender.type)

    const atk = attacker.effectiveAtk ? attacker.effectiveAtk() : attacker.atk
    const def = defender.effectiveDef ? defender.effectiveDef() : defender.def
    const baseDmg = (((2 * level) / 5 + 2) * power * (atk / Math.max(1, def))) / 46 + 2

    const variance = 0.88 + Math.random() * 0.12
    const stab = (attacker.types || [attacker.type]).includes(move.type) ? 1.3 : 1
    const crit = isOverdrive ? true : Math.random() < 0.08
    const critMult = crit ? (attacker.trait?.id === 'meltdown' ? 1.75 : 1.5) : 1
    const firewallMult = defender.trait?.id === 'firewall' ? 0.85 : 1

    const damage = Math.floor(baseDmg * effectiveness * variance * stab * critMult * firewallMult)

    return {
      damage: Math.max(1, damage),
      missed: false,
      effective: effectiveness,
      crit,
    }
  }
}
