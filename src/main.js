// ─────────────────────────────────────────────
// main.js — Phaser 4 Transparent UI/Physics Overlay over WebGL2 3D Engine
// ─────────────────────────────────────────────
import Phaser from 'phaser'
import { GAME_WIDTH, GAME_HEIGHT } from './config.js'

import BootScene from './scenes/BootScene.js'
import MenuScene from './scenes/MenuScene.js'
import WorldScene from './scenes/WorldScene.js'
import BattleScene from './scenes/BattleScene.js'
import FusionScene from './scenes/FusionScene.js'
import UIScene from './scenes/UIScene.js'

const config = {
  type: Phaser.AUTO,
  parent: 'phaser-root',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  transparent: true,
  pixelArt: true,

  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
    },
  },

  scale: {
    parent: 'phaser-root',
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },

  scene: [BootScene, MenuScene, WorldScene, BattleScene, FusionScene, UIScene],
}

const game = new Phaser.Game(config)
export default game
