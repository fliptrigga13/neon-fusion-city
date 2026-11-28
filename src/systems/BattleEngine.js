import Creature from '../entities/Creature.js'

export default class BattleEngine {
  /**
   * @param {Creature|Creature[]} playerPartyOrCreature
   * @param {Creature|Creature[]} enemyPartyOrCreature
   * @param {object} options
   */
  constructor(playerPartyOrCreature, enemyPartyOrCreature, options = {}) {
    this.playerParty = Array.isArray(playerPartyOrCreature)
      ? playerPartyOrCreature
      : [playerPartyOrCreature]
    this.enemyParty = Array.isArray(enemyPartyOrCreature)
      ? enemyPartyOrCreature
      : [enemyPartyOrCreature]

    this.activePlayerIndex = Math.max(0, this.playerParty.findIndex(c => !c.isFainted()))
    this.activeEnemyIndex = Math.max(0, this.enemyParty.findIndex(c => !c.isFainted()))

    this.isTrainer = Boolean(options.isTrainer || options.isBoss || this.enemyParty.length > 1)
    this.isBoss = Boolean(options.isBoss)
    this.trainerName = options.trainerName || (this.isBoss ? 'Syndicate Boss' : 'Enforcer')
    this.rewardCredits = options.rewardCredits ?? (this.isBoss ? 500 : this.isTrainer ? 150 : 35)

    this.turnCount = 0
    this.log = []
    this.state = 'selecting' // 'selecting' | 'must_switch' | 'done'
    this.result = null // 'win' | 'lose' | 'capture' | 'run'
    this.totalXpEarned = 0
    this.defeatedEnemyIndices = new Set()

    this.playerParty.forEach(c => c.resetBattleState?.())
    this.enemyParty.forEach(c => c.resetBattleState?.())
  }

  get player() {
    return this.playerParty[this.activePlayerIndex]
  }

  get wild() {
    return this.enemyParty[this.activeEnemyIndex]
  }

  get enemy() {
    return this.wild
  }

  playerAttack(moveIndex, useOverdrive = false) {
    if (this.state !== 'selecting') return []
    const move = this.player.moves[moveIndex]
    if (!move) return []

    const activeOverdrive = Boolean(useOverdrive && this.player.overdrive >= 100 && move.power > 0)
    if (activeOverdrive) {
      this.player.overdrive = 0
    }

    this.turnCount++
    const results = []
    const enemyMove = this._pickEnemyMove()

    const playerSpeedScore = this.player.effectiveSpd() + (move.priority || 0) * 1000 + (activeOverdrive ? 500 : 0)
    const enemySpeedScore = this.wild.effectiveSpd() + (enemyMove.priority || 0) * 1000
    const playerFirst = playerSpeedScore >= enemySpeedScore

    if (playerFirst) {
      results.push(...this._executeMove(this.player, this.wild, move, 'player', activeOverdrive))
      if (!this.wild.isFainted()) {
        results.push(...this._executeMove(this.wild, this.player, enemyMove, 'enemy', false))
      }
    } else {
      results.push(...this._executeMove(this.wild, this.player, enemyMove, 'enemy', false))
      if (!this.player.isFainted()) {
        results.push(...this._executeMove(this.player, this.wild, move, 'player', activeOverdrive))
      }
    }

    results.push(...this._endOfTurnTicks())
    this._handleFaintsAndProgression(results)
    return results
  }

