// ─────────────────────────────────────────────
// FusionScene.js — Interactive 256-Combo DNA Fusion Lab & PC Storage
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { GAME_WIDTH, GAME_HEIGHT, COLORS, TYPE_COLORS } from '../config.js'
import { previewFusion, fuseCreatures } from '../systems/FusionSystem.js'
import SpriteForge from '../systems/SpriteForge.js'
import SoundFX from '../systems/SoundFX.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'

export default class FusionScene extends Phaser.Scene {
  constructor() {
    super('FusionScene')
  }

  init(data) {
    this.worldScene = data.worldScene
    this.tab = 'fusion' // 'fusion' | 'storage'
    this.selectedHeadRef = null // { store: 'party'|'box', index }
    this.selectedBodyRef = null
    this.selectingSlot = 'head' // 'head' | 'body'
    this.uiNodes = []
    this.animating = false
  }

  create() {
    const W = GAME_WIDTH
    const H = GAME_HEIGHT
    const has3D = CyberRenderer3D.isReady()
    this.cameras.main.setBackgroundColor(has3D ? 'rgba(0,0,0,0)' : 0x060711)
    this.currentPreviewCreature = null
    if (!has3D) {
      this.add.rectangle(W / 2, H / 2, W, H, 0x060711, 0.94)
      this.add.rectangle(W / 2, H / 2, W - 28, H - 28, 0x0c0e1f, 0.98)
        .setStrokeStyle(2, COLORS.neonPurple, 0.75)
    } else {
      // Frosted frame leaving right reactor viewport clear for spinning 3D Voxel Hybrid
      this.add.rectangle(W / 2, 42, W - 28, 60, 0x090b1a, 0.85).setStrokeStyle(1, COLORS.neonPurple, 0.7)
    }

    // Header
    this.add.text(36, 26, 'DNA FUSION REACTOR & STORAGE LAB', {
      fontFamily: 'monospace',
      fontSize: '20px',
      fontStyle: 'bold',
      color: '#c084fc',
    })
    this.tabFusionBtn = this.add.text(460, 26, '[1] FUSION REACTOR', {
      fontFamily: 'monospace',
      fontSize: '13px',
      backgroundColor: '#312e81',
      color: '#ffffff',
      padding: { x: 10, y: 6 },
    }).setInteractive({ useHandCursor: true })
    this.tabStorageBtn = this.add.text(632, 26, '[2] PARTY / PC BOX', {
      fontFamily: 'monospace',
      fontSize: '13px',
      backgroundColor: '#1e293b',
      color: '#94A3B8',
      padding: { x: 10, y: 6 },
    }).setInteractive({ useHandCursor: true })
    const closeBtn = this.add.text(W - 36, 26, '[ESC] EXIT LAB', {
      fontFamily: 'monospace',
      fontSize: '13px',
      backgroundColor: '#4c1d95',
      color: '#ffffff',
      padding: { x: 10, y: 6 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true })

    this.tabFusionBtn.on('pointerdown', () => this._switchTab('fusion'))
    this.tabStorageBtn.on('pointerdown', () => this._switchTab('storage'))
    closeBtn.on('pointerdown', () => this._close())

    this.input.keyboard.on('keydown-ONE', () => this._switchTab('fusion'))
    this.input.keyboard.on('keydown-TWO', () => this._switchTab('storage'))
    this.input.keyboard.on('keydown-TAB', (e) => {
      e.preventDefault?.()
      if (this.tab === 'fusion' && this.selectedHeadRef && this.selectedBodyRef) {
        const tmp = this.selectedHeadRef
        this.selectedHeadRef = this.selectedBodyRef
        this.selectedBodyRef = tmp
        SoundFX.playSfx('ui_move')
        this._render()
      }
    })
    this.input.keyboard.on('keydown-ESC', () => this._close())

    // Auto-select first 2 distinct creatures if available
    const all = this._allCreatures()
    if (all.length >= 2) {
      this.selectedHeadRef = { store: all[0].store, index: all[0].index }
      this.selectedBodyRef = { store: all[1].store, index: all[1].index }
    }

    this._render()
  }

  _allCreatures() {
    const player = this.worldScene.player
    const out = []
    player.party.forEach((c, index) => out.push({ store: 'party', index, creature: c }))
    player.box.forEach((c, index) => out.push({ store: 'box', index, creature: c }))
    return out
  }

  _getByRef(ref) {
    if (!ref) return null
    const player = this.worldScene.player
    const list = ref.store === 'party' ? player.party : player.box
    return list[ref.index] || null
  }

  _sameRef(a, b) {
    return a && b && a.store === b.store && a.index === b.index
  }

  _switchTab(next) {
    if (this.animating) return
    SoundFX.playSfx('ui_move')
    this.tab = next
    this.tabFusionBtn.setBackgroundColor(next === 'fusion' ? '#312e81' : '#1e293b')
    this.tabFusionBtn.setColor(next === 'fusion' ? '#ffffff' : '#94A3B8')
    this.tabStorageBtn.setBackgroundColor(next === 'storage' ? '#312e81' : '#1e293b')
    this.tabStorageBtn.setColor(next === 'storage' ? '#ffffff' : '#94A3B8')
    this._render()
  }

  _clearDynamic() {
    this.uiNodes.forEach(n => n.destroy())
    this.uiNodes = []
  }

  _render() {
    this._clearDynamic()
    if (this.tab === 'fusion') {
      this._renderFusionTab()
    } else {
      this._renderStorageTab()
    }
  }

  _renderFusionTab() {
    const all = this._allCreatures()

    // Left panel: Roster
    const rosterBg = this.add.rectangle(210, 345, 340, 510, 0x11132b, 0.95)
      .setStrokeStyle(1, COLORS.neonCyan, 0.4)
    const rosterHdr = this.add.text(56, 102, `SELECT DONORS (${this.selectingSlot === 'head' ? 'PICKING HEAD' : 'PICKING BODY'})`, {
      fontFamily: 'monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#06B6D4',
    })
    const toggleSlotBtn = this.add.text(56, 124, `ACTIVE PICK: [${this.selectingSlot.toUpperCase()}] (Click to Switch)`, {
      fontFamily: 'monospace',
      fontSize: '11px',
      backgroundColor: '#1e293b',
      color: '#FACC15',
      padding: { x: 6, y: 4 },
    }).setInteractive({ useHandCursor: true })
    toggleSlotBtn.on('pointerdown', () => {
      this.selectingSlot = this.selectingSlot === 'head' ? 'body' : 'head'
      SoundFX.playSfx('ui_move')
      this._render()
    })
    this.uiNodes.push(rosterBg, rosterHdr, toggleSlotBtn)

    all.slice(0, 10).forEach((entry, row) => {
      const y = 172 + row * 42
      const isHead = this._sameRef(entry, this.selectedHeadRef)
      const isBody = this._sameRef(entry, this.selectedBodyRef)
      const borderCol = isHead ? COLORS.neonCyan : isBody ? COLORS.neonPink : 0x2d2d4e

      const rowBox = this.add.rectangle(210, y, 316, 36, 0x181b38, 1)
        .setStrokeStyle(isHead || isBody ? 2 : 1, borderCol, 0.9)
        .setInteractive({ useHandCursor: true })
      const key = SpriteForge.ensureCreatureTexture(this, entry.creature)
      const icon = this.add.image(72, y, key).setScale(0.45)
      const tag = isHead ? '[HEAD] ' : isBody ? '[BODY] ' : entry.store === 'box' ? '[BOX] ' : ''
      const label = this.add.text(94, y, `${tag}${entry.creature.name} Lv.${entry.creature.level}`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: isHead ? '#38BDF8' : isBody ? '#F472B6' : '#E2E8F0',
      }).setOrigin(0, 0.5)

      rowBox.on('pointerdown', () => {
        if (this.animating) return
        SoundFX.playSfx('ui_select')
        const picked = { store: entry.store, index: entry.index }
        if (this.selectingSlot === 'head') {
          if (!this._sameRef(picked, this.selectedBodyRef)) {
            this.selectedHeadRef = picked
            this.selectingSlot = 'body'
          }
        } else {
          if (!this._sameRef(picked, this.selectedHeadRef)) {
            this.selectedBodyRef = picked
            this.selectingSlot = 'head'
          }
        }
        this._render()
      })

      this.uiNodes.push(rowBox, icon, label)
    })

    // Right panel: Reactor Preview
    const rx = 660
    const has3D = CyberRenderer3D.isReady()
    const reactorBg = this.add.rectangle(rx, 345, 510, 510, 0x11132b, has3D ? 0.32 : 0.95)
      .setStrokeStyle(1, COLORS.neonPurple, 0.55)
    this.uiNodes.push(reactorBg)

    const headC = this._getByRef(this.selectedHeadRef)
    const bodyC = this._getByRef(this.selectedBodyRef)

    if (!headC || !bodyC || this._sameRef(this.selectedHeadRef, this.selectedBodyRef)) {
      this.currentPreviewCreature = null
      const msg = this.add.text(rx, 340, 'Capture at least 2 distinct creatures\nto unlock DNA Fusion!', {
        fontFamily: 'monospace',
        fontSize: '16px',
        align: 'center',
        color: '#94A3B8',
      }).setOrigin(0.5)
      this.uiNodes.push(msg)
      return
    }

    const preview = previewFusion(headC, bodyC)
    const fc = preview.creature
    this.currentPreviewCreature = fc
    const headKey = SpriteForge.ensureCreatureTexture(this, headC)
    const bodyKey = SpriteForge.ensureCreatureTexture(this, bodyC)
    const fusedKey = SpriteForge.ensureCreatureTexture(this, fc)
    if (has3D) CyberRenderer3D.ensureVoxelMeshFromTexture(this, fusedKey)

    const headBox = this.add.rectangle(rx - 155, 165, 128, 108, 0x181b38, 0.85).setStrokeStyle(2, COLORS.neonCyan, 0.8)
    const headSpr = this.add.image(rx - 155, 155, headKey).setScale(1.0)
    const headLbl = this.add.text(rx - 155, 204, `HEAD: ${headC.name}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#38BDF8',
    }).setOrigin(0.5)

    const swapBtn = this.add.text(rx, 165, '⇄\n[TAB]\nSWAP', {
      fontFamily: 'monospace',
      fontSize: '12px',
      align: 'center',
      color: '#FACC15',
      backgroundColor: '#1e293b',
      padding: { x: 10, y: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    swapBtn.on('pointerdown', () => {
      const tmp = this.selectedHeadRef
      this.selectedHeadRef = this.selectedBodyRef
      this.selectedBodyRef = tmp
      SoundFX.playSfx('ui_move')
      this._render()
    })

    const bodyBox = this.add.rectangle(rx + 155, 165, 128, 108, 0x181b38, 0.85).setStrokeStyle(2, COLORS.neonPink, 0.8)
    const bodySpr = this.add.image(rx + 155, 155, bodyKey).setScale(1.0)
    const bodyLbl = this.add.text(rx + 155, 204, `BODY: ${bodyC.name}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#F472B6',
    }).setOrigin(0.5)

