// ─────────────────────────────────────────────
// BattleScene.js — Full Tactical Turn-Based Battle Arena
// Supports Wild Battles, Multi-Creature Syndicate Bosses,
// NCPD Enforcers, Overdrive 1.8x Attacks, Bag, Party Switch & Capture.
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { COLORS, GAME_WIDTH, GAME_HEIGHT, TYPE_COLORS, getTypeEffectiveness } from '../config.js'
import BattleEngine from '../systems/BattleEngine.js'
import SpriteForge from '../systems/SpriteForge.js'
import SoundFX from '../systems/SoundFX.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'
import itemsData from '../data/items.json' with { type: 'json' }

export default class BattleScene extends Phaser.Scene {
  constructor() {
    super('BattleScene')
  }

  init(data) {
    this.worldScene = data.worldScene || this.scene.get('WorldScene')
    this.playerParty = data.playerParty || [data.playerCreature]
    this.enemyParty = data.enemyParty || [data.wildCreature]
    this.inventory = data.inventory || {}
    this.isTrainer = Boolean(data.isTrainer || data.isBoss || this.enemyParty.length > 1)
    this.isBoss = Boolean(data.isBoss)
    this.trainerName = data.trainerName || (this.isBoss ? 'Syndicate Boss' : 'NCPD Enforcer')
    this.rewardCredits = data.rewardCredits ?? (this.isBoss ? 500 : this.isTrainer ? 150 : 35)
    this.bossId = data.bossId || null
    this.enforcerRef = data.enforcerRef || null

    this.engine = new BattleEngine(this.playerParty, this.enemyParty, {
      isTrainer: this.isTrainer,
      isBoss: this.isBoss,
      trainerName: this.trainerName,
      rewardCredits: this.rewardCredits,
    })

    this.mode = 'main' // 'main' | 'moves' | 'bag' | 'party' | 'bag_target'
    this.selectedIdx = 0
    this.overdriveArmed = false
    this.pendingItem = null
    this.busy = false
    this.menuNodes = []
  }