  _executeMove(attacker, defender, move, who, isOverdrive = false) {
    const events = []

    if (attacker.status === 'paralyze' && Math.random() < 0.2) {
      const msg = `${attacker.name} is paralyzed and couldn't move!`
      this.log.push(msg)
      events.push({ attacker: who, move, damage: 0, missed: true, effective: 1, msg, blockedByStatus: true })
      return events
    }

    // Self-buff moves
    if (move.selfBuff) {
      let msg = `${attacker.name} used ${move.name}!`
      if (move.selfBuff === 'overclock') {
        attacker.atkStage = Math.min(4, attacker.atkStage + 1)
        attacker.spdStage = Math.min(4, attacker.spdStage + 1)
        msg += ' Attack and Speed rose!'
      } else if (move.selfBuff === 'barrier') {
        attacker.defStage = Math.min(4, attacker.defStage + 2)
        msg += ' Defense rose sharply!'
      }
      attacker.overdrive = Math.min(100, attacker.overdrive + 18)
      this.log.push(msg)
      events.push({ attacker: who, move, damage: 0, missed: false, effective: 1, buff: move.selfBuff, msg })
      return events
    }

    // Pure status move (power 0)
    if (!move.power || move.power <= 0) {
      if (Math.random() * 100 > move.accuracy) {
        const msg = `${attacker.name} used ${move.name}... but missed!`
        this.log.push(msg)
        events.push({ attacker: who, move, damage: 0, missed: true, effective: 1, msg })
        return events
      }
      let msg = `${attacker.name} used ${move.name}!`
      if (move.statusEffect && !defender.status) {
        defender.status = move.statusEffect
        msg += ` ${defender.name} is now ${move.statusEffect.toUpperCase()}!`
      } else {
        msg += ` But ${defender.name} already has a status glitch!`
      }
      this.log.push(msg)
      events.push({ attacker: who, move, damage: 0, missed: false, effective: 1, statusApplied: move.statusEffect, msg })
      return events
    }

    // Damaging move
    const result = Creature.calculateDamage(attacker, defender, move, isOverdrive)
    if (result.missed) {
      const msg = `${attacker.name} used ${move.name}... but missed!`
      this.log.push(msg)
      events.push({ ...result, attacker: who, move, msg })
      return events
    }

    defender.takeDamage(result.damage)
    if (!isOverdrive) {
      attacker.overdrive = Math.min(100, attacker.overdrive + 22)
    }
    defender.overdrive = Math.min(100, defender.overdrive + 18)

    let msg = isOverdrive
      ? `OVERDRIVE! ${attacker.name} unleashed ${move.name}! ${result.damage} damage!`
      : `${attacker.name} used ${move.name}! ${result.damage} damage!`
    if (result.crit && !isOverdrive) msg += ' Critical hit!'
    if (result.effective >= 2) msg += ' ULTRA effective!'
    else if (result.effective > 1) msg += ' Super effective!'
    else if (result.effective < 1) msg += ' Not very effective...'

    // Drain / vampiric healing
    let drainFrac = move.drain || 0
    if (attacker.trait?.id === 'vampiric') drainFrac += 0.15
    if (drainFrac > 0 && result.damage > 0 && !attacker.isFainted()) {
      const healAmt = Math.max(1, Math.floor(result.damage * drainFrac))
      attacker.heal(healAmt)
      msg += ` Drained +${healAmt} HP!`
    }

    // Status chance from move
    if (move.statusEffect && !defender.isFainted() && !defender.status && Math.random() < (move.statusChance || 0)) {
      defender.status = move.statusEffect
      msg += ` Inflicted ${move.statusEffect.toUpperCase()}!`
    }

    // Static coat trait on defender
    if (defender.trait?.id === 'static' && !defender.isFainted() && !attacker.status && Math.random() < 0.2) {
      attacker.status = 'paralyze'
      msg += ` Static Coat paralyzed ${attacker.name}!`
    }

    if (defender.isFainted()) msg += ` ${defender.name} fainted!`
    this.log.push(msg)
    events.push({ ...result, attacker: who, move, isOverdrive, msg })
    return events
  }

