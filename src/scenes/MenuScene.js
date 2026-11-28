// ─────────────────────────────────────────────
// MenuScene.js — Animated Cyberpunk Title Screen,
// Live Fusion Showcase, Continue Meta, & Starter Selection
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { GAME_WIDTH, GAME_HEIGHT, COLORS, TYPE_COLORS } from '../config.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }
import Creature from '../entities/Creature.js'
import { previewFusion } from '../systems/FusionSystem.js'
import SpriteForge from '../systems/SpriteForge.js'
import SaveManager from '../systems/SaveManager.js'
import SoundFX from '../systems/SoundFX.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'
import AtmosphereSystem from '../systems/AtmosphereSystem.js'
import GamepadManager, { GP } from '../systems/GamepadManager.js'

const SHOWCASE_PAIRS = [
  [1, 5],   // Voltix + Aquadrift
  [2, 3],   // Pyrath + Gloomveil
  [6, 4],   // Chromex + Florabit
  [13, 14], // Thundragon + Infernox
]

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene')
  }

  create() {
    const cx = GAME_WIDTH / 2
    const has3D = CyberRenderer3D.isReady()
    this.cameras.main.setBackgroundColor(has3D ? 'rgba(0,0,0,0)' : COLORS.darkBg)
    this.atmosphere = new AtmosphereSystem({ startHour: 17.55, timeScale: 0.35 })
    this.gridGraphics = this.add.graphics()
    this.gridOffset = 0
    this.starterModalObjects = []
    this.starterModalOpen = false

    // Start menu music cleanly on first input
    const unlockAudio = () => {
      SoundFX.unlock()
      SoundFX.playMusic('menu')
    }
    this.input.once('pointerdown', unlockAudio)
    this.input.keyboard.once('keydown', unlockAudio)

    // Skyline silhouette (fallback only when 3D WebGL2 renderer is absent)
    if (!has3D) {
      const sky = this.add.graphics()
      sky.fillStyle(0x111126, 0.95)
      const heights = [120, 180, 95, 220, 150, 260, 140, 200, 110, 240, 175, 130, 195, 160]
      const bw = Math.ceil(GAME_WIDTH / heights.length)
      heights.forEach((h, i) => {
        const bx = i * bw
        const by = GAME_HEIGHT * 0.65 - h
        sky.fillRect(bx, by, bw - 3, h)
        sky.fillStyle(i % 2 === 0 ? COLORS.neonCyan : COLORS.neonPink, 0.45)
        sky.fillRect(bx, by, bw - 3, 2)
        sky.fillStyle(0x111126, 0.95)
      })
    } else {
      // Frosted dark cyber backdrop behind center HUD so menu typography pops over 3D skyline
      this.add.rectangle(cx, GAME_HEIGHT / 2, 550, 524, 0x050818, 0.62).setStrokeStyle(1, COLORS.neonCyan, 0.35)
      this.add.rectangle(cx, GAME_HEIGHT / 2 - 262, 550, 2, COLORS.neonCyan, 0.9)
      this.add.rectangle(cx, GAME_HEIGHT / 2 + 262, 550, 2, COLORS.neonPink, 0.9)
    }

    // Title
    this.titleText = this.add.text(cx, 88, 'NEON FUSION CITY', {
      fontFamily: 'monospace',
      fontSize: '52px',
      fontStyle: 'bold',
      color: '#a78bfa',
      stroke: '#3b0764',
      strokeThickness: 6,
      shadow: { offsetX: 0, offsetY: 0, color: '#8B5CF6', blur: 24, fill: true },
    }).setOrigin(0.5)

    this.add.text(cx, 138, '3D CYBERPUNK ACTION-RPG · ZELDA×DIABLO COMBAT · 256 FUSIONS', {
      fontFamily: 'monospace',
      fontSize: '14px',
      color: '#06B6D4',
      letterSpacing: 2,
    }).setOrigin(0.5)

    // Live Fusion Showcase Card
    this._createShowcaseCard(cx, 252)

    // Main Menu Buttons
    this.menuFocusIdx = 0
    this.newGameBtn = this._createButton(cx, 392, 'NEW GAME', COLORS.neonCyan, () => {
      SoundFX.playSfx('ui_select')
      this._openStarterSelector()
    })

    const hasSaveSync = SaveManager.hasSaveSync()
    const meta = SaveManager.getSaveMetaSync()
    this.hasSaveSync = hasSaveSync

    this.continueBtn = this._createButton(cx, 464, 'CONTINUE', COLORS.neonPurple, () => {
      SoundFX.playSfx('ui_select')
      this.scene.start('WorldScene', { loadSave: true })
    }, !hasSaveSync)

    if (meta) {
      this.saveMetaText = this.add.text(
        cx,
        504,
        `Lead: ${meta.leadName} Lv.${meta.leadLevel}  ·  ${meta.badgesCount}/5 Badges  ·  ${meta.credits}¢`,
        { fontFamily: 'monospace', fontSize: '12px', color: '#94A3B8' }
      ).setOrigin(0.5)
    } else if (!hasSaveSync) {
      // Async IndexedDB fallback check
      SaveManager.hasSave().then(exists => {
        if (exists && this.scene.isActive('MenuScene')) {
          this.scene.restart()
        }
      })
    }

    // Mute toggle pill & controls strip
    const muteLabel = this.add.text(GAME_WIDTH - 24, 24, SoundFX.muted ? '[M] AUDIO: OFF' : '[M] AUDIO: ON', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: SoundFX.muted ? '#64748B' : '#06B6D4',
      backgroundColor: '#111122',
      padding: { x: 10, y: 6 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true })

    muteLabel.on('pointerdown', () => {
      const m = SoundFX.toggleMute()
      muteLabel.setText(m ? '[M] AUDIO: OFF' : '[M] AUDIO: ON')
      muteLabel.setColor(m ? '#64748B' : '#06B6D4')
    })

    this.input.keyboard.on('keydown-M', () => {
      const m = SoundFX.toggleMute()
      muteLabel.setText(m ? '[M] AUDIO: OFF' : '[M] AUDIO: ON')
      muteLabel.setColor(m ? '#64748B' : '#06B6D4')
    })

    this.add.text(cx, GAME_HEIGHT - 28, 'WASD / L-Stick Move · SPACE / X Slash · SHIFT / B Dodge · A / E Use · Gamepad Ready', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#64748B',
    }).setOrigin(0.5)

    this.tweens.add({
      targets: this.titleText,
      scaleX: { from: 1, to: 1.03 },
      scaleY: { from: 1, to: 1.03 },
      duration: 2200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })
  }

  _createShowcaseCard(cx, cy) {
    this.add.rectangle(cx, cy, 430, 124, 0x0e0f1f, 0.88).setStrokeStyle(1, COLORS.neonPurple, 0.55)
    this.add.text(cx, cy - 46, 'LIVE DNA FUSION REACTOR PREVIEW', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#EC4899',
    }).setOrigin(0.5)

    this.showcaseLeft = this.add.image(cx - 140, cy + 8, 'creature_1').setScale(0.85)
    this.add.text(cx - 88, cy + 8, '+', { fontFamily: 'monospace', fontSize: '20px', color: '#64748B' }).setOrigin(0.5)
    this.showcaseRight = this.add.image(cx - 38, cy + 8, 'creature_5').setScale(0.85)
    this.add.text(cx + 12, cy + 8, '⇒', { fontFamily: 'monospace', fontSize: '22px', color: '#06B6D4' }).setOrigin(0.5)
    this.showcaseFused = this.add.image(cx + 76, cy + 6, 'creature_1').setScale(1.1)
    this.showcaseName = this.add.text(cx + 158, cy - 4, '', {
      fontFamily: 'monospace',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5)
    this.showcaseType = this.add.text(cx + 158, cy + 16, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#06B6D4',
    }).setOrigin(0.5)

    let pairIdx = 0
    const refreshShowcase = () => {
      const [idA, idB] = SHOWCASE_PAIRS[pairIdx % SHOWCASE_PAIRS.length]
      pairIdx++
      const spA = creaturesData.find(c => c.id === idA)
      const spB = creaturesData.find(c => c.id === idB)
      const crA = new Creature(spA, 10)
      const crB = new Creature(spB, 10)
      const prev = previewFusion(crA, crB)
      const keyFused = SpriteForge.ensureCreatureTexture(this, prev.creature)

      this.showcaseLeft.setTexture(`creature_${idA}`)
      this.showcaseRight.setTexture(`creature_${idB}`)
      this.showcaseFused.setTexture(keyFused)
      this.showcaseName.setText(prev.creature.name)
      this.showcaseType.setText(prev.creature.types.map(t => t.toUpperCase()).join(' / '))
    }
    refreshShowcase()
    this.time.addEvent({ delay: 2600, loop: true, callback: refreshShowcase })
  }

  _openStarterSelector() {
    if (this.starterModalOpen) return
    this.starterModalOpen = true
    const cx = GAME_WIDTH / 2
    const cy = GAME_HEIGHT / 2

    const backdrop = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x05050b, 0.86)
      .setDepth(50)
      .setInteractive()
    const panel = this.add.rectangle(cx, cy, 820, 440, 0x101226, 0.98)
      .setStrokeStyle(2, COLORS.neonCyan, 0.8)
      .setDepth(51)
    const title = this.add.text(cx, cy - 184, 'CHOOSE YOUR STARTER COMPANION', {
      fontFamily: 'monospace',
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(52)
    const subtitle = this.add.text(cx, cy - 154, 'Or roll a level-5 Prototype Fusion right out of the gate!', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#94A3B8',
    }).setOrigin(0.5).setDepth(52)

    this.starterModalObjects.push(backdrop, panel, title, subtitle)

    const starters = [
      { id: 1, label: 'VOLTIX',    role: 'Speed Striker', color: COLORS.neonCyan,   isFusion: false },
      { id: 2, label: 'PYRATH',    role: 'Burst Bruiser', color: COLORS.neonOrange, isFusion: false },
      { id: 5, label: 'AQUADRIFT', role: 'Tactical Tank', color: COLORS.neonBlue,   isFusion: false },
      { id: 0, label: 'FUSION PROTO', role: 'Random Dual-Type', color: COLORS.neonPink, isFusion: true },
    ]

    starters.forEach((st, idx) => {
      const cardX = cx - 285 + idx * 190
      const cardY = cy + 12
      const card = this.add.rectangle(cardX, cardY, 172, 260, 0x171a36, 1)
        .setStrokeStyle(2, st.color, 0.7)
        .setDepth(52)
        .setInteractive({ useHandCursor: true })

      let spriteKey = `creature_${st.id}`
      let typeLabel = ''
      let statsText = ''
      if (st.isFusion) {
        const spA = creaturesData.find(c => c.id === 1)
        const spB = creaturesData.find(c => c.id === 2)
        const prev = previewFusion(new Creature(spA, 5), new Creature(spB, 5))
        spriteKey = SpriteForge.ensureCreatureTexture(this, prev.creature)
        typeLabel = 'DUAL-TYPE FUSION'
        statsText = 'Bonus +15% Base Stats\n+ Fusion Synergy Move'
      } else {
        const sp = creaturesData.find(c => c.id === st.id)
        typeLabel = sp.type.toUpperCase()
        statsText = `HP ${sp.baseHp} · ATK ${sp.baseAtk}\nDEF ${sp.baseDef} · SPD ${sp.baseSpd}`
      }

      const spr = this.add.image(cardX, cardY - 56, spriteKey).setScale(1.6).setDepth(53)
      const nameT = this.add.text(cardX, cardY + 26, st.label, {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(53)
      const roleT = this.add.text(cardX, cardY + 48, `${typeLabel}\n${st.role}`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        align: 'center',
        color: TYPE_COLORS[st.isFusion ? 'shadow' : creaturesData.find(c => c.id === st.id).type]?.css || '#EC4899',
      }).setOrigin(0.5).setDepth(53)
      const stT = this.add.text(cardX, cardY + 90, statsText, {
        fontFamily: 'monospace',
        fontSize: '10px',
        align: 'center',
        color: '#94A3B8',
      }).setOrigin(0.5).setDepth(53)

      const launchStarter = () => {
        SoundFX.playSfx('capture_win')
        this.scene.start('WorldScene', {
          newGame: true,
          starterId: st.id || 1,
          isSurpriseFusion: st.isFusion,
        })
      }

      card.on('pointerover', () => {
        card.setFillStyle(0x23274d, 1)
        card.setStrokeStyle(3, st.color, 1)
        SoundFX.playSfx('ui_move')
      })
      card.on('pointerout', () => {
        card.setFillStyle(0x171a36, 1)
        card.setStrokeStyle(2, st.color, 0.7)
      })
      card.on('pointerdown', launchStarter)

      if (!this.starterCards) this.starterCards = []
      this.starterCards.push({ card, color: st.color, launch: launchStarter })
      this.starterModalObjects.push(card, spr, nameT, roleT, stT)
    })

    this.starterFocusIdx = 0
    this.starterCards[0]?.card.setStrokeStyle(3, 0xfacc15, 1)

    const cancelBtn = this.add.text(cx, cy + 186, '[ESC / B] BACK TO MENU', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#94A3B8',
      backgroundColor: '#1b1d36',
      padding: { x: 14, y: 8 },
    }).setOrigin(0.5).setDepth(53).setInteractive({ useHandCursor: true })

    const closeModal = () => {
      SoundFX.playSfx('ui_back')
      this.starterModalObjects.forEach(o => o.destroy())
      this.starterModalObjects = []
      this.starterCards = []
      this.starterModalOpen = false
    }
    this._starterCloseFn = closeModal
    cancelBtn.on('pointerdown', closeModal)
    this.input.keyboard.once('keydown-ESC', () => {
      if (this.starterModalOpen) closeModal()
    })
    this.starterModalObjects.push(cancelBtn)
  }

  _handleMenuGamepad() {
    const pad = GamepadManager.poll()
    if (!pad.connected) return

    if (this.starterModalOpen && this.starterCards?.length) {
      if (pad.navX !== 0) {
        const prev = this.starterCards[this.starterFocusIdx]
        prev?.card.setStrokeStyle(2, prev.color, 0.7)
        this.starterFocusIdx = (this.starterFocusIdx + pad.navX + this.starterCards.length) % this.starterCards.length
        const next = this.starterCards[this.starterFocusIdx]
        next?.card.setStrokeStyle(3, 0xfacc15, 1)
        SoundFX.playSfx('ui_move')
      }
      if (pad.just(GP.A) || pad.just(GP.START)) {
        this.starterCards[this.starterFocusIdx]?.launch?.()
      } else if (pad.just(GP.B)) {
        this._starterCloseFn?.()
      }
      return
    }

    if (pad.navY !== 0 && this.hasSaveSync) {
      this.menuFocusIdx = this.menuFocusIdx === 0 ? 1 : 0
      SoundFX.playSfx('ui_move')
      this.newGameBtn?.drawFocus?.(this.menuFocusIdx === 0)
      this.continueBtn?.drawFocus?.(this.menuFocusIdx === 1)
    }
    if (pad.just(GP.A) || pad.just(GP.START)) {
      if (this.menuFocusIdx === 1 && this.hasSaveSync) {
        SoundFX.playSfx('ui_select')
        this.scene.start('WorldScene', { loadSave: true })
      } else {
        SoundFX.playSfx('ui_select')
        this._openStarterSelector()
      }
    }
  }

  update(_time, delta) {
    this._handleMenuGamepad()
    if (CyberRenderer3D.isReady()) {
      const atmo = this.atmosphere ? this.atmosphere.update(delta / 1000) : null
      CyberRenderer3D.renderMenuFrame(delta, atmo)
      this.gridGraphics.clear()
      return
    }
    const g = this.gridGraphics
    g.clear()
    this.gridOffset = (this.gridOffset + delta * 0.035) % 40
    const spacing = 40

    g.lineStyle(1, COLORS.neonPurple, 0.14)
    for (let x = 0; x <= GAME_WIDTH; x += spacing) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, GAME_HEIGHT)
      g.strokePath()
    }

    g.lineStyle(1, COLORS.neonCyan, 0.14)
    for (let y = -spacing + this.gridOffset; y <= GAME_HEIGHT; y += spacing) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(GAME_WIDTH, y)
      g.strokePath()
    }

    g.lineStyle(2, COLORS.neonPink, 0.4)
    g.beginPath()
    g.moveTo(0, GAME_HEIGHT * 0.65)
    g.lineTo(GAME_WIDTH, GAME_HEIGHT * 0.65)
    g.strokePath()
  }

  _createButton(x, y, label, color, onClick, disabled = false) {
    const W = 280
    const H = 52
    const left = x - W / 2
    const top = y - H / 2

    const border = this.add.graphics()
    const drawState = (hover) => {
      border.clear()
      border.lineStyle(hover ? 3 : 2, disabled ? 0x444455 : color, 1)
      border.strokeRect(left, top, W, H)
      border.fillStyle(disabled ? 0x111118 : color, disabled ? 0.05 : hover ? 0.22 : 0.09)
      border.fillRect(left, top, W, H)
    }
    drawState(false)

    const txt = this.add.text(x, y, label, {
      fontFamily: 'monospace',
      fontSize: '21px',
      fontStyle: hoverStyle(disabled),
      color: disabled ? '#555566' : '#ffffff',
    }).setOrigin(0.5)

    if (disabled) return { border, txt }

    const zone = this.add.zone(x, y, W, H).setInteractive({ useHandCursor: true })
    zone.on('pointerover', () => {
      drawState(true)
      txt.setStyle({ color: '#ffffff', fontStyle: 'bold' })
      SoundFX.playSfx('ui_move')
    })
    zone.on('pointerout', () => {
      drawState(false)
      txt.setStyle({ color: '#ffffff', fontStyle: 'normal' })
    })
    zone.on('pointerdown', onClick)
    return { border, txt, zone, drawFocus: drawState }
  }
}

function hoverStyle(disabled) {
  return disabled ? 'normal' : 'bold'
}
