// ─────────────────────────────────────────────
// BootScene.js — Bake procedural pixel-art & voxel source assets,
// initialize WebGL2 HDR 3D Renderer, and launch MenuScene.
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import SpriteForge from '../systems/SpriteForge.js'
import CyberRenderer3D from '../graphics3d/CyberRenderer3D.js'

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene')
  }

  create() {
    SpriteForge.bakeAllAssets(this)
    CyberRenderer3D.init('gl3d-canvas')
    this.scene.start('MenuScene')
  }
}