  _endOfTurnTicks() {
    const ticks = []
    for (const [who, creature] of [['player', this.player], ['enemy', this.wild]]) {
      if (!creature || creature.isFainted()) continue

      if (creature.status === 'burn') {
        const dmg = Math.max(1, Math.floor(creature.maxHp / 12))
        creature.takeDamage(dmg)
        const msg = `${creature.name} took ${dmg} burn damage!`
        this.log.push(msg)
        ticks.push({ attacker: who === 'player' ? 'enemy' : 'player', target: who, damage: dmg, missed: false, effective: 1, dot: 'burn', msg })
      } else if (creature.status === 'corrupt') {
        const dmg = Math.max(1, Math.floor(creature.maxHp / 8))
        creature.takeDamage(dmg)
        const msg = `${creature.name} suffered ${dmg} corruption damage!`
        this.log.push(msg)
        ticks.push({ attacker: who === 'player' ? 'enemy' : 'player', target: who, damage: dmg, missed: false, effective: 1, dot: 'corrupt', msg })
      }

      if (!creature.isFainted() && creature.trait?.id === 'regen' && creature.currentHp < creature.maxHp) {
        const healAmt = Math.max(1, Math.floor(creature.maxHp / 12))
        creature.heal(healAmt)
        const msg = `${creature.name}'s Bio-Regen restored +${healAmt} HP!`
        this.log.push(msg)
        ticks.push({ attacker: who, heal: healAmt, damage: 0, missed: false, effective: 1, regen: true, msg })
      }
    }
    return ticks
  }

  _handleFaintsAndProgression(results = []) {
    // Check if enemy fainted
    if (this.wild.isFainted() && this.result !== 'capture') {
      if (!this.defeatedEnemyIndices.has(this.activeEnemyIndex)) {
        this.defeatedEnemyIndices.add(this.activeEnemyIndex)
        this.totalXpEarned += this.getXpReward()
      }

      const nextEnemy = this.enemyParty.findIndex((c, idx) => idx > this.activeEnemyIndex && !c.isFainted())
      if (nextEnemy !== -1) {
        this.activeEnemyIndex = nextEnemy
        const msg = `${this.trainerName} sent out ${this.wild.name} (Lv.${this.wild.level})!`
        this.log.push(msg)
        results.push({ enemySwitch: true, nextCreature: this.wild, damage: 0, missed: true, msg })
      } else {
        this.result = 'win'
        this.state = 'done'
        return
      }
    }

    // Check if player active creature fainted
    if (this.player.isFainted()) {
      const nextAlive = this.playerParty.findIndex(c => !c.isFainted())
      if (nextAlive !== -1) {
        this.state = 'must_switch'
      } else {
        this.result = 'lose'
        this.state = 'done'
      }
    }
  }

  _pickEnemyMove() {
    const moves = this.wild.moves && this.wild.moves.length > 0 ? this.wild.moves : []
    if (moves.length === 0) {
      return { id: 0, name: 'Tackle', type: 'normal', power: 35, accuracy: 95, priority: 0 }
    }
    return moves[Math.floor(Math.random() * moves.length)]
  }

  switchPlayerCreature(partyIndex, freeSwitch = false) {
    if (partyIndex < 0 || partyIndex >= this.playerParty.length) return { switched: false, results: [] }
    const target = this.playerParty[partyIndex]
    if (!target || target.isFainted() || partyIndex === this.activePlayerIndex) {
      return { switched: false, results: [] }
    }

    this.activePlayerIndex = partyIndex
    const msg = `Go, ${this.player.name}!`
    this.log.push(msg)
    const results = [{ switchIn: true, damage: 0, missed: true, msg }]

    if (this.state === 'must_switch' || freeSwitch) {
      this.state = 'selecting'
      return { switched: true, results }
    }

    // Enemy gets a free turn on voluntary switch
    this.turnCount++
    const enemyMove = this._pickEnemyMove()
    results.push(...this._executeMove(this.wild, this.player, enemyMove, 'enemy', false))
    results.push(...this._endOfTurnTicks())
    this._handleFaintsAndProgression(results)
    return { switched: true, results }
  }