    // Fused preview centerpiece (3D engine spins voxel creature live inside cutout when available)
    const ring = this.add.circle(rx, 298, 56, fc.color, has3D ? 0.04 : 0.14).setStrokeStyle(2, COLORS.neonPurple, has3D ? 0.3 : 0.8)
    const fusedSpr = this.add.image(rx, 296, fusedKey).setScale(1.85).setVisible(!has3D)
    const fusedTitle = this.add.text(rx, 366, `${fc.name}  (Lv.${fc.level})`, {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5)
    const typeStr = fc.types.map(t => t.toUpperCase()).join(' / ')
    const typeColor = TYPE_COLORS[fc.types[0]]?.css || '#06B6D4'
    const fusedType = this.add.text(rx, 390, `${typeStr}  ·  Trait: ${fc.trait.name}`, {
      fontFamily: 'monospace', fontSize: '12px', color: typeColor,
    }).setOrigin(0.5)

    const statsSummary = this.add.text(
      rx,
      422,
      `HP ${fc.maxHp}   ATK ${fc.atk}   DEF ${fc.def}   SPD ${fc.spd}`,
      { fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#10B981' }
    ).setOrigin(0.5)

    const movesList = fc.moves
      .map(m => `${m.isFusionMove ? '★ ' : '• '}${m.name} (${m.type.toUpperCase()} ${m.power})`)
      .join('\n')
    const movesTxt = this.add.text(rx, 480, movesList, {
      fontFamily: 'monospace',
      fontSize: '12px',
      align: 'center',
      color: '#cbd5e1',
    }).setOrigin(0.5)

    const fuseBtn = this.add.rectangle(rx, 558, 280, 46, COLORS.neonPurple, 0.35)
      .setStrokeStyle(2, COLORS.neonPink, 1)
      .setInteractive({ useHandCursor: true })
    const fuseTxt = this.add.text(rx, 558, 'INITIATE DNA FUSION', {
      fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5)

    fuseBtn.on('pointerover', () => fuseBtn.setFillStyle(COLORS.neonPurple, 0.6))
    fuseBtn.on('pointerout', () => fuseBtn.setFillStyle(COLORS.neonPurple, 0.35))
    fuseBtn.on('pointerdown', () => this._performFusion(headSpr, bodySpr, fusedSpr))

    this.uiNodes.push(
      headBox, headSpr, headLbl, swapBtn, bodyBox, bodySpr, bodyLbl,
      ring, fusedSpr, fusedTitle, fusedType, statsSummary, movesTxt, fuseBtn, fuseTxt
    )
  }

  _performFusion(headSpr, bodySpr, fusedSpr) {
    if (this.animating) return
    const headC = this._getByRef(this.selectedHeadRef)
    const bodyC = this._getByRef(this.selectedBodyRef)
    if (!headC || !bodyC || this._sameRef(this.selectedHeadRef, this.selectedBodyRef)) return

    this.animating = true
    SoundFX.playSfx('fusion')

    // Animate donor sprites converging into the fused creature
    this.tweens.add({ targets: headSpr, x: fusedSpr.x, y: fusedSpr.y, scale: 0.2, alpha: 0, duration: 520, ease: 'Cubic.easeIn' })
    this.tweens.add({ targets: bodySpr, x: fusedSpr.x, y: fusedSpr.y, scale: 0.2, alpha: 0, duration: 520, ease: 'Cubic.easeIn' })

    this.time.delayedCall(540, () => {
      const newCreature = fuseCreatures(headC, bodyC)
      SpriteForge.ensureCreatureTexture(this, newCreature)

      // Flash burst
      this.cameras.main.flash(320, 236, 72, 153)
      const player = this.worldScene.player

      // Remove higher index first if in same storage list
      const refs = [this.selectedHeadRef, this.selectedBodyRef].sort((a, b) => {
        if (a.store === b.store) return b.index - a.index
        return 0
      })
      for (const r of refs) {
        if (r.store === 'party') player.party.splice(r.index, 1)
        else player.box.splice(r.index, 1)
      }

      // Ensure party never ends up empty if fusing 1 party + 1 box or 2 party
      player.addCreature(newCreature)
      if (player.party.length === 0 && player.box.length > 0) {
        player.party.push(player.box.shift())
      }

      this.worldScene.registerFusionCreated(newCreature)
      this.selectedHeadRef = null
      this.selectedBodyRef = null
      const all = this._allCreatures()
      if (all.length >= 2) {
        this.selectedHeadRef = { store: all[0].store, index: all[0].index }
        this.selectedBodyRef = { store: all[1].store, index: all[1].index }
      }
      this.animating = false
      this._render()
    })
  }

  _renderStorageTab() {
    if (CyberRenderer3D.isReady()) {
      const backdrop = this.add.rectangle(GAME_WIDTH / 2, 354, GAME_WIDTH - 28, 536, 0x0a0c1c, 0.84)
        .setStrokeStyle(1, COLORS.neonPurple, 0.65)
      this.uiNodes.push(backdrop)
    }
    const player = this.worldScene.player
    const partyHdr = this.add.text(60, 98, `ACTIVE PARTY (${player.party.length}/6) — Click to Set Lead or Move to Box`, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#06B6D4',
    })
    const boxHdr = this.add.text(500, 98, `PC STORAGE BOX (${player.box.length}) — Click to Add to Party`, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#EC4899',
    })
    this.uiNodes.push(partyHdr, boxHdr)

    player.party.forEach((c, idx) => {
      const y = 152 + idx * 72
      const card = this.add.rectangle(260, y, 400, 62, 0x171a34).setStrokeStyle(2, idx === 0 ? COLORS.neonGold : COLORS.neonCyan, 0.7)
      const spr = this.add.image(90, y, SpriteForge.ensureCreatureTexture(this, c)).setScale(0.72)
      const info = this.add.text(130, y - 16, `${idx === 0 ? '★ LEAD: ' : ''}${c.name} Lv.${c.level} (${c.types.join('/').toUpperCase()})`, {
        fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffffff',
      })
      const hp = this.add.text(130, y + 4, `HP ${c.currentHp}/${c.maxHp}  ATK ${c.atk}  SPD ${c.spd}`, {
        fontFamily: 'monospace', fontSize: '11px', color: '#94A3B8',
      })
      this.uiNodes.push(card, spr, info, hp)

      if (idx > 0) {
        const leadBtn = this.add.text(360, y - 10, 'LEAD', {
          fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#1e3a8a', color: '#ffffff', padding: { x: 6, y: 3 },
        }).setInteractive({ useHandCursor: true })
        leadBtn.on('pointerdown', () => {
          const picked = player.party.splice(idx, 1)[0]
          player.party.unshift(picked)
          SoundFX.playSfx('ui_select')
          this._render()
        })
        this.uiNodes.push(leadBtn)
      }

      if (player.party.length > 1) {
        const boxBtn = this.add.text(412, y - 10, 'BOX', {
          fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#4c1d95', color: '#ffffff', padding: { x: 6, y: 3 },
        }).setInteractive({ useHandCursor: true })
        boxBtn.on('pointerdown', () => {
          const moved = player.party.splice(idx, 1)[0]
          player.box.push(moved)
          SoundFX.playSfx('ui_select')
          this._render()
        })
        this.uiNodes.push(boxBtn)
      }
    })

    player.box.slice(0, 7).forEach((c, idx) => {
      const y = 152 + idx * 66
      const card = this.add.rectangle(700, y, 400, 56, 0x171a34).setStrokeStyle(1, COLORS.neonPink, 0.6)
      const spr = this.add.image(532, y, SpriteForge.ensureCreatureTexture(this, c)).setScale(0.66)
      const info = this.add.text(570, y - 14, `${c.name} Lv.${c.level} (${c.types.join('/').toUpperCase()})`, {
        fontFamily: 'monospace', fontSize: '12px', color: '#ffffff',
      })
      const moveBtn = this.add.text(812, y - 8, player.party.length < 6 ? '+ PARTY' : 'FULL', {
        fontFamily: 'monospace',
        fontSize: '11px',
        backgroundColor: player.party.length < 6 ? '#047857' : '#334155',
        color: '#ffffff',
        padding: { x: 6, y: 4 },
      })
      if (player.party.length < 6) {
        moveBtn.setInteractive({ useHandCursor: true })
        moveBtn.on('pointerdown', () => {
          const moved = player.box.splice(idx, 1)[0]
          player.party.push(moved)
          SoundFX.playSfx('ui_select')
          this._render()
        })
      }
      this.uiNodes.push(card, spr, info, moveBtn)
    })
  }

  update(_time, delta) {
    if (CyberRenderer3D.isReady()) {
      CyberRenderer3D.renderFusionFrame(this, delta, this.tab === 'fusion' ? this.currentPreviewCreature : null)
    }
  }

  _close() {
    if (this.animating) return
    SoundFX.playSfx('ui_back')
    this.worldScene.events.emit('party-update', this.worldScene.player.party)
    this.worldScene.events.emit('hud-visible', true)
    this.worldScene.saveProgress()
    this.scene.stop('FusionScene')
    this.scene.resume('WorldScene')
  }
}
