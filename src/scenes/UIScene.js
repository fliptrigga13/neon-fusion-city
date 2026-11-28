// ─────────────────────────────────────────────
// UIScene.js — Cyberpunk HUD, Live Radar Minimap,
// Stamina & Drift Meters, Interactive Fishing Minigame,
// Kiroshi Scanner, & 3-Tab Activities / Fish Journal Modal
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { COLORS, GAME_WIDTH, GAME_HEIGHT, MAP_WIDTH, MAP_HEIGHT, TILE_SIZE, TILES } from '../config.js'
import SpriteForge from '../systems/SpriteForge.js'
import SoundFX from '../systems/SoundFX.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'
import GamepadManager, { GP } from '../systems/GamepadManager.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }
import itemsData from '../data/items.json' with { type: 'json' }
import { HOWTO_SECTIONS } from '../systems/HowToGuide.js'

export default class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene')
  }

  init(data) {
    this.worldScene = data?.worldScene || this.scene.get('WorldScene')
    this.modalNodes = []
    this.lastState = null
    this.journalTab = 'missions'
  }

  create() {
    const W = GAME_WIDTH
    const H = GAME_HEIGHT

    const UI_FONT = '"Segoe UI", system-ui, -apple-system, sans-serif'
    const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

    // ── Top-Left Compact Glassmorphic Status Card ──
    this.add.rectangle(184, 42, 340, 62, 0x060918, 0.84).setStrokeStyle(1, 0x22d3ee, 0.48)
    this.add.rectangle(15, 42, 3, 62, 0x22d3ee, 0.95)
    this.zoneText = this.add.text(26, 17, 'DOWNTOWN CORE', {
      fontFamily: UI_FONT, fontSize: '13px', fontStyle: 'bold', color: '#f1f5f9',
    })
    this.statsText = this.add.text(26, 35, '250¢  ·  0/5 Badges  ·  17:27 Sunset · Clear', {
      fontFamily: MONO_FONT, fontSize: '10.5px', color: '#38bdf8',
    })
    this.padBadge = this.add.text(348, 17, '🎮 PAD', {
      fontFamily: MONO_FONT, fontSize: '9.5px', fontStyle: 'bold', color: '#475569', backgroundColor: '#0f172a', padding: { x: 5, y: 2 },
    }).setOrigin(1, 0)
    this.heatText = this.add.text(26, 51, 'HEAT: ☆☆☆☆☆', {
      fontFamily: MONO_FONT, fontSize: '10.5px', fontStyle: 'bold', color: '#64748b',
    })
    this.staminaLabel = this.add.text(218, 52, 'STA', {
      fontFamily: MONO_FONT, fontSize: '9.5px', fontStyle: 'bold', color: '#34d399',
    })
    this.add.rectangle(244, 58, 102, 5, 0x0f172a, 0.9).setOrigin(0, 0.5)
    this.staminaFill = this.add.rectangle(244, 58, 102, 4, 0x10b981).setOrigin(0, 0.5)

    // ── Top-Center Live Compass Bar ──
    this.add.rectangle(W / 2, 24, 244, 24, 0x060918, 0.84).setStrokeStyle(1, 0x3b4870, 0.78)
    this.compassTicks = this.add.text(W / 2, 24, 'N · NE · E · SE · S · SW · W · NW', {
      fontFamily: MONO_FONT, fontSize: '11px', fontStyle: 'bold', color: '#cbd5e1',
    }).setOrigin(0.5)
    this.compassRacePip = this.add.circle(W / 2, 34, 3, 0xfb923c, 1)
    this.add.triangle(W / 2, 12, -4, 0, 4, 0, 0, 5, 0x22d3ee, 1)

    // ── Single-Row Compact Glass Action Dock (y = 78) ──
    let dockX = 14
    const mkPill = (label, col, cb) => {
      const myX = dockX
      const btn = this.add.text(myX, 78, label, {
        fontFamily: UI_FONT, fontSize: '9.5px', fontStyle: 'bold', color: col, backgroundColor: '#060918b8', padding: { x: 5, y: 3 },
      }).setInteractive({ useHandCursor: true })
      // crystalwizard's layering (2026-11-27): city background, then a
      // semi-transparent white block, then the button a bit smaller than
      // the block, so the buttons stop fading into the busy city.
      const plate = this.add.rectangle(myX + btn.width / 2, 78 + btn.height / 2, btn.width + 10, btn.height + 8, 0xffffff, 0.55)
      this.children.moveBelow(plate, btn)
      const origSetText = btn.setText.bind(btn)
      btn.setText = (t) => {
        const r = origSetText(t)
        plate.setSize(btn.width + 10, btn.height + 8)
        plate.setPosition(myX + btn.width / 2, 78 + btn.height / 2)
        return r
      }
      btn.on('pointerover', () => btn.setBackgroundColor('#16203ad8'))
      btn.on('pointerout', () => btn.setBackgroundColor('#060918b8'))
      btn.on('pointerdown', cb)
      dockX += Math.ceil(btn.width) + 14
      return btn
    }

    mkPill('[F] Fusion', '#f472b6', () => this.worldScene.openFusionLab())
    mkPill('[C] Dex', '#22d3ee', () => {
      this.worldScene.modalOpen = true
      this._openCyberDex()
    })
    mkPill('[G] Fish', '#38bdf8', () => this.worldScene.tryFish?.())
    mkPill('[J] Quests', '#ec4899', () => this.worldScene.openJournal?.())
    mkPill('[X] Scan', '#a78bfa', () => this.worldScene.triggerScanner?.())
    this.camPill = mkPill(`[V] ${CyberRenderer3D.getCameraModeName()}`, '#7dd3fc', () => {
      const mode = this.worldScene.cycleCamera?.() || CyberRenderer3D.cycleCameraMode()
      this.camPill.setText(`[V] ${mode}`)
    })
    mkPill('[T] +3h', '#fbbf24', () => this.worldScene.advanceTime?.(3))
    mkPill('[B] Sky', '#34d399', () => this.worldScene.cycleWeather?.())
    mkPill('[K] Save', '#10b981', () => {
      this.worldScene.saveProgress()
      this._showToast({ text: 'Saved to IndexedDB!', color: '#10B981' })
    })
    this.mutePill = mkPill(SoundFX.muted ? '[M] Off' : '[M] Sfx', '#fde047', () => {
      const m = SoundFX.toggleMute()
      this.mutePill.setText(m ? '[M] Off' : '[M] Sfx')
    })
    mkPill('[?] How to', '#facc15', () => {
      this.worldScene.modalOpen = true
      this._openHowTo()
    })

    // ── Left-Edge MANUAL Tab ──
    // crystalwizard's direction (2026-11-27): the game manual lives in a
    // drop-down menu on the left, like her Butter Cat page. This slim tab
    // is always on the left edge; clicking it drops the manual panel down
    // the left side. It wears the same white-block layering as the dock.
    const manualTabBtn = this.add.text(19, H / 2, 'M\nA\nN\nU\nA\nL', {
      fontFamily: UI_FONT, fontSize: '10px', fontStyle: 'bold', color: '#facc15',
      backgroundColor: '#060918b8', padding: { x: 4, y: 6 }, align: 'center', lineSpacing: 3,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    const manualTabPlate = this.add.rectangle(19, H / 2, manualTabBtn.width + 10, manualTabBtn.height + 10, 0xffffff, 0.55)
    this.children.moveBelow(manualTabPlate, manualTabBtn)
    manualTabBtn.on('pointerover', () => manualTabBtn.setBackgroundColor('#16203ad8'))
    manualTabBtn.on('pointerout', () => manualTabBtn.setBackgroundColor('#060918b8'))
    manualTabBtn.on('pointerdown', () => {
      if (this._activeModal === 'howto') {
        this._closeModal()
      } else {
        this.worldScene.modalOpen = true
        this._openHowTo()
      }
    })
    this.manualTab = manualTabBtn

    // ── Top-Right Live Radar Minimap (168x126) ──
    const mmX = W - 184
    const mmY = 14
    this._bakeMinimapTexture()
    this.add.rectangle(mmX + 84, mmY + 63, 172, 130, 0x060918, 0.90).setStrokeStyle(2, COLORS.neonCyan, 0.78)
    this.add.image(mmX, mmY, 'minimap_bg').setOrigin(0, 0)
    this.minimapDots = this.add.graphics()

    // Compact Active Contract Tracker directly below Minimap
    this.add.rectangle(mmX + 84, mmY + 158, 172, 42, 0x080c20, 0.90).setStrokeStyle(1, COLORS.neonPink, 0.65)
    this.contractTitle = this.add.text(mmX + 6, mmY + 141, 'CONTRACT: Master Angler', {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#F472B6',
    })
    this.contractProgressText = this.add.text(mmX + 6, mmY + 157, '0/3 · [J] Open Journal', {
      fontFamily: 'monospace', fontSize: '10px', color: '#CBD5E1',
    })

    // ── Top-Center Street Race Banner ──
    this.raceBannerBg = this.add.rectangle(W / 2, 56, 360, 26, 0x090a15, 0.92).setStrokeStyle(1.5, 0xFACC15, 0.9).setVisible(false)
    this.raceBannerText = this.add.text(W / 2, 56, '', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#FACC15',
    }).setOrigin(0.5).setVisible(false)

    // ── Interactive Fishing Minigame HUD (Bottom-Center) ──
    this.fishContainer = this.add.container(W / 2, H - 155).setVisible(false).setDepth(30)
    const fishPanel = this.add.rectangle(0, 0, 390, 128, 0x0b0e20, 0.95).setStrokeStyle(2, 0x22D3EE, 0.9)
    this.fishTitle = this.add.text(-180, -52, 'CYBER-ANGLER · CASTING', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#22D3EE',
    })
    this.fishHint = this.add.text(-180, -32, 'Hold SPACE / Click to match fish bar', {
      fontFamily: 'monospace', fontSize: '10px', color: '#CBD5E1',
    })
    this.fishTrackBg = this.add.rectangle(0, 2, 340, 22, 0x0f172a).setStrokeStyle(1, 0x334155)
    this.fishZoneBar = this.add.rectangle(0, 2, 92, 18, 0x10B981, 0.65).setStrokeStyle(1, 0x34D399)
    this.fishMarker = this.add.rectangle(0, 2, 12, 20, 0xFACC15).setStrokeStyle(1, 0xffffff)
    this.add.text(-170, 22, 'CATCH', { fontFamily: 'monospace', fontSize: '9px', color: '#94A3B8' })
    this.fishProgBg = this.add.rectangle(-124, 27, 294, 8, 0x1e293b).setOrigin(0, 0.5)
    this.fishProgFill = this.add.rectangle(-124, 27, 90, 8, 0x06B6D4).setOrigin(0, 0.5)
    const fishReelBtn = this.add.text(-60, 48, '[SPACE] HOOK / REEL', {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', backgroundColor: '#0284c7', color: '#ffffff', padding: { x: 8, y: 3 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    fishReelBtn.on('pointerdown', () => {
      if (this.worldScene.fishingSystem) {
        this.worldScene.fishingSystem.pressAction(true)
      }
    })
    const fishCancelBtn = this.add.text(98, 48, '[BACKSPACE] CANCEL', {
      fontFamily: 'monospace', fontSize: '10px', backgroundColor: '#1e293b', color: '#cbd5e1', padding: { x: 8, y: 3 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    fishCancelBtn.on('pointerdown', () => {
      this.worldScene.fishingSystem?.cancel()
      this._updateFishing(null)
    })
    this.fishContainer.add([
      fishPanel, this.fishTitle, this.fishHint,
      this.fishTrackBg, this.fishZoneBar, this.fishMarker,
      this.fishProgBg, this.fishProgFill, fishReelBtn, fishCancelBtn,
    ])

    // ── Kiroshi Cyber-Scanner Reticle Banner ──
    this.scanBg = this.add.rectangle(W / 2, 170, 440, 38, 0x0a0f24, 0.92).setStrokeStyle(1, 0xA78BFA, 0.9).setVisible(false)
    this.scanText = this.add.text(W / 2, 170, '', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#C4B5FD',
    }).setOrigin(0.5).setVisible(false)

    // ── Bottom-Left Compact 6-Slot Party Strip (leaves center clear for Diablo ARPG Bar) ──
    this.partySlots = []
    for (let i = 0; i < 6; i++) {
      const sx = 12 + i * 44
      const sy = H - 30
      const box = this.add.rectangle(sx + 20, sy, 40, 44, 0x060918, 0.88).setStrokeStyle(1, 0x2d3560)
      const icon = this.add.image(sx + 20, sy - 6, 'creature_1').setScale(0.38)
      const lv = this.add.text(sx + 3, sy + 6, '', { fontFamily: 'monospace', fontSize: '8.5px', color: '#E2E8F0' })
      const hpBg = this.add.rectangle(sx + 4, sy + 17, 32, 3, 0x1e293b).setOrigin(0, 0.5)
      const hpFill = this.add.rectangle(sx + 4, sy + 17, 32, 3, COLORS.hpGreen).setOrigin(0, 0.5)
      const badge = this.add.text(sx + 37, sy - 18, '', { fontFamily: 'monospace', fontSize: '8.5px', color: '#EC4899' }).setOrigin(1, 0)
      ;[box, icon, lv, hpBg, hpFill, badge].forEach(o => o.setVisible(false))
      this.partySlots.push({ box, icon, lv, hpBg, hpFill, badge })
    }

    // ── Top-Center Diablo Boss / Z-Target Health Plate (y = 54) ──
    this.targetContainer = this.add.container(W / 2, 54).setVisible(false)
    this.targetBg = this.add.rectangle(0, 0, 290, 22, 0x060918, 0.90).setStrokeStyle(1, 0xf43f5e, 0.8)
    this.targetHpBg = this.add.rectangle(-136, 5, 272, 5, 0x1e1b2e).setOrigin(0, 0.5)
    this.targetHpFill = this.add.rectangle(-136, 5, 272, 5, 0xef4444).setOrigin(0, 0.5)
    this.targetLabel = this.add.text(0, -4, 'TARGET', {
      fontFamily: MONO_FONT, fontSize: '10px', fontStyle: 'bold', color: '#fef08a',
    }).setOrigin(0.5)
    this.targetContainer.add([this.targetBg, this.targetHpBg, this.targetHpFill, this.targetLabel])

    // ── Bottom-Center Diablo × Zelda ARPG Globes & 4-Skill Action Bar ──
    this.arpgContainer = this.add.container(W / 2, H - 40)
    // Action Tray Backdrop
    this.arpgContainer.add(this.add.rectangle(0, 4, 240, 44, 0x060918, 0.88).setStrokeStyle(1, 0x3b4870, 0.85))
    // Ruby HP Globe (Left)
    this.hpGlobeBg = this.add.circle(-148, 0, 25, 0x260812, 0.95).setStrokeStyle(2, 0xf43f5e, 0.9)
    this.hpGlobeFill = this.add.circle(-148, 0, 22, 0xe11d48, 0.82)
    this.hpGlobeText = this.add.text(-148, -2, '180', { fontFamily: MONO_FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5)
    this.hpGlobeSub = this.add.text(-148, 10, 'HP', { fontFamily: MONO_FONT, fontSize: '8px', fontStyle: 'bold', color: '#fda4af' }).setOrigin(0.5)
    // Sapphire Energy Globe (Right)
    this.enGlobeBg = this.add.circle(148, 0, 25, 0x081a2c, 0.95).setStrokeStyle(2, 0x22d3ee, 0.9)
    this.enGlobeFill = this.add.circle(148, 0, 22, 0x0284c7, 0.85)
    this.enGlobeText = this.add.text(148, -2, '100', { fontFamily: MONO_FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5)
    this.enGlobeSub = this.add.text(148, 10, 'EN', { fontFamily: MONO_FONT, fontSize: '8px', fontStyle: 'bold', color: '#7dd3fc' }).setOrigin(0.5)
    this.arpgContainer.add([
      this.hpGlobeBg, this.hpGlobeFill, this.hpGlobeText, this.hpGlobeSub,
      this.enGlobeBg, this.enGlobeFill, this.enGlobeText, this.enGlobeSub,
    ])

    const skillDefs = [
      { key: '1', label: 'ARC',   col: 0x22d3ee, hex: '#22d3ee', x: -92 },
      { key: '2', label: 'NOVA',  col: 0xf472b6, hex: '#f472b6', x: -46 },
      { key: '3', label: 'SPIN',  col: 0xfacc15, hex: '#facc15', x: 0 },
      { key: '4', label: 'CATCH', col: 0x34d399, hex: '#34d399', x: 46 },
    ]
    this.skillSlots = skillDefs.map((s, idx) => {
      const box = this.add.rectangle(s.x, 4, 40, 34, 0x0b1126, 0.95).setStrokeStyle(1.5, s.col, 0.8).setInteractive({ useHandCursor: true })
      const kTxt = this.add.text(s.x, -6, `[${s.key}]`, { fontFamily: MONO_FONT, fontSize: '9px', fontStyle: 'bold', color: s.hex }).setOrigin(0.5)
      const nTxt = this.add.text(s.x, 7, s.label, { fontFamily: MONO_FONT, fontSize: '8.5px', fontStyle: 'bold', color: '#f1f5f9' }).setOrigin(0.5)
      const cdTxt = this.add.text(s.x, 4, '', { fontFamily: MONO_FONT, fontSize: '11px', fontStyle: 'bold', color: '#fef08a', backgroundColor: '#04060ed0', padding: { x: 4, y: 2 } }).setOrigin(0.5).setVisible(false)
      box.on('pointerdown', () => this.worldScene.castArpgSkill?.(idx))
      this.arpgContainer.add([box, kTxt, nTxt, cdTxt])
      return { box, cdTxt, col: s.col }
    })
    // Potion [H] slot
    const potBox = this.add.rectangle(92, 4, 40, 34, 0x1a0d18, 0.95).setStrokeStyle(1.5, 0xfb7185, 0.8).setInteractive({ useHandCursor: true })
    const potKey = this.add.text(92, -6, '[H]', { fontFamily: MONO_FONT, fontSize: '9px', fontStyle: 'bold', color: '#fda4af' }).setOrigin(0.5)
    const potLbl = this.add.text(92, 7, 'HEAL', { fontFamily: MONO_FONT, fontSize: '8.5px', fontStyle: 'bold', color: '#f1f5f9' }).setOrigin(0.5)
    this.potCdTxt = this.add.text(92, 4, '', { fontFamily: MONO_FONT, fontSize: '11px', fontStyle: 'bold', color: '#fef08a', backgroundColor: '#04060ed0', padding: { x: 4, y: 2 } }).setOrigin(0.5).setVisible(false)
    potBox.on('pointerdown', () => this.worldScene.useArpgPotion?.())
    this.arpgContainer.add([potBox, potKey, potLbl, this.potCdTxt])

    // Pooled 3D Enemy HP Bars & Floating Damage Numbers Overlay
    this.combatGfx = this.add.graphics().setDepth(18)
    this.dmgPool = Array.from({ length: 16 }, () => this.add.text(0, 0, '', {
      fontFamily: MONO_FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#020617', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(22).setVisible(false))

    // ── Bottom-Right Digital Speedometer & Drift Boost Cluster (Driving) ──
    this.speedContainer = this.add.container(W - 102, H - 114).setVisible(false)
    this.speedContainer.add(this.add.rectangle(0, 0, 168, 48, 0x070b16, 0.84).setStrokeStyle(1, 0x22d3ee, 0.55))
    this.speedValText = this.add.text(-72, -16, '000', {
      fontFamily: 'ui-monospace, monospace', fontSize: '20px', fontStyle: 'bold', color: '#f8fafc',
    })
    this.speedContainer.add(this.speedValText)
    this.speedContainer.add(this.add.text(-20, -10, 'KM/H', {
      fontFamily: 'ui-monospace, monospace', fontSize: '10px', color: '#38bdf8',
    }))
    this.driftBadge = this.add.text(72, -14, '', {
      fontFamily: 'ui-monospace, monospace', fontSize: '10px', fontStyle: 'bold', color: '#fbbf24',
    }).setOrigin(1, 0)
    this.speedContainer.add(this.driftBadge)
    this.speedContainer.add(this.add.rectangle(-72, 14, 144, 5, 0x0f172a, 0.95).setOrigin(0, 0.5))
    this.driftBarFill = this.add.rectangle(-72, 14, 0, 4, 0x38bdf8).setOrigin(0, 0.5)
    this.speedContainer.add(this.driftBarFill)

    // ── Bottom-Right Context & Toast ──
    this.toastText = this.add.text(W / 2, 104, '', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#06B6D4', backgroundColor: '#060918e8', padding: { x: 12, y: 6 },
    }).setOrigin(0.5).setVisible(false)

    this.contextBg = this.add.rectangle(W - 18, H - 56, 360, 28, 0x0e1026, 0.92).setOrigin(1, 1).setStrokeStyle(1, COLORS.neonGold, 0.7).setVisible(false)
    this.contextText = this.add.text(W - 28, H - 62, '', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#FACC15',
    }).setOrigin(1, 1).setVisible(false)

    this.controlsHintText = this.add.text(W - 16, H - 12, 'LMB/SPACE Slash · SHIFT Dodge · TAB Lock · 1-4 Skills · H Heal · E Car/Use · T/B Sky', {
      fontFamily: 'monospace', fontSize: '9.5px', color: '#94A3B8', backgroundColor: '#060918c4', padding: { x: 7, y: 3 },
    }).setOrigin(1, 1)

    // ── Starting guide bar (new game only, driven by 'guide-update') ──
    // One objective and the controls for it, on screen where the player's
    // eyes already are. Hidden whenever the guide is not running.
    this.guideBg = this.add.rectangle(W / 2, H - 100, 560, 46, 0x0e1026, 0.94).setStrokeStyle(1, COLORS.neonGold, 0.85).setVisible(false)
    this.guideObjectiveText = this.add.text(W / 2, H - 114, '', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#FFFFFF',
    }).setOrigin(0.5, 0).setVisible(false)
    this.guideHintText = this.add.text(W / 2, H - 95, '', {
      fontFamily: 'monospace', fontSize: '11.5px', fontStyle: 'bold', color: '#FACC15',
    }).setOrigin(0.5, 0).setVisible(false)

    // Register listeners cleanly
    const ev = this.worldScene.events
    this._handlers = {
      zone: (z) => this.zoneText.setText(z.toUpperCase()),
      party: (p) => this._updateParty(p),
      state: (s) => this._updateState(s),
      prompt: (msg) => this._updatePrompt(msg),
      toast: (t) => this._showToast(t),
      vis: (v) => this.cameras.main.setVisible(Boolean(v)),
      shop: () => this._openShop(),
      dex: () => this._openCyberDex(),
      journal: () => this._openJournal(),
      fishing: (snap) => this._updateFishing(snap),
      telemetry: (t) => this._updateTelemetry(t),
      scanner: (res) => this._showScannerPulse(res),
      cam: (mode) => this.camPill?.setText(`[V] ${mode}`),
      combat: (snap) => this._updateCombatHud(snap),
      guide: (payload) => this._updateGuide(payload),
    }

    ev.on('zone-change', this._handlers.zone)
    ev.on('party-update', this._handlers.party)
    ev.on('state-update', this._handlers.state)
    ev.on('context-prompt', this._handlers.prompt)
    ev.on('toast', this._handlers.toast)
    ev.on('hud-visible', this._handlers.vis)
    ev.on('open-shop', this._handlers.shop)
    ev.on('open-dex', this._handlers.dex)
    ev.on('open-journal', this._handlers.journal)
    ev.on('fishing-update', this._handlers.fishing)
    ev.on('telemetry-update', this._handlers.telemetry)
    ev.on('scanner-pulse', this._handlers.scanner)
    ev.on('cam-change', this._handlers.cam)
    ev.on('combat-update', this._handlers.combat)
    ev.on('guide-update', this._handlers.guide)

    this.events.once('shutdown', () => {
      ev.off('zone-change', this._handlers.zone)
      ev.off('party-update', this._handlers.party)
      ev.off('state-update', this._handlers.state)
      ev.off('context-prompt', this._handlers.prompt)
      ev.off('toast', this._handlers.toast)
      ev.off('hud-visible', this._handlers.vis)
      ev.off('open-shop', this._handlers.shop)
      ev.off('open-dex', this._handlers.dex)
      ev.off('open-journal', this._handlers.journal)
      ev.off('fishing-update', this._handlers.fishing)
      ev.off('telemetry-update', this._handlers.telemetry)
      ev.off('scanner-pulse', this._handlers.scanner)
      ev.off('cam-change', this._handlers.cam)
      ev.off('combat-update', this._handlers.combat)
      ev.off('guide-update', this._handlers.guide)
    })

    if (this.worldScene.player?.party?.length) {
      this._updateParty(this.worldScene.player.party)
    }
    if (this.worldScene.startGuide?.active) {
      this._updateGuide(this.worldScene.guideSnapshot())
    }
  }

  _updateGuide(payload) {
    const show = Boolean(payload)
    this.guideBg.setVisible(show)
    this.guideObjectiveText.setVisible(show)
    this.guideHintText.setVisible(show)
    if (!payload) return
    this.guideObjectiveText.setText(`▶ ${payload.objective}`)
    this.guideHintText.setText(`${payload.hint}   ·   Esc: skip guide`)
  }

  _bakeMinimapTexture() {
    if (this.textures.exists('minimap_bg')) this.textures.remove('minimap_bg')
    const w = 168
    const h = 126
    const tex = this.textures.createCanvas('minimap_bg', w, h)
    const ctx = tex.getContext()
    const map = this.worldScene.mapData
    const sx = w / MAP_WIDTH
    const sy = h / MAP_HEIGHT

    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const t = map[y][x]
        ctx.fillStyle = t === TILES.ROAD || t === TILES.CROSSWALK ? '#1e293b'
          : t === TILES.WALL ? '#475569'
          : t === TILES.GRASS ? '#065f46'
          : t === TILES.WATER ? '#1d4ed8'
          : t === TILES.SAND ? '#d9b36a'
          : t === TILES.JUNGLE ? '#14532d'
          : t === TILES.BOSS_PAD ? '#ec4899'
          : '#0f172a'
        ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy))
      }
    }
    tex.refresh()
  }

  update() {
    if (!this.cameras.main.visible || !this.worldScene?.player) return
    const g = this.minimapDots
    g.clear()
    const mmX = GAME_WIDTH - 184
    const mmY = 14
    const sx = 168 / (MAP_WIDTH * TILE_SIZE)
    const sy = 126 / (MAP_HEIGHT * TILE_SIZE)

    // Flora nodes (emerald)
    for (const fn of this.worldScene.activitySystem?.getAvailableFlora() || []) {
      if (!fn.ready) continue
      g.fillStyle(0x34D399, 1)
      g.fillCircle(mmX + fn.x * sx, mmY + fn.y * sy, 1.8)
    }
    // Active Side Mission / Dynamic Event (cyan/magenta) or Race Checkpoint (orange)
    const obj = this.worldScene.sideMissionSystem?.getActiveObjective()
    const cp = this.worldScene.activitySystem?.getActiveCheckpointWorld()
    if (obj) {
      g.fillStyle(obj.isDynamic ? 0xfacc15 : 0xec4899, 1)
      g.fillCircle(mmX + obj.x * sx, mmY + obj.y * sy, 3.6)
    } else if (cp) {
      g.fillStyle(0xFB923C, 1)
      g.fillCircle(mmX + cp.x * sx, mmY + cp.y * sy, 3.2)
    }
    // Starting guide target (gold)
    const gt = this.worldScene.guideTargetPos?.()
    if (gt) {
      g.fillStyle(0xfacc15, 1)
      g.fillCircle(mmX + gt.x * sx, mmY + gt.y * sy, 3.2)
    }
    // Roaming wild creatures (teal dots)
    for (const wc of this.worldScene.wildCreatures || []) {
      g.fillStyle(wc.isAlpha ? 0xfacc15 : 0x2dd4bf, 0.9)
      g.fillCircle(mmX + wc.x * sx, mmY + wc.y * sy, wc.isAlpha ? 2.6 : 1.5)
    }
    // Bosses (gold dots)
    for (const b of this.worldScene.bossEntities || []) {
      const done = this.worldScene.defeatedBosses.includes(b.id)
      g.fillStyle(done ? 0x10B981 : 0xFACC15, 1)
      g.fillCircle(mmX + b.x * sx, mmY + b.y * sy, 2.8)
    }
    // Enforcers (red)
    for (const e of this.worldScene.enforcers || []) {
      g.fillStyle(0xEF4444, 1)
      g.fillCircle(mmX + e.x * sx, mmY + e.y * sy, 2.5)
    }
    // Player (bright cyan)
    const px = this.worldScene.activeVehicle ? this.worldScene.activeVehicle.x : this.worldScene.player.x
    const py = this.worldScene.activeVehicle ? this.worldScene.activeVehicle.y : this.worldScene.player.y
    g.fillStyle(0x06B6D4, 1)
    g.fillCircle(mmX + px * sx, mmY + py * sy, 3.5)

    // Live Gamepad Status Badge & Controls Hint + Modal Navigation
    if (this.padBadge) {
      const gpOn = GamepadManager.connected
      this.padBadge
        .setText(gpOn ? '🎮 PAD ON' : '🎮 PAD')
        .setColor(gpOn ? '#34d399' : '#475569')
        .setBackgroundColor(gpOn ? '#064e3b' : '#0f172a')
      if (this.controlsHintText && gpOn !== this._lastGpUi) {
        this._lastGpUi = gpOn
        this.controlsHintText.setText(
          gpOn
            ? 'L-Stick Move · R-Stick Cam · X Slash · B Dodge · LT Lock · LB/RT/D→/Y Skills · A Use/Car · START Quests'
            : 'LMB/SPACE Slash · SHIFT Dodge · TAB Lock · 1-4 Skills · H Heal · E Car/Use · T/B Sky',
        )
      }
      if (gpOn && this.modalNodes.length > 0) {
        if (GamepadManager.justButtons[GP.B] || GamepadManager.justButtons[GP.START]) {
          this._closeModal()
        } else if (this._activeModal === 'journal' && (GamepadManager.justButtons[GP.LB] || GamepadManager.justButtons[GP.RB])) {
          const order = ['missions', 'contracts', 'fish', 'race']
          const cur = Math.max(0, order.indexOf(this.journalTab))
          const dir = GamepadManager.justButtons[GP.RB] ? 1 : -1
          this._openJournal(order[(cur + dir + order.length) % order.length])
        }
      }
    }

    // Live Top-Center Compass Bar rotation + active Mission / Race waypoint pip
    if (this.compassTicks) {
      const yaw = CyberRenderer3D.isReady() ? CyberRenderer3D.getCameraYaw() : 0
      const deg = ((yaw * 180) / Math.PI % 360 + 360) % 360
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
      const cIdx = Math.round(deg / 45) % 8
      const windowStr = [-2, -1, 0, 1, 2].map((o) => dirs[(cIdx + o + 8) % 8]).join('   ·   ')
      this.compassTicks.setText(windowStr)
      const trackPt = obj || cp
      if (trackPt && this.compassRacePip) {
        this.compassRacePip.setFillStyle(obj ? (obj.isDynamic ? 0xfacc15 : 0x22d3ee) : 0xfb923c, 1)
        const angToGate = Math.atan2(trackPt.x - px, -(trackPt.y - py))
        const diff = Math.atan2(Math.sin(angToGate - yaw), Math.cos(angToGate - yaw))
        const pipX = GAME_WIDTH / 2 + Math.max(-108, Math.min(108, (diff / Math.PI) * 120))
        this.compassRacePip.setPosition(pipX, 34).setVisible(true)
      }
    }
  }

  _updateTelemetry(t) {
    if (!t) return
    const pct = Math.max(0, Math.min(1, (t.stamina || 0) / (t.maxStamina || 100)))
    this.staminaFill.width = 102 * pct
    this.staminaFill.fillColor = pct > 0.35 ? 0x10B981 : 0xF59E0B
    this.staminaLabel.setText(t.isDriving ? 'BST' : 'STA')

    if (this.speedContainer) {
      this.speedContainer.setVisible(Boolean(t.isDriving))
      if (t.isDriving) {
        this.speedValText.setText(String(t.speedKmh || 0).padStart(3, '0'))
        const chargeNorm = Math.min(1, (t.driftCharge || 0) / 2.2)
        this.driftBarFill.width = t.boostTimer > 0 ? 144 : 144 * chargeNorm
        this.driftBarFill.fillColor = t.driftTier >= 3 || t.boostTimer > 0 ? 0xfbbf24 : t.driftTier >= 1 ? 0xf472b6 : 0x38bdf8
        if (t.driftTier > 0) this.driftBadge.setText(`DRIFT T${t.driftTier}`)
        else if (t.boostTimer > 0) this.driftBadge.setText('TURBO!')
        else if (t.nitro) this.driftBadge.setText('NITRO')
        else this.driftBadge.setText('')
      }
    }

    if (t.raceActive) {
      this.raceBannerBg.setVisible(true)
      this.raceBannerText
        .setText(`NEON APEX · GATE ${t.raceCheckpointIdx}/${t.raceTotal} · ${t.raceElapsed.toFixed(2)}s`)
        .setVisible(true)
    } else {
      this.raceBannerBg.setVisible(false)
      this.raceBannerText.setVisible(false)
    }

    if (t.activeObjective) {
      const obj = t.activeObjective
      const timeStr = obj.timer > 0 ? ` · ${Math.ceil(obj.timer)}s` : ''
      this.contractTitle.setText(`${obj.isDynamic ? 'EVENT' : 'MISSION'}: ${obj.title}`).setColor(obj.isDynamic ? '#facc15' : '#22d3ee')
      this.contractProgressText.setText(`${t.objectiveDistM ?? 0}m${timeStr} · [J] Quests`)
    } else if (t.activeContract) {
      const c = t.activeContract
      this.contractTitle.setText(`CONTRACT: ${c.title}`).setColor('#f472b6')
      this.contractProgressText.setText(
        c.completed ? `COMPLETE! · [J] Missions` : `${c.progress}/${c.target} · [J] Side Missions`,
      )
    }
  }

  _updateFishing(snap) {
    if (!snap || !snap.isActive) {
      this.fishContainer.setVisible(false)
      this.arpgContainer?.setVisible(true)
      return
    }
    this.arpgContainer?.setVisible(false)
    this.fishContainer.setVisible(true)
    const trackW = 340
    const leftEdge = -trackW * 0.5
    this.fishTitle.setText(`CYBER-ANGLER · ${snap.state.toUpperCase()} (${snap.zone.replace('_', ' ').toUpperCase()})`)
    this.fishHint.setText(snap.message || 'Hold SPACE / Click to keep sweet spot aligned')

    this.fishZoneBar.width = trackW * snap.hookZoneWidth
    this.fishZoneBar.x = leftEdge + snap.hookZonePos * trackW
    this.fishMarker.x = leftEdge + snap.fishPos * trackW
    this.fishMarker.fillColor = snap.state === 'bite' ? 0xFF3366 : 0xFACC15
    this.fishProgFill.width = Math.max(0, 294 * Math.min(1, snap.progress))
  }

  _showScannerPulse(res) {
    this.scanText.setText(`KIROSHI SCAN [${res.scanTotal}]: ${res.label}`)
    this.scanBg.setVisible(true)
    this.scanText.setVisible(true)
    if (this._scanTimer) this._scanTimer.remove()
    this._scanTimer = this.time.delayedCall(2800, () => {
      this.scanBg.setVisible(false)
      this.scanText.setVisible(false)
    })
  }

  _updateState(s) {
    this.lastState = s
    this.zoneText.setText((s.zone || 'Downtown Core').toUpperCase())
    this.statsText.setText(`${s.credits}¢  ·  ${s.badges?.length || 0}/5 Badges  ·  ${s.weather}`)
    const stars = s.wantedStars || 0
    this.heatText.setText(`HEAT: ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`)
    this.heatText.setColor(stars > 0 ? '#EF4444' : '#64748B')
    this.mutePill.setText(s.muted ? '[M] Off' : '[M] Sfx')
    if (s.activeContract) {
      const c = s.activeContract
      this.contractTitle.setText(`CONTRACT: ${c.title}`)
      this.contractProgressText.setText(c.completed ? `COMPLETE! · [J] Switch` : `${c.progress}/${c.target} · [J] Journal`)
    }
    if (s.party) this._updateParty(s.party)
  }

  _updateCombatHud(snap) {
    if (!snap) return
    const hpPct = Math.max(0, Math.min(1, snap.hp / Math.max(1, snap.maxHp)))
    const enPct = Math.max(0, Math.min(1, snap.energy / Math.max(1, snap.maxEnergy)))
    if (this.hpGlobeFill) {
      this.hpGlobeFill.setScale(0.35 + 0.65 * hpPct).setAlpha(0.55 + 0.40 * hpPct)
      this.hpGlobeText.setText(`${snap.hp}`)
    }
    if (this.enGlobeFill) {
      this.enGlobeFill.setScale(0.35 + 0.65 * enPct).setAlpha(0.55 + 0.40 * enPct)
      this.enGlobeText.setText(`${snap.energy}`)
    }
    if (this.skillSlots) {
      for (let i = 0; i < this.skillSlots.length; i++) {
        const cd = snap.skillCooldowns?.[i] || 0
        const s = this.skillSlots[i]
        if (cd > 0.05) {
          s.cdTxt.setText(cd.toFixed(1)).setVisible(true)
          s.box.setAlpha(0.55)
        } else {
          s.cdTxt.setVisible(false)
          s.box.setAlpha(1.0)
        }
      }
    }
    if (this.potCdTxt) {
      const pcd = snap.potionCooldown || 0
      if (pcd > 0.05) this.potCdTxt.setText(pcd.toFixed(1)).setVisible(true)
      else this.potCdTxt.setVisible(false)
    }
    if (this.targetContainer) {
      const lt = snap.lockedTarget
      if (lt && !this.raceBannerBg?.visible) {
        const tPct = Math.max(0, Math.min(1, lt.hp / Math.max(1, lt.maxHp)))
        const prefix = lt.isBoss ? '★ BOSS: ' : lt.affix ? `[${lt.affix}] ` : ''
        this.targetLabel.setText(`${prefix}${lt.name} Lv.${lt.level} (${lt.hp}/${lt.maxHp})`)
        this.targetHpFill.width = Math.max(2, 272 * tPct)
        this.targetContainer.setVisible(true)
      } else {
        this.targetContainer.setVisible(false)
      }
    }

    // Draw Projected 3D Enemy HP Bars & Floating Damage Numbers
    if (this.combatGfx) {
      this.combatGfx.clear()
      if (CyberRenderer3D.isReady() && !this.worldScene.dialogueActive && !this.worldScene.modalOpen) {
        const enemies = [...(this.worldScene.wildCreatures || []), ...(this.worldScene.bossCombatEntities || [])]
        for (const e of enemies) {
          if (!e || e.alive === false || !e.maxHp) continue
          if (e.hp >= e.maxHp && !e.isBoss && !e.isAlpha && e.id !== snap.lockedTarget?.id) continue
          const p = CyberRenderer3D.projectToScreen(e.x / TILE_SIZE, e.isBoss ? 0.92 : 0.62, e.y / TILE_SIZE)
          if (!p.visible || p.y < 102 || p.y > GAME_HEIGHT - 84 || p.depth > 22) continue
          const w = e.isBoss ? 56 : 38
          const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp))
          this.combatGfx.fillStyle(0x060918, 0.85)
          this.combatGfx.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6)
          this.combatGfx.fillStyle(e.isBoss || e.isAlpha ? 0xfacc15 : 0xef4444, 1)
          this.combatGfx.fillRect(p.x - w / 2, p.y, Math.max(1, w * ratio), 4)
        }
      }
    }
    if (this.dmgPool) {
      const nums = snap.damageNumbers || []
      for (let i = 0; i < this.dmgPool.length; i++) {
        const txt = this.dmgPool[i]
        const dn = nums[i]
        if (!dn || !CyberRenderer3D.isReady()) {
          txt.setVisible(false)
          continue
        }
        const p = CyberRenderer3D.projectToScreen(dn.x / TILE_SIZE, 0.72 + dn.age * 0.65, dn.y / TILE_SIZE)
        if (!p.visible || p.y < 88 || p.y > GAME_HEIGHT - 78) {
          txt.setVisible(false)
          continue
        }
        txt
          .setPosition(p.x, p.y)
          .setText(dn.text)
          .setColor(dn.color || '#ffffff')
          .setFontSize(dn.isCrit ? '15px' : '12px')
          .setAlpha(Math.max(0, 1 - dn.age / Math.max(0.01, dn.maxAge)))
          .setVisible(true)
      }
    }
  }

  _updateParty(party) {
    for (let i = 0; i < 6; i++) {
      const slot = this.partySlots[i]
      if (i < party.length) {
        const c = party[i]
        const key = SpriteForge.ensureCreatureTexture(this, c)
        slot.icon.setTexture(key)
        slot.lv.setText(`Lv${c.level}`)
        const pct = c.hpPercent()
        slot.hpFill.width = Math.max(0, 32 * pct)
        slot.hpFill.fillColor = pct > 0.5 ? COLORS.hpGreen : pct > 0.2 ? COLORS.hpYellow : COLORS.hpRed
        slot.badge.setText(c.isFusion ? '★' : '')
        slot.box.setStrokeStyle(1, i === 0 ? COLORS.neonCyan : 0x3b3f66)
        ;[slot.box, slot.icon, slot.lv, slot.hpBg, slot.hpFill, slot.badge].forEach(o => o.setVisible(true))
      } else {
        ;[slot.box, slot.icon, slot.lv, slot.hpBg, slot.hpFill, slot.badge].forEach(o => o.setVisible(false))
      }
    }
  }

  _updatePrompt(msg) {
    if (!msg) {
      this.contextBg.setVisible(false)
      this.contextText.setVisible(false)
      return
    }
    this.contextText.setText(msg).setVisible(true)
    this.contextBg.setSize(Math.max(180, this.contextText.width + 26), 28).setOrigin(1, 1).setVisible(true)
  }

  _showToast({ text, color }) {
    this.toastText.setText(text).setColor(color || '#06B6D4').setVisible(true).setAlpha(1)
    if (this._toastTimer) this._toastTimer.remove()
    this._toastTimer = this.time.delayedCall(2600, () => {
      this.tweens.add({ targets: this.toastText, alpha: 0, duration: 350, onComplete: () => this.toastText.setVisible(false) })
    })
  }

  _destroyModalNodes() {
    if (this._howtoWheelHandler) {
      this.input.off('wheel', this._howtoWheelHandler)
      this._howtoWheelHandler = null
    }
    if (this._howtoContent) {
      this._howtoContent.clearMask(true)
      if (this._howtoMaskFilter && this._howtoContent.filters) {
        this._howtoContent.filters.external.remove(this._howtoMaskFilter, true)
      }
      this._howtoMaskFilter = null
      this._howtoContent = null
    }
    if (this._howtoMaskGfx) {
      this._howtoMaskGfx.destroy()
      this._howtoMaskGfx = null
    }
    this.modalNodes.forEach(n => n.destroy())
    this.modalNodes = []
    this._activeModal = null
    if (this._modalEscHandler) {
      this.input.keyboard.off('keydown-ESC', this._modalEscHandler)
      this._modalEscHandler = null
    }
  }

  _closeModal() {
    this._destroyModalNodes()
    this.time.delayedCall(60, () => {
      this.worldScene.events.emit('modal-closed')
    })
  }

  _openShop() {
    this._destroyModalNodes()
    const W = GAME_WIDTH
    const H = GAME_HEIGHT
    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x05060c, 0.78).setInteractive()
    const card = this.add.rectangle(W / 2, H / 2, 680, 470, 0x101226, 0.98).setStrokeStyle(2, COLORS.neonCyan, 0.8)
    const title = this.add.text(W / 2 - 310, H / 2 - 210, 'CYBERMART SUPPLY TERMINAL', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#06B6D4',
    })
    const credTxt = this.add.text(W / 2 + 310, H / 2 - 208, `CREDITS: ${this.worldScene.player.credits}¢`, {
      fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: '#FACC15',
    }).setOrigin(1, 0)
    const closeBtn = this.add.text(W / 2, H / 2 + 206, '[ESC] CLOSE TERMINAL', {
      fontFamily: 'monospace', fontSize: '13px', backgroundColor: '#1e293b', color: '#ffffff', padding: { x: 14, y: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    closeBtn.on('pointerdown', () => this._closeModal())
    this._modalEscHandler = () => this._closeModal()
    this.input.keyboard.on('keydown-ESC', this._modalEscHandler)
    this.modalNodes.push(bg, card, title, credTxt, closeBtn)

    itemsData.forEach((item, idx) => {
      const y = H / 2 - 150 + idx * 42
      const row = this.add.rectangle(W / 2, y, 620, 34, 0x171a36).setStrokeStyle(1, 0x3b3f66)
      const owned = this.worldScene.player.inventory[item.id] || 0
      const info = this.add.text(W / 2 - 294, y, `${item.name} (Owned: ${owned}) — ${item.description}`, {
        fontFamily: 'monospace', fontSize: '11px', color: '#E2E8F0',
      }).setOrigin(0, 0.5)
      const buyBtn = this.add.text(W / 2 + 294, y, `BUY ${item.price}¢`, {
        fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', backgroundColor: '#047857', color: '#ffffff', padding: { x: 10, y: 5 },
      }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })

      buyBtn.on('pointerdown', () => {
        if (this.worldScene.player.credits < item.price) {
          SoundFX.playSfx('ui_back')
          this._showToast({ text: 'Insufficient Credits!', color: '#EF4444' })
          return
        }
        this.worldScene.player.credits -= item.price
        this.worldScene.player.addItem(item.id, 1)
        SoundFX.playSfx('cash')
        this.worldScene._emitState()
        this.worldScene.saveProgress()
        this._openShop()
      })
      this.modalNodes.push(row, info, buyBtn)
    })
  }

  _openCyberDex() {
    this._destroyModalNodes()
    const W = GAME_WIDTH
    const H = GAME_HEIGHT
    const dex = this.worldScene.cyberdex || { seen: [], caught: [], fusionsCreated: 0 }

    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x05060c, 0.82).setInteractive()
    const card = this.add.rectangle(W / 2, H / 2, 780, 500, 0x101226, 0.98).setStrokeStyle(2, COLORS.neonPurple, 0.8)
    const title = this.add.text(W / 2 - 360, H / 2 - 224, `CYBERDEX  —  Caught: ${dex.caught.length}/16  ·  Fusions: ${dex.fusionsCreated}`, {
      fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#c4b5fd',
    })
    const closeBtn = this.add.text(W / 2, H / 2 + 220, '[ESC] CLOSE CYBERDEX', {
      fontFamily: 'monospace', fontSize: '13px', backgroundColor: '#1e293b', color: '#ffffff', padding: { x: 14, y: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    closeBtn.on('pointerdown', () => this._closeModal())
    this._modalEscHandler = () => this._closeModal()
    this.input.keyboard.on('keydown-ESC', this._modalEscHandler)
    this.modalNodes.push(bg, card, title, closeBtn)

    creaturesData.forEach((sp, i) => {
      const col = i % 4
      const row = Math.floor(i / 4)
      const cx = W / 2 - 270 + col * 180
      const cy = H / 2 - 140 + row * 94
      const caught = dex.caught.includes(sp.id)
      const seen = caught || dex.seen.includes(sp.id)

      const cell = this.add.rectangle(cx, cy, 168, 82, 0x171a36).setStrokeStyle(1, caught ? COLORS.neonGreen : seen ? COLORS.neonCyan : 0x2d2d4e)
      const spr = this.add.image(cx - 48, cy, `creature_${sp.id}`).setScale(0.75)
      if (!seen) spr.setTint(0x000000)
      const nameT = this.add.text(cx - 14, cy - 16, seen ? `#${sp.id} ${sp.name}` : `#${sp.id} ???`, {
        fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: caught ? '#10B981' : '#cbd5e1',
      })
      const subT = this.add.text(cx - 14, cy + 4, seen ? `${sp.type.toUpperCase()}\n${caught ? 'CAUGHT' : 'SEEN'}` : 'UNDISCOVERED', {
        fontFamily: 'monospace', fontSize: '10px', color: '#94A3B8',
      })
      this.modalNodes.push(cell, spr, nameT, subT)
    })
  }

  _openHowTo() {
    this._destroyModalNodes()
    this._activeModal = 'howto'
    const W = GAME_WIDTH
    const H = GAME_HEIGHT

    // Left drop-down panel (crystalwizard's layout): the manual drops
    // down the left side in ONE scrollable column — mission first, then
    // the controls, then the deeper sections. The rest of the city only
    // dims a little; the panel itself is solid so it stays readable.
    const PANEL_W = 348
    const TOP = 108 // below the status card and the dock row
    const BOTTOM = H - 14
    const PAD = 16
    const VIEW_TOP = TOP + 66 // below the panel header
    const FOOTER_H = 36 // reserved footer strip: body text never enters it
    const VIEW_BOT = BOTTOM - FOOTER_H // the scroll viewport ends where the strip begins
    const viewH = VIEW_BOT - VIEW_TOP

    const bg = this.add.rectangle(PANEL_W + (W - PANEL_W) / 2, H / 2, W - PANEL_W, H, 0x05060c, 0.45).setInteractive()
    bg.on('pointerdown', () => this._closeModal())
    const card = this.add.rectangle(PANEL_W / 2, (TOP + BOTTOM) / 2, PANEL_W, BOTTOM - TOP, 0x101226, 0.98).setStrokeStyle(2, 0xFACC15, 0.85)
    const title = this.add.text(PAD, TOP + 12, 'HOW TO DO THINGS IN NEO-VERIDIA', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#FACC15',
    })
    const sub = this.add.text(PAD, TOP + 34, 'No forced tour. Open this whenever you want, close it when you are done.', {
      fontFamily: 'monospace', fontSize: '10px', color: '#94A3B8', wordWrap: { width: PANEL_W - PAD * 2 },
    })
    const closeX = this.add.text(PANEL_W - PAD, TOP + 10, '✕', {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#FACC15',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true })
    closeX.on('pointerdown', () => this._closeModal())
    // The footer is created later, after the scroll content, so its
    // opaque plate renders over the body's bottom edge (see below).
    this._modalEscHandler = () => this._closeModal()
    this.input.keyboard.on('keydown-ESC', this._modalEscHandler)
    this.modalNodes.push(bg, card, title, sub, closeX)

    // The sections, stacked in one column inside a clipped container.
    // The clip MUST be a Mask filter: this game runs Phaser 4 in WebGL
    // (Phaser.AUTO), where GeometryMask is Canvas-only and silently
    // clips nothing — that is why scrolled text escaped above the panel
    // and ran under the footer. The filter renders the same white rect
    // through the scene camera in world space and clips the container
    // to the panel body in screen space. The geometry mask stays set
    // as the fallback for the Canvas renderer (AUTO can fall back).
    const content = this.add.container(0, 0)
    const maskGfx = this.make.graphics()
    maskGfx.fillStyle(0xffffff, 1)
    maskGfx.fillRect(2, VIEW_TOP, PANEL_W - 4, viewH)
    content.setMask(maskGfx.createGeometryMask())
    content.enableFilters()
    if (content.filters) {
      this._howtoMaskFilter = content.filters.external.addMask(maskGfx, false, this.cameras.main, 'world')
    }
    this._howtoMaskGfx = maskGfx
    this._howtoContent = content
    this.modalNodes.push(content)

    let y = 0
    HOWTO_SECTIONS.forEach((sec) => {
      const t = this.add.text(PAD, VIEW_TOP + y, sec.title.toUpperCase(), {
        fontFamily: 'monospace', fontSize: '11.5px', fontStyle: 'bold', color: '#FACC15',
      })
      const b = this.add.text(PAD, VIEW_TOP + y + 16, sec.lines.join('\n'), {
        fontFamily: 'monospace', fontSize: '10.5px', color: '#CBD5E1',
        wordWrap: { width: PANEL_W - PAD * 2 - 8 }, lineSpacing: 3,
      })
      content.add([t, b])
      y += 16 + b.height + 12
    })
    const contentH = y
    const maxScroll = Math.max(0, contentH - viewH)

    // Slim scrollbar on the panel's right edge.
    const track = this.add.rectangle(PANEL_W - 7, VIEW_TOP, 4, viewH, 0x1e293b, 0.9).setOrigin(0.5, 0)
    const thumbH = maxScroll > 0 ? Math.max(26, (viewH / contentH) * viewH) : viewH
    const thumb = this.add.rectangle(PANEL_W - 7, VIEW_TOP, 4, thumbH, 0xFACC15, 0.75).setOrigin(0.5, 0)
    this.modalNodes.push(track, thumb)

    // The reserved footer strip, created AFTER the scroll content so
    // its opaque plate renders over the body's bottom edge: body text
    // can neither show through the strip nor slide under the footer.
    const footPlate = this.add.rectangle(PANEL_W / 2, BOTTOM - FOOTER_H / 2, PANEL_W - 4, FOOTER_H, 0x101226, 1)
    const footRule = this.add.rectangle(PANEL_W / 2, VIEW_BOT, PANEL_W - 4, 1, 0x3b3f66, 0.9)
    const foot = this.add.text(PAD, BOTTOM - FOOTER_H / 2, '[ESC] CLOSE · SCROLL: MOUSE WHEEL', {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#94A3B8',
    }).setOrigin(0, 0.5)
    this.modalNodes.push(footPlate, footRule, foot)

    this._howtoScroll = 0
    const applyScroll = () => {
      content.y = -this._howtoScroll
      if (maxScroll > 0) thumb.y = VIEW_TOP + (viewH - thumbH) * (this._howtoScroll / maxScroll)
    }
    this._howtoWheelHandler = (_ptr, _go, _dx, dy) => {
      this._howtoScroll = Phaser.Math.Clamp(this._howtoScroll + (dy > 0 ? 52 : -52), 0, maxScroll)
      applyScroll()
    }
    this.input.on('wheel', this._howtoWheelHandler)
  }

  _openJournal(tab = this.journalTab) {
    this.journalTab = tab || 'missions'
    this._activeModal = 'journal'
    this._destroyModalNodes()
    const W = GAME_WIDTH
    const H = GAME_HEIGHT
    const act = this.worldScene.activitySystem
    const fishSys = this.worldScene.fishingSystem
    const smSys = this.worldScene.sideMissionSystem

    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x05060c, 0.84).setInteractive()
    const card = this.add.rectangle(W / 2, H / 2, 840, 530, 0x101226, 0.98).setStrokeStyle(2, COLORS.neonPink, 0.85)
    const title = this.add.text(W / 2 - 390, H / 2 - 240, 'NEO-VERIDIA SIDE MISSIONS, ACTIVITIES & JOURNAL', {
      fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#F472B6',
    })
    const closeBtn = this.add.text(W / 2, H / 2 + 236, '[ESC] CLOSE JOURNAL', {
      fontFamily: 'monospace', fontSize: '13px', backgroundColor: '#1e293b', color: '#ffffff', padding: { x: 14, y: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    closeBtn.on('pointerdown', () => this._closeModal())
    this._modalEscHandler = () => this._closeModal()
    this.input.keyboard.on('keydown-ESC', this._modalEscHandler)
    this.modalNodes.push(bg, card, title, closeBtn)

    const tabs = [
      { id: 'missions', label: 'SIDE MISSIONS (5)', x: W / 2 - 295 },
      { id: 'contracts', label: 'CONTRACTS (4)', x: W / 2 - 98 },
      { id: 'fish', label: 'FISH LOG (12)', x: W / 2 + 95 },
      { id: 'race', label: 'RACE BOARD', x: W / 2 + 292 },
    ]
    tabs.forEach((t) => {
      const active = this.journalTab === t.id
      const btn = this.add.text(t.x, H / 2 - 202, t.label, {
        fontFamily: 'monospace',
        fontSize: '11.5px',
        fontStyle: 'bold',
        backgroundColor: active ? '#EC4899' : '#1e293b',
        color: '#ffffff',
        padding: { x: 10, y: 6 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true })
      btn.on('pointerdown', () => this._openJournal(t.id))
      this.modalNodes.push(btn)
    })

    if (this.journalTab === 'missions' && smSys) {
      const missions = smSys.getMissions()
      missions.forEach((m, idx) => {
        const y = H / 2 - 130 + idx * 74
        const row = this.add.rectangle(W / 2, y, 770, 62, 0x171a36)
          .setStrokeStyle(1.5, m.active ? COLORS.neonCyan : m.completed ? COLORS.neonGreen : 0x3b3f66)
        const mTitle = this.add.text(
          W / 2 - 365, y - 20,
          `${m.completed ? '✓ ' : ''}${m.title}  ·  Giver: ${m.giverName}${m.timedSeconds ? ` (${m.timedSeconds}s)` : ''}`,
          { fontFamily: 'monospace', fontSize: '12.5px', fontStyle: 'bold', color: m.active ? '#22d3ee' : m.completed ? '#10B981' : '#f8fafc' },
        )
        const mDesc = this.add.text(W / 2 - 365, y + 2, `${m.description}  ·  ${m.rewardText}`, {
          fontFamily: 'monospace', fontSize: '10.5px', color: '#94a3b8', wordWrap: { width: 610 },
        })
        const actionBtn = this.add.text(
          W / 2 + 365, y,
          m.active ? 'ABANDON' : m.completed ? 'REPLAY' : 'ACCEPT',
          {
            fontFamily: 'monospace',
            fontSize: '11px',
            fontStyle: 'bold',
            backgroundColor: m.active ? '#b91c1c' : '#0284c7',
            color: '#ffffff',
            padding: { x: 10, y: 5 },
          },
        ).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
        actionBtn.on('pointerdown', () => {
          if (m.active) {
            smSys.abandonMission()
            this.worldScene._toast('Mission abandoned.', '#94a3b8')
            this._openJournal('missions')
          } else {
            const obj = smSys.startMission(m.id)
            this.worldScene._spawnMissionActors?.(obj)
            this.worldScene._toast(`MISSION STARTED: ${m.title}! Follow sky beacon`, m.color)
            this.worldScene._emitState()
            this._closeModal()
          }
        })
        this.modalNodes.push(row, mTitle, mDesc, actionBtn)
      })
      return
    }

    if (this.journalTab === 'contracts') {
      const contracts = act.getContracts()
      const activeId = act.activeContractId
      contracts.forEach((c, idx) => {
        const y = H / 2 - 115 + idx * 82
        const isTracked = c.id === activeId
        const row = this.add.rectangle(W / 2, y, 750, 68, 0x171a36)
          .setStrokeStyle(1.5, c.completed ? COLORS.neonGreen : isTracked ? COLORS.neonPink : 0x3b3f66)
        const cTitle = this.add.text(W / 2 - 355, y - 18, `${c.completed ? '✓ ' : ''}${c.title}  —  ${c.progress}/${c.target}`, {
          fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: c.completed ? '#10B981' : '#F8FAFC',
        })
        const cDesc = this.add.text(W / 2 - 355, y + 4, `${c.description} · Reward: ${c.rewardText}`, {
          fontFamily: 'monospace', fontSize: '11px', color: '#94A3B8', wordWrap: { width: 590 },
        })
        const trackBtn = this.add.text(W / 2 + 345, y, isTracked ? 'TRACKED' : 'TRACK', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          backgroundColor: isTracked ? '#047857' : '#334155',
          color: '#ffffff',
          padding: { x: 10, y: 5 },
        }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
        trackBtn.on('pointerdown', () => {
          act.selectContract(c.id)
          this.worldScene._emitState()
          this._openJournal('contracts')
        })
        this.modalNodes.push(row, cTitle, cDesc, trackBtn)
      })
      return
    }

    if (this.journalTab === 'fish') {
      const prog = fishSys.getSpeciesProgress()
      const statsT = this.add.text(W / 2 - 375, H / 2 - 160, `Species Discovered: ${prog.discovered}/${prog.total} · Total Caught: ${prog.totalCaught} (${prog.totalWeight}kg)`, {
        fontFamily: 'monospace', fontSize: '12px', color: '#22D3EE',
      })
      this.modalNodes.push(statsT)

      prog.entries.forEach((f, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)
        const cx = W / 2 - 256 + col * 256
        const cy = H / 2 - 102 + row * 82
        const cell = this.add.rectangle(cx, cy, 242, 72, 0x171a36)
          .setStrokeStyle(1, f.discovered ? COLORS.neonCyan : 0x2d2d4e)
        const nameT = this.add.text(cx - 110, cy - 26, f.discovered ? `${f.name}` : `??? (${f.rarity})`, {
          fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: f.discovered ? f.color : '#cbd5e1',
        })
        const metaT = this.add.text(
          cx - 110,
          cy - 6,
          f.discovered
            ? `Caught: ${f.caughtCount} · Best: ${f.bestWeight}kg\n+${f.credits}¢ · ${f.zones.join(', ')}`
            : `Zones: ${f.zones.join(', ')}\nPress [G] beside water to fish`,
          { fontFamily: 'monospace', fontSize: '9px', color: '#94A3B8' },
        )
        this.modalNodes.push(cell, nameT, metaT)
      })
      return
    }

    // Tab 3: Street Race Leaderboard + Quick Launch
    const rows = act.getLeaderboard()
    const sub = this.add.text(W / 2 - 360, H / 2 - 155, '8-GATE NEON APEX CIRCUIT · Downtown Gate (24,22) -> Harbor -> Downtown', {
      fontFamily: 'monospace', fontSize: '12px', color: '#FACC15',
    })
    this.modalNodes.push(sub)

    rows.forEach((r, idx) => {
      const y = H / 2 - 100 + idx * 54
      const box = this.add.rectangle(W / 2, y, 680, 44, r.isPlayer ? 0x164e63 : 0x171a36)
        .setStrokeStyle(1, r.isPlayer ? COLORS.neonCyan : 0x3b3f66)
      const txt = this.add.text(W / 2 - 320, y, `#${idx + 1}   ${r.name.padEnd(18, ' ')}   ${r.time.toFixed(2)}s`, {
        fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: r.isPlayer ? '#22D3EE' : '#E2E8F0',
      }).setOrigin(0, 0.5)
      this.modalNodes.push(box, txt)
    })

    const launchRaceBtn = this.add.text(W / 2, H / 2 + 165, '[LAUNCH NEON APEX RACE NOW]', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', backgroundColor: '#F59E0B', color: '#090a15', padding: { x: 16, y: 8 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
    launchRaceBtn.on('pointerdown', () => {
      this._closeModal()
      this.time.delayedCall(90, () => this.worldScene.startRace())
    })
    this.modalNodes.push(launchRaceBtn)
  }
}