  attemptCapture(catchRate = 0.45, cubeName = 'Data Cube') {
    if (this.isTrainer) {
      const msg = `Firewall active! You can't capture ${this.trainerName}'s creature!`
      this.log.push(msg)
      return { caught: false, blocked: true, msg, shakes: 0 }
    }

    this.turnCount++
    const guaranteed = catchRate >= 99
    const hpFactor = 1 - this.wild.hpPercent()
    const statusBonus = this.wild.status ? 1.3 : 1
    const chance = guaranteed ? 1.0 : Math.min(0.95, catchRate * (hpFactor * 1.45 + 0.25) * statusBonus)
    const roll = Math.random()
    const caught = guaranteed || roll < chance

    if (caught) {
      this.result = 'capture'
      this.state = 'done'
      const msg = `Threw ${cubeName}... ${this.wild.name} was captured!`
      this.log.push(msg)
      return { caught: true, msg, shakes: 3 }
    }

    const shakes = Math.min(2, Math.max(0, Math.floor((roll / Math.max(0.01, chance)) * 2)))
    const msg = `Threw ${cubeName}... ${this.wild.name} broke free!`
    this.log.push(msg)

    const enemyMove = this._pickEnemyMove()
    const enemyEvents = this._executeMove(this.wild, this.player, enemyMove, 'enemy', false)
    enemyEvents.push(...this._endOfTurnTicks())
    this._handleFaintsAndProgression(enemyEvents)

    return { caught: false, msg, shakes, enemyResult: enemyEvents[0], enemyEvents }
  }

  useItem(item, target = this.player) {
    this.turnCount++
    let msg = ''

    if (item.type === 'heal') {
      target.heal(item.value)
      msg = `Used ${item.name}! ${target.name} recovered ${item.value} HP.`
    } else if (item.type === 'full_heal') {
      target.currentHp = target.maxHp
      target.status = null
      msg = `Used ${item.name}! ${target.name} fully restored!`
    } else if (item.type === 'revive') {
      if (target.isFainted()) {
        target.currentHp = Math.max(1, Math.floor(target.maxHp * item.value))
        target.status = null
        msg = `Used ${item.name}! ${target.name} was rebooted!`
      } else {
        msg = `${target.name} doesn't need rebooting!`
      }
    } else if (item.type === 'buff') {
      target.atkStage = Math.min(4, target.atkStage + (item.value || 1))
      target.spdStage = Math.min(4, target.spdStage + (item.value || 1))
      msg = `Used ${item.name}! ${target.name}'s Attack & Speed surged!`
    }

    this.log.push(msg)
    const enemyEvents = []
    if (!this.wild.isFainted()) {
      const enemyMove = this._pickEnemyMove()
      enemyEvents.push(...this._executeMove(this.wild, this.player, enemyMove, 'enemy', false))
      enemyEvents.push(...this._endOfTurnTicks())
      this._handleFaintsAndProgression(enemyEvents)
    }
    return { msg, enemyResult: enemyEvents[0], enemyEvents }
  }

  canRun() {
    if (this.isTrainer) {
      const msg = `Can't flee from a ${this.isBoss ? 'Syndicate Boss' : 'Trainer'} battle!`
      this.log.push(msg)
      return { escaped: false, blocked: true, msg }
    }

    const speedRatio = this.player.effectiveSpd() / Math.max(1, this.wild.effectiveSpd())
    const chance = Math.min(0.95, 0.55 + speedRatio * 0.25)
    const escaped = Math.random() < chance

    if (escaped) {
      this.result = 'run'
      this.state = 'done'
      const msg = 'Got away safely!'
      this.log.push(msg)
      return { escaped: true, msg }
    }

    const msg = "Couldn't escape!"
    this.log.push(msg)
    const enemyMove = this._pickEnemyMove()
    const enemyEvents = this._executeMove(this.wild, this.player, enemyMove, 'enemy', false)
    enemyEvents.push(...this._endOfTurnTicks())
    this._handleFaintsAndProgression(enemyEvents)
    return { escaped: false, msg, enemyResult: enemyEvents[0], enemyEvents }
  }

  getXpReward() {
    if (this.totalXpEarned > 0 && this.result === 'win') {
      return this.totalXpEarned
    }
    const mult = this.isBoss ? 1.8 : this.isTrainer ? 1.4 : 1.0
    return Math.floor((this.wild.level * 10 + 14) * mult)
  }
}