  create() {
    const W = GAME_WIDTH
    const H = GAME_HEIGHT
    const has3D = CyberRenderer3D.isReady()
    this.cameras.main.setBackgroundColor(has3D ? 'rgba(0,0,0,0)' : 0x080912)
    SoundFX.playMusic(this.isBoss ? 'boss' : 'battle')

    if (!has3D) {
      // Neon arena grid fallback
      const g = this.add.graphics()
      g.lineStyle(1, 0x1e1b4b, 0.35)
      for (let y = 0; y < H; y += 32) g.lineBetween(0, y, W, y)
      for (let x = 0; x < W; x += 32) g.lineBetween(x, 0, x, H)

      // Arena spotlights
      this.add.ellipse(W * 0.72, 238, 220, 56, COLORS.neonPurple, 0.22).setStrokeStyle(2, COLORS.neonPurple, 0.5)
      this.add.ellipse(W * 0.26, 405, 240, 62, COLORS.neonCyan, 0.22).setStrokeStyle(2, COLORS.neonCyan, 0.5)
    }

    // Encounter header
    const headerLabel = this.isTrainer
      ? `${this.isBoss ? '★ BOSS' : 'ALERT'}: ${this.trainerName.toUpperCase()} (${this.enemyParty.length} UNITS)`
      : `WILD ENCOUNTER — ${this.engine.wild.name.toUpperCase()}`
    this.headerText = this.add.text(W / 2, 16, headerLabel, {
      fontFamily: 'monospace',
      fontSize: '13px',
      fontStyle: 'bold',
      color: this.isBoss ? '#FACC15' : this.isTrainer ? '#EC4899' : '#06B6D4',
    }).setOrigin(0.5, 0)

    // Particle burst emitter
    this.hitParticles = this.add.particles(0, 0, 'part_spark', {
      speed: { min: 70, max: 220 },
      lifespan: 420,
      scale: { start: 1.6, end: 0 },
      emitting: false,
    }).setDepth(30)

    // ── Enemy HUD Card (top-left) ──
    this.add.rectangle(260, 102, 410, 102, 0x0e1022, 0.94).setStrokeStyle(2, COLORS.neonPink, 0.65)
    this.enemyNameText = this.add.text(74, 62, '', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#ffffff',
    })
    this.enemyMetaText = this.add.text(74, 86, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#94A3B8',
    })
    this.enemyStatusTag = this.add.text(446, 64, '', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#0f172a', backgroundColor: '#FACC15', padding: { x: 5, y: 2 },
    }).setOrigin(1, 0).setVisible(false)

    this.add.rectangle(74, 118, 280, 14, 0x181a30).setOrigin(0, 0.5).setStrokeStyle(1, 0x3b3f66)
    this.enemyHpFill = this.add.rectangle(74, 118, 280, 12, COLORS.hpGreen).setOrigin(0, 0.5)
    this.enemyHpText = this.add.text(364, 118, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#E2E8F0',
    }).setOrigin(0, 0.5)
    this.enemyTraitText = this.add.text(74, 136, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#94A3B8',
    })

    // Enemy sprite (2D fallback hidden when 3D Voxel Arena is active)
    this.enemySprite = this.add.image(W * 0.72, 182, 'creature_1').setScale(2.6).setVisible(!has3D)
    this.tweens.add({ targets: this.enemySprite, y: 174, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })

    // ── Player HUD Card (mid-right) ──
    this.add.rectangle(W - 260, 355, 420, 122, 0x0e1022, 0.88).setStrokeStyle(2, COLORS.neonCyan, 0.65)
    this.playerNameText = this.add.text(W - 448, 304, '', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#ffffff',
    })
    this.playerMetaText = this.add.text(W - 448, 328, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#94A3B8',
    })
    this.playerStatusTag = this.add.text(W - 70, 306, '', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#0f172a', backgroundColor: '#FACC15', padding: { x: 5, y: 2 },
    }).setOrigin(1, 0).setVisible(false)

    this.add.rectangle(W - 448, 356, 280, 14, 0x181a30).setOrigin(0, 0.5).setStrokeStyle(1, 0x3b3f66)
    this.playerHpFill = this.add.rectangle(W - 448, 356, 280, 12, COLORS.hpGreen).setOrigin(0, 0.5)
    this.playerHpText = this.add.text(W - 158, 356, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#E2E8F0',
    }).setOrigin(0, 0.5)

    // XP Bar + Overdrive Bar
    this.add.rectangle(W - 448, 376, 280, 5, 0x181a30).setOrigin(0, 0.5)
    this.playerXpFill = this.add.rectangle(W - 448, 376, 0, 5, COLORS.neonBlue).setOrigin(0, 0.5)
    this.add.rectangle(W - 448, 396, 180, 9, 0x181a30).setOrigin(0, 0.5).setStrokeStyle(1, 0x4c1d95)
    this.overdriveFill = this.add.rectangle(W - 448, 396, 0, 7, COLORS.neonPink).setOrigin(0, 0.5)
    this.overdriveText = this.add.text(W - 258, 396, 'OVERDRIVE 0%', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#EC4899',
    }).setOrigin(0, 0.5)

    // Player sprite (2D fallback hidden when 3D Voxel Arena is active)
    this.playerSprite = this.add.image(W * 0.26, 338, 'creature_1').setScale(2.8).setVisible(!has3D)
    this.tweens.add({ targets: this.playerSprite, y: 330, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })

    // Battle Log
    this.add.rectangle(W / 2, 466, W - 44, 48, 0x0d0f20, 0.96).setStrokeStyle(1, COLORS.neonPurple, 0.55)
    this.logText = this.add.text(40, 466, this._initialBanner(), {
      fontFamily: 'monospace', fontSize: '14px', color: '#e2e8f0', wordWrap: { width: W - 80 },
    }).setOrigin(0, 0.5)

    // Action Container Panel
    this.add.rectangle(W / 2, 560, W - 44, 126, 0x0b0c19, 0.98).setStrokeStyle(2, COLORS.neonCyan, 0.65)

    // Damage popup text
    this.dmgText = this.add.text(0, 0, '', {
      fontFamily: 'monospace', fontSize: '26px', fontStyle: 'bold', color: '#ff4444', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(40).setVisible(false)

    // Keyboard controls
    this.input.keyboard.on('keydown-LEFT', () => this._nav(-1))
    this.input.keyboard.on('keydown-A', () => this._nav(-1))
    this.input.keyboard.on('keydown-RIGHT', () => this._nav(1))
    this.input.keyboard.on('keydown-D', () => this._nav(1))
    this.input.keyboard.on('keydown-UP', () => this._nav(-2))
    this.input.keyboard.on('keydown-W', () => this._nav(-2))
    this.input.keyboard.on('keydown-DOWN', () => this._nav(2))
    this.input.keyboard.on('keydown-S', () => this._nav(2))
    this.input.keyboard.on('keydown-ENTER', () => this._confirm())
    this.input.keyboard.on('keydown-SPACE', () => this._confirm())
    this.input.keyboard.on('keydown-ESC', () => this._back())
    this.input.keyboard.on('keydown-Q', () => {
      if (!this.busy && this.mode === 'moves' && this.engine.player.overdrive >= 100) {
        this.overdriveArmed = !this.overdriveArmed
        SoundFX.playSfx('ui_select')
        this._renderMenu()
      }
    })

    this._syncCreaturesUI()
    this._renderMenu()
  }

  update(_time, delta) {
    if (CyberRenderer3D.isReady()) {
      CyberRenderer3D.renderBattleFrame(this, delta, this.engine.player, this.engine.wild, this.worldScene?.currentAtmo || null)
    }
  }

  _initialBanner() {
    if (this.isTrainer) {
      return `${this.trainerName} challenges you! Sent out ${this.engine.wild.name}!`
    }
    return `A wild ${this.engine.wild.name} (Lv.${this.engine.wild.level}) ambushed you!`
  }

  _syncCreaturesUI() {
    const p = this.engine.player
    const e = this.engine.wild

    const pKey = SpriteForge.ensureCreatureTexture(this, p)
    const eKey = SpriteForge.ensureCreatureTexture(this, e)
    if (CyberRenderer3D.isReady()) {
      CyberRenderer3D.ensureVoxelMeshFromTexture(this, pKey)
      CyberRenderer3D.ensureVoxelMeshFromTexture(this, eKey)
    }
    this.playerSprite.setTexture(pKey).setScale(2.8).setAlpha(1).clearTint()
    this.enemySprite.setTexture(eKey).setScale(2.6).setAlpha(1).clearTint()

    this.playerNameText.setText(`${p.name}${p.isFusion ? ' ★' : ''}`)
    this.playerMetaText.setText(`Lv.${p.level}  ·  ${p.types.map(t => t.toUpperCase()).join(' / ')}  ·  ${p.trait?.name || ''}`)
    this.enemyNameText.setText(`${e.name}${e.isFusion ? ' ★' : ''}`)
    this.enemyMetaText.setText(`Lv.${e.level}  ·  ${e.types.map(t => t.toUpperCase()).join(' / ')}`)
    this.enemyTraitText.setText(`Trait: ${e.trait?.name || 'Standard'}  |  Party left: ${this.enemyParty.filter(c => !c.isFainted()).length}`)

    if (p.status) {
      this.playerStatusTag.setText(p.status.slice(0, 4).toUpperCase()).setVisible(true)
    } else {
      this.playerStatusTag.setVisible(false)
    }
    if (e.status) {
      this.enemyStatusTag.setText(e.status.slice(0, 4).toUpperCase()).setVisible(true)
    } else {
      this.enemyStatusTag.setVisible(false)
    }

    const pPct = p.hpPercent()
    const ePct = e.hpPercent()
    this.playerHpFill.width = Math.max(0, 280 * pPct)
    this.enemyHpFill.width = Math.max(0, 280 * ePct)
    this.playerHpFill.fillColor = pPct > 0.5 ? COLORS.hpGreen : pPct > 0.2 ? COLORS.hpYellow : COLORS.hpRed
    this.enemyHpFill.fillColor = ePct > 0.5 ? COLORS.hpGreen : ePct > 0.2 ? COLORS.hpYellow : COLORS.hpRed

    this.playerHpText.setText(`${p.currentHp}/${p.maxHp}`)
    this.enemyHpText.setText(`${e.currentHp}/${e.maxHp}`)

    const xpPct = Math.min(1, p.xp / Math.max(1, p.xpToNext))
    this.playerXpFill.width = 280 * xpPct

    const odPct = Math.min(1, (p.overdrive || 0) / 100)
    this.overdriveFill.width = 180 * odPct
    this.overdriveFill.fillColor = p.overdrive >= 100 ? COLORS.neonGold : COLORS.neonPink
    this.overdriveText.setText(
      p.overdrive >= 100
        ? (this.overdriveArmed ? 'OVERDRIVE ARMED (1.8x)!' : 'OVERDRIVE READY [Q]')
        : `OVERDRIVE ${Math.floor(p.overdrive)}%`
    )
    this.overdriveText.setColor(p.overdrive >= 100 ? '#FACC15' : '#EC4899')
  }

  _clearMenu() {
    this.menuNodes.forEach(n => n.destroy())
    this.menuNodes = []
  }

  _getCurrentItemsList() {
    const owned = []
    for (const [idStr, qty] of Object.entries(this.inventory)) {
      if (qty > 0) {
        const def = itemsData.find(it => it.id === Number(idStr))
        if (def) owned.push({ ...def, quantity: qty })
      }
    }
    return owned
  }

  _renderMenu() {
    this._clearMenu()
    this._optionCallbacks = []
    const baseY = 532

    if (this.mode === 'main') {
      const opts = [
        { label: 'FIGHT',   x: 175, y: 534, w: 230, color: COLORS.neonCyan },
        { label: 'PARTY',   x: 420, y: 534, w: 230, color: COLORS.neonGreen },
        { label: 'BAG',     x: 175, y: 584, w: 230, color: COLORS.neonGold },
        { label: this.isTrainer ? 'CAPTURE (LOCKED)' : 'CAPTURE', x: 420, y: 584, w: 230, color: COLORS.neonPink, disabled: this.isTrainer },
        { label: this.isTrainer ? 'NO FLEE' : 'RUN', x: 740, y: 559, w: 260, h: 92, color: COLORS.neonPurple, disabled: this.isTrainer },
      ]
      opts.forEach((opt, i) => {
        this._makeMenuCard(opt.x, opt.y, opt.w, opt.h || 42, opt.label, opt.color, i, opt.disabled, () => this._handleMainSelect(i))
      })
    } else if (this.mode === 'moves') {
      const moves = this.engine.player.moves
      const enemyTypes = this.engine.wild.types
      moves.forEach((mv, i) => {
        const col = i % 2
        const row = Math.floor(i / 2)
        const x = 230 + col * 340
        const y = 534 + row * 50
        const eff = mv.power > 0 ? getTypeEffectiveness(mv.type, enemyTypes) : 1
        const effTag = eff >= 2 ? ' [2x+]' : eff > 1 ? ' [1.5x]' : eff < 1 ? ' [0.5x]' : ''
        const label = `${mv.name} (${mv.type.toUpperCase()} ${mv.power || 'STAT'})${effTag}`
        const colHex = TYPE_COLORS[mv.type]?.hex || COLORS.neonCyan
        this._makeMenuCard(x, y, 326, 42, label, colHex, i, false, () => this._executeAttack(i))
      })

      // Overdrive toggle & Back pill on right
      const odReady = this.engine.player.overdrive >= 100
      const odBtn = this.add.text(810, 534, odReady ? (this.overdriveArmed ? '[Q] OVERDRIVE: ON' : '[Q] USE OVERDRIVE') : `OD ${Math.floor(this.engine.player.overdrive)}%`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        backgroundColor: odReady ? (this.overdriveArmed ? '#b45309' : '#831843') : '#1e293b',
        color: odReady ? '#ffffff' : '#64748B',
        padding: { x: 10, y: 8 },
      }).setOrigin(0.5)
      if (odReady) {
        odBtn.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          this.overdriveArmed = !this.overdriveArmed
          SoundFX.playSfx('ui_select')
          this._renderMenu()
        })
      }
      const backBtn = this.add.text(810, 584, '[ESC] BACK', {
        fontFamily: 'monospace', fontSize: '12px', backgroundColor: '#1e293b', color: '#cbd5e1', padding: { x: 12, y: 8 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this._back())
      this.menuNodes.push(odBtn, backBtn)
    } else if (this.mode === 'bag') {
      const items = this._getCurrentItemsList()
      if (items.length === 0) {
        const empty = this.add.text(460, 558, 'Inventory empty! Visit CyberMart or open Data Caches.', {
          fontFamily: 'monospace', fontSize: '14px', color: '#94A3B8',
        }).setOrigin(0.5)
        this.menuNodes.push(empty)
      } else {
        items.slice(0, 6).forEach((it, i) => {
          const col = i % 2
          const row = Math.floor(i / 2)
          const x = 230 + col * 340
          const y = 524 + row * 34
          this._makeMenuCard(x, y, 326, 28, `${it.name} x${it.quantity}`, COLORS.neonGold, i, false, () => this._selectBagItem(it))
        })
      }
      const backBtn = this.add.text(830, 560, '[ESC] BACK', {
        fontFamily: 'monospace', fontSize: '12px', backgroundColor: '#1e293b', color: '#cbd5e1', padding: { x: 12, y: 8 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this._back())
      this.menuNodes.push(backBtn)
    } else if (this.mode === 'party' || this.mode === 'bag_target') {
      const hdr = this.add.text(60, 504, this.mode === 'bag_target'
        ? `USE ${this.pendingItem?.name.toUpperCase()} ON WHICH CREATURE?`
        : (this.engine.state === 'must_switch' ? 'CHOOSE NEXT CREATURE TO SEND OUT!' : 'SWITCH ACTIVE CREATURE'), {
        fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#FACC15',
      })
      this.menuNodes.push(hdr)

      this.playerParty.forEach((c, i) => {
        const col = i % 2
        const row = Math.floor(i / 2)
        const x = 230 + col * 340
        const y = 534 + row * 34
        const isActive = i === this.engine.activePlayerIndex
        const disabled = this.mode === 'party' ? (c.isFainted() || isActive) : false
        const label = `${isActive ? '▶ ' : ''}${c.name} Lv.${c.level} (${c.currentHp}/${c.maxHp})`
        this._makeMenuCard(x, y, 326, 28, label, c.isFainted() ? COLORS.hpRed : COLORS.neonGreen, i, disabled, () => {
          if (this.mode === 'bag_target') this._applyItemToCreature(this.pendingItem, c)
          else this._executeSwitch(i)
        })
      })

      if (this.engine.state !== 'must_switch') {
        const backBtn = this.add.text(830, 560, '[ESC] BACK', {
          fontFamily: 'monospace', fontSize: '12px', backgroundColor: '#1e293b', color: '#cbd5e1', padding: { x: 12, y: 8 },
        }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this._back())
        this.menuNodes.push(backBtn)
      }
    }
    void baseY
  }

  _makeMenuCard(x, y, w, h, label, color, idx, disabled, onClick) {
    const selected = idx === this.selectedIdx && !disabled
    const rect = this.add.rectangle(x, y, w, h, selected ? color : 0x161933, selected ? 0.28 : 0.92)
      .setStrokeStyle(selected ? 2 : 1, disabled ? 0x334155 : color, disabled ? 0.4 : 0.9)
    const txt = this.add.text(x, y, label, {
      fontFamily: 'monospace',
      fontSize: h <= 30 ? '12px' : '13px',
      fontStyle: selected ? 'bold' : 'normal',
      color: disabled ? '#475569' : '#ffffff',
    }).setOrigin(0.5)

    this._optionCallbacks[idx] = disabled ? null : onClick
    if (!disabled) {
      rect.setInteractive({ useHandCursor: true })
      rect.on('pointerover', () => {
        if (this.busy) return
        this.selectedIdx = idx
        SoundFX.playSfx('ui_move')
        this._renderMenu()
      })
      rect.on('pointerdown', () => {
        if (!this.busy) onClick()
      })
    }
    this.menuNodes.push(rect, txt)
  }

  _nav(delta) {
    if (this.busy || !this._optionCallbacks.length) return
    const len = this._optionCallbacks.length
    this.selectedIdx = Math.max(0, Math.min(len - 1, this.selectedIdx + delta))
    SoundFX.playSfx('ui_move')
    this._renderMenu()
  }

  _confirm() {
    if (this.busy) return
    const cb = this._optionCallbacks[this.selectedIdx]
    if (cb) cb()
  }

  _back() {
    if (this.busy) return
    if (this.engine.state === 'must_switch') return
    if (this.mode !== 'main') {
      SoundFX.playSfx('ui_back')
      this.mode = this.mode === 'bag_target' ? 'bag' : 'main'
      this.selectedIdx = 0
      this._renderMenu()
    }
  }

  _handleMainSelect(i) {
    SoundFX.playSfx('ui_select')
    if (i === 0) {
      this.mode = 'moves'
      this.selectedIdx = 0
      this._renderMenu()
    } else if (i === 1) {
      this.mode = 'party'
      this.selectedIdx = 0
      this._renderMenu()
    } else if (i === 2) {
      this.mode = 'bag'
      this.selectedIdx = 0
      this._renderMenu()
    } else if (i === 3) {
      // Quick throw Data Cube or Hyper Cube
      const cube = itemsData.find(it => it.type === 'capture' && (this.inventory[it.id] || 0) > 0)
      if (!cube) {
        this.logText.setText('No capture cubes left in Bag!')
        return
      }
      this._executeCapture(cube)
    } else if (i === 4) {
      this._executeRun()
    }
  }

  async _playTurnResults(results) {
    for (const r of results) {
      this.logText.setText(r.msg)
      if (r.enemySwitch || r.switchIn) {
        this._syncCreaturesUI()
        await this._wait(700)
        continue
      }
      if (!r.missed && r.damage > 0) {
        const targetSprite = r.attacker === 'player' ? this.enemySprite : this.playerSprite
        SoundFX.playSfx(r.effective > 1 || r.isOverdrive ? 'hit_super' : 'hit')
        const dmgColor = r.isOverdrive ? '#FACC15' : r.effective > 1 ? '#FB923C' : r.effective < 1 ? '#94A3B8' : '#F87171'

        if (CyberRenderer3D.isReady()) {
          CyberRenderer3D.triggerBattleAttack(r.attacker, r.move?.type || 'electric', Boolean(r.isOverdrive))
          const pos3d = r.attacker === 'player' ? [3.3, 2.5, -1.7] : [-3.3, 2.5, 1.5]
          const scr = CyberRenderer3D.projectToScreen(pos3d[0], pos3d[1], pos3d[2])
          this._showDamageNumber(scr.visible ? scr.x : targetSprite.x, scr.visible ? scr.y : targetSprite.y - 45, r.damage, dmgColor)
          await this._wait(360)
        } else {
          this._showDamageNumber(targetSprite.x, targetSprite.y - 45, r.damage, dmgColor)
          this.hitParticles.explode(r.isOverdrive ? 26 : 14, targetSprite.x, targetSprite.y)
          if (r.isOverdrive) this.cameras.main.shake(220, 0.012)
          await this._animateHit(targetSprite)
        }
      } else if (r.buff || r.regen) {
        SoundFX.playSfx('heal')
      }
      this._syncCreaturesUI()
      await this._wait(680)
    }
  }

  async _executeAttack(moveIndex) {
    this.busy = true
    const od = this.overdriveArmed
    this.overdriveArmed = false
    const results = this.engine.playerAttack(moveIndex, od)
    await this._playTurnResults(results)

    if (this.engine.state === 'done') {
      await this._handleBattleEnd()
    } else if (this.engine.state === 'must_switch') {
      this.mode = 'party'
      this.selectedIdx = Math.max(0, this.playerParty.findIndex(c => !c.isFainted()))
      this._renderMenu()
    } else {
      this.mode = 'main'
      this.selectedIdx = 0
      this._renderMenu()
    }
    this.busy = false
  }

  async _executeSwitch(partyIdx) {
    this.busy = true
    const { switched, results } = this.engine.switchPlayerCreature(partyIdx, false)
    if (switched) {
      await this._playTurnResults(results)
    }
    if (this.engine.state === 'done') {
      await this._handleBattleEnd()
    } else if (this.engine.state === 'must_switch') {
      this.mode = 'party'
      this._renderMenu()
    } else {
      this.mode = 'main'
      this.selectedIdx = 0
      this._renderMenu()
    }
    this.busy = false
  }

  _selectBagItem(item) {
    SoundFX.playSfx('ui_select')
    if (item.type === 'capture') {
      if (this.isTrainer) {
        this.logText.setText("Firewall active! You can't capture another trainer's creature!")
        return
      }
      this._executeCapture(item)
    } else if (item.type === 'buff') {
      this._applyItemToCreature(item, this.engine.player)
    } else {
      this.pendingItem = item
      this.mode = 'bag_target'
      this.selectedIdx = 0
      this._renderMenu()
    }
  }

  async _applyItemToCreature(item, target) {
    this.busy = true
    this.inventory[item.id] = Math.max(0, (this.inventory[item.id] || 0) - 1)
    SoundFX.playSfx('heal')
    const res = this.engine.useItem(item, target)
    this.logText.setText(res.msg)
    this._syncCreaturesUI()
    await this._wait(750)
    if (res.enemyEvents?.length) {
      await this._playTurnResults(res.enemyEvents)
    }
    if (this.engine.state === 'done') {
      await this._handleBattleEnd()
    } else if (this.engine.state === 'must_switch') {
      this.mode = 'party'
      this._renderMenu()
    } else {
      this.mode = 'main'
      this.selectedIdx = 0
      this._renderMenu()
    }
    this.busy = false
  }

  async _executeCapture(cube) {
    this.busy = true
    this.inventory[cube.id] = Math.max(0, (this.inventory[cube.id] || 0) - 1)
    SoundFX.playSfx('capture_throw')

    if (CyberRenderer3D.isReady()) {
      CyberRenderer3D.triggerBattleCaptureThrow()
      await this._wait(480)
    } else {
      const proj = this.add.image(this.playerSprite.x, this.playerSprite.y, 'item_datacube').setScale(1.4).setDepth(35)
      await new Promise(resolve => {
        this.tweens.add({
          targets: proj,
          x: this.enemySprite.x,
          y: this.enemySprite.y,
          angle: 540,
          duration: 420,
          ease: 'Cubic.easeOut',
          onComplete: resolve,
        })
      })
      proj.destroy()
    }

    const result = this.engine.attemptCapture(cube.value, cube.name)
    for (let i = 0; i < result.shakes; i++) {
      SoundFX.playSfx('capture_shake')
      await this._animateShake(this.enemySprite)
      await this._wait(260)
    }

    if (result.caught) {
      SoundFX.playSfx('capture_win')
      this.hitParticles.explode(30, this.enemySprite.x, this.enemySprite.y)
      this.tweens.add({ targets: this.enemySprite, scale: 0, alpha: 0, duration: 480, ease: 'Back.easeIn' })
      this.logText.setText(result.msg)
      const capturedText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 40, 'CAPTURED!', {
        fontFamily: 'monospace', fontSize: '46px', fontStyle: 'bold', color: '#10B981', stroke: '#000000', strokeThickness: 6,
      }).setOrigin(0.5).setDepth(45)
      await this._wait(1400)
      capturedText.destroy()
      this._endBattle('capture')
      this.busy = false
      return
    }

    this.logText.setText(result.msg)
    await this._wait(680)
    if (result.enemyEvents?.length) {
      await this._playTurnResults(result.enemyEvents)
    }
    if (this.engine.state === 'done') {
      await this._handleBattleEnd()
    } else if (this.engine.state === 'must_switch') {
      this.mode = 'party'
      this._renderMenu()
    } else {
      this.mode = 'main'
      this._renderMenu()
    }
    this.busy = false
  }

  async _executeRun() {
    this.busy = true
    const result = this.engine.canRun()
    this.logText.setText(result.msg)
    if (result.blocked) {
      await this._wait(750)
      this.busy = false
      return
    }
    await this._wait(650)
    if (result.escaped) {
      this._endBattle('run')
      this.busy = false
      return
    }
    if (result.enemyEvents?.length) {
      await this._playTurnResults(result.enemyEvents)
    }
    if (this.engine.state === 'done') await this._handleBattleEnd()
    this.busy = false
  }

  async _handleBattleEnd() {
    if (this.engine.result === 'win') {
      const xp = this.engine.getXpReward()
      const active = this.engine.player
      const leveled = active.gainXp(xp)
      if (leveled) SoundFX.playSfx('level_up')
      else SoundFX.playSfx('cash')

      this.logText.setText(
        `Victory! +${xp} XP & +${this.rewardCredits}¢!` +
        (leveled ? ` ${active.name} reached Lv.${active.level}!` : '')
      )
      this._syncCreaturesUI()
      await this._wait(1500)
      this._endBattle('win')
    } else {
      this.logText.setText('All party units offline! Emergency med-evac to nearest Medi-Bay...')
      await this._wait(1500)
      this._endBattle('lose')
    }
  }

  _endBattle(result) {
    SoundFX.playMusic('world')
    const captured = result === 'capture' ? this.engine.wild : null
    const creditsEarned = result === 'win' ? this.rewardCredits : 0
    this.scene.stop('BattleScene')
    this.scene.resume('WorldScene')
    this.worldScene.events.emit('battle-end', {
      result,
      captured,
      creditsEarned,
      bossId: this.bossId,
      enforcerRef: this.enforcerRef,
      seenSpeciesIds: this.enemyParty.map(c => c.speciesId).filter(id => id <= 16),
    })
  }

  _showDamageNumber(x, y, dmg, color) {
    this.dmgText.setPosition(x, y).setColor(color).setText(`-${dmg}`).setVisible(true).setAlpha(1)
    this.tweens.add({
      targets: this.dmgText,
      y: y - 42,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => this.dmgText.setVisible(false),
    })
  }

  _animateHit(target) {
    return new Promise(resolve => {
      // Phaser 4.1.0 safe fill flash: setTint(...).setTintMode(Phaser.TintModes.FILL)
      target.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL)
      this.time.delayedCall(110, () => {
        if (target && target.scene) target.clearTint()
      })
      this.tweens.add({
        targets: target,
        alpha: 0.35,
        duration: 65,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          target.alpha = 1
          target.clearTint()
          resolve()
        },
      })
    })
  }

  _animateShake(target) {
    return new Promise(resolve => {
      const origX = target.x
      this.tweens.add({
        targets: target,
        x: origX + 10,
        duration: 55,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          target.x = origX
          resolve()
        },
      })
    })
  }

  _wait(ms) {
    return new Promise(resolve => this.time.delayedCall(ms, resolve))
  }
}
