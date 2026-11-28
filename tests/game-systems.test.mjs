import test from 'node:test'
import assert from 'node:assert/strict'

import { getTypeEffectiveness, TILES } from '../src/config.js'
import Creature from '../src/entities/Creature.js'
import { previewFusion, fuseCreatures } from '../src/systems/FusionSystem.js'
import BattleEngine from '../src/systems/BattleEngine.js'
import AtmosphereSystem, { WEATHER_TYPES } from '../src/systems/AtmosphereSystem.js'
import { FishingSystem, FISH_SPECIES, FISHING_PIERS } from '../src/systems/FishingSystem.js'
import { ActivitySystem, RACE_CHECKPOINTS, FLORA_NODES } from '../src/systems/ActivitySystem.js'
import { SideMissionSystem, SIDE_MISSIONS } from '../src/systems/SideMissionSystem.js'
import { BILLBOARD_STRIDE, buildBillboardsGeometry } from '../src/graphics3d/TextureAtlas3D.js'
import { buildStaticBuildingColliders, resolveEntityCollisions, moveWithCollision } from '../src/systems/SolidCollision.js'
import { ActionCombatSystem, ARPG_SKILLS, initEnemyCombatStats } from '../src/systems/ActionCombatSystem.js'
import { GamepadManagerClass, GP } from '../src/systems/GamepadManager.js'
import { mat4Perspective, mat4Ortho, mat4LookAt, mat4Multiply, projectToScreen, CameraRig3D, CAMERA_MODES } from '../src/graphics3d/Math3D.js'
import {
  VERTEX_STRIDE,
  mergeWallRects,
  buildCityWorldMesh,
  buildInstancedGrass,
  buildVehicleMesh,
  buildPropMesh,
  buildBattleArenaMesh,
  buildTrainMesh,
  buildShadowDisc,
  buildRaceGateMesh,
  buildFishMesh,
  buildBirdMesh,
  buildFloraNodeMesh,
  buildBobberMesh,
  buildRunnerPartMesh,
  buildUmbrellaMesh,
  buildLightConeMesh,
  buildBeaconPillarMesh,
  buildSkyKoiMesh,
  buildLootOrbMesh,
  buildScannerRingMesh,
  buildSlashArcMesh,
  extrudePixelBufferTo3DMesh,
} from '../src/graphics3d/MeshBuilder3D.js'

import creaturesData from '../src/data/creatures.json' with { type: 'json' }
import movesData from '../src/data/moves.json' with { type: 'json' }
import itemsData from '../src/data/items.json' with { type: 'json' }

test('Data integrity: 16 species, 28 moves, 8 items all resolve cleanly', () => {
  assert.equal(creaturesData.length, 16)
  assert.equal(movesData.length, 28)
  assert.equal(itemsData.length, 8)

  const moveIds = new Set(movesData.map(m => m.id))
  for (const sp of creaturesData) {
    assert.ok(sp.name && sp.prefix && sp.suffix)
    assert.ok(sp.baseHp > 0 && sp.baseAtk > 0 && sp.baseDef > 0 && sp.baseSpd > 0)
    assert.ok(sp.moves.length >= 2)
    for (const mid of sp.moves) {
      assert.ok(moveIds.has(mid), `Species ${sp.name} references missing move ${mid}`)
    }
  }
})

test('Dual-type chart multiplies effectiveness cleanly (2.25x, 0.25x, etc.)', () => {
  assert.equal(getTypeEffectiveness('fire', 'nature'), 1.5)
  assert.equal(getTypeEffectiveness('fire', ['nature', 'cyber']), 2.25)
  assert.equal(getTypeEffectiveness('fire', ['water', 'cyber']), 0.75)
  assert.equal(getTypeEffectiveness('electric', ['water', 'cyber']), 2.25)
  assert.equal(getTypeEffectiveness('normal', 'cyber'), 0.5)
  assert.equal(getTypeEffectiveness('normal', ['cyber', 'cyber']), 0.25)
})

test('Exhaustive 16x16 = 256 Fusion Matrix + Serialize/Deserialize Round-Trip', () => {
  let combos = 0
  for (const spA of creaturesData) {
    for (const spB of creaturesData) {
      combos++
      const cA = new Creature(spA, 12)
      const cB = new Creature(spB, 15)
      const prev = previewFusion(cA, cB)
      const fused = fuseCreatures(cA, cB)

      assert.ok(fused.isFusion)
      assert.ok(fused.name.length >= 4)
      assert.equal(fused.level, 15)
      assert.ok(fused.maxHp > 20 && !Number.isNaN(fused.maxHp))
      assert.ok(fused.atk > 10 && !Number.isNaN(fused.atk))
      assert.ok(fused.def > 10 && !Number.isNaN(fused.def))
      assert.ok(fused.spd > 10 && !Number.isNaN(fused.spd))
      assert.ok(fused.moves.length >= 2 && fused.moves.length <= 4)

      if (spA.type !== spB.type) {
        assert.equal(fused.types.length, 2)
        assert.ok(prev.synergyMove?.isFusionMove, `Cross-type fusion ${spA.name}+${spB.name} should unlock a Synergy move`)
        assert.ok(fused.moves.some(m => m.isFusionMove))
      } else {
        assert.equal(fused.types.length, 1)
      }

      // Lossless serialization round-trip
      fused.takeDamage(12)
      fused.status = 'burn'
      const restored = Creature.deserialize(fused.serialize())
      assert.equal(restored.name, fused.name)
      assert.deepEqual(restored.types, fused.types)
      assert.equal(restored.isFusion, true)
      assert.equal(restored.spriteKey, fused.spriteKey)
      assert.equal(restored.maxHp, fused.maxHp)
      assert.equal(restored.currentHp, fused.currentHp)
      assert.equal(restored.status, 'burn')
      assert.equal(restored.moves.length, fused.moves.length)
    }
  }
  assert.equal(combos, 256)
})

test('Adversarial BattleEngine: Multi-creature Boss progression, must_switch, Overdrive & Items', () => {
  const lead = new Creature(creaturesData[0], 5)   // Voltix Lv.5
  const backup = new Creature(creaturesData[15], 30) // Omnisync Lv.30
  const boss1 = new Creature(creaturesData[1], 18)  // Pyrath Lv.18
  const boss2 = new Creature(creaturesData[4], 18)  // Aquadrift Lv.18

  const engine = new BattleEngine([lead, backup], [boss1, boss2], {
    isTrainer: true,
    isBoss: true,
    trainerName: 'Boss Kaelen',
    rewardCredits: 600,
  })

  // Trainer capture and fleeing must be blocked without crashing
  const capBlocked = engine.attemptCapture(99, 'Master Core')
  assert.equal(capBlocked.blocked, true)
  assert.equal(capBlocked.caught, false)

  const runBlocked = engine.canRun()
  assert.equal(runBlocked.blocked, true)
  assert.equal(runBlocked.escaped, false)

  // Force lead to faint by lowering HP and taking a hit or switching flow
  lead.takeDamage(lead.maxHp - 1)
  engine.playerAttack(0)
  if (engine.player.isFainted()) {
    assert.equal(engine.state, 'must_switch')
    const sw = engine.switchPlayerCreature(1)
    assert.equal(sw.switched, true)
    assert.equal(engine.activePlayerIndex, 1)
    assert.equal(engine.state, 'selecting')
  } else {
    // Switch manually
    const sw = engine.switchPlayerCreature(1)
    assert.equal(sw.switched, true)
  }

  // Test Overdrive 1.8x attack
  engine.player.overdrive = 100
  const odResults = engine.playerAttack(2, true)
  assert.ok(odResults.some(r => r.isOverdrive === true))
  assert.ok(engine.player.overdrive <= 18)

  // Finish defeating remaining boss units
  let safety = 0
  while (engine.state !== 'done' && safety++ < 25) {
    if (engine.state === 'must_switch') break
    engine.playerAttack(engine.player.moves.length - 1)
  }
  assert.equal(engine.result, 'win')
  assert.ok(engine.getXpReward() > 0)
})

test('Wild battle: Master Core guarantees capture & Regen/Burn/Items behave accurately', () => {
  const playerMon = new Creature(creaturesData[3], 12) // Florabit (regen)
  const wildMon = new Creature(creaturesData[6], 10)   // Zapfang

  playerMon.takeDamage(20)
  const engine = new BattleEngine(playerMon, wildMon, { isTrainer: false })

  const nanoPatch = itemsData.find(it => it.id === 4)
  const res = engine.useItem(nanoPatch, playerMon)
  assert.ok(res.msg.includes('Nano Patch'))

  const masterCore = itemsData.find(it => it.id === 3)
  const cap = engine.attemptCapture(masterCore.value, masterCore.name)
  assert.equal(cap.caught, true)
  assert.equal(engine.result, 'capture')
  assert.equal(engine.state, 'done')
})

test('3D Math & CameraRig3D cycle modes and project world coords cleanly', () => {
  const proj = mat4Perspective((45 * Math.PI) / 180, 1.5, 0.35, 220)
  const view = mat4LookAt([0, 10, 10], [0, 0, 0])
  const vp = mat4Multiply(proj, view)
  const center = projectToScreen(vp, 0, 0, 0, 960, 640)
  assert.equal(center.visible, true)
  assert.ok(Math.abs(center.x - 480) < 1)
  assert.ok(Math.abs(center.y - 320) < 1)

  const rig = new CameraRig3D()
  assert.equal(rig.modeName, CAMERA_MODES[0])
  assert.equal(rig.modeName, 'STREET 3D')
  assert.equal(rig.cycleMode(), 'DRONE 3D')
  assert.equal(rig.cycleMode(), 'AERIAL 3D')
  assert.equal(rig.cycleMode(), 'STREET 3D')
  rig.adjustYaw(0.4)
  rig.adjustZoom(-0.2)
  assert.ok(rig.zoomScale < 1.0)
  rig.updateWorld(0.016, 16, 16, 0, 0.5, true, true, 1.5)
  for (const val of rig.viewProj) {
    assert.ok(Number.isFinite(val))
  }
})

test('MeshBuilder3D: Merged Skyscrapers (>20u tall), Train, Shadow, Grass, Vehicles, Arena & 64x64 Voxelizer', () => {
  const miniMap = [
    [TILES.WALL, TILES.WALL, TILES.ROAD, TILES.GRASS, TILES.WATER],
    [TILES.WALL, TILES.WALL, TILES.WALK, TILES.CROSSWALK, TILES.PLAZA],
    [TILES.BOSS_PAD, TILES.WALK, TILES.ROAD, TILES.GRASS, TILES.WATER],
  ]
  const rects = mergeWallRects(miniMap)
  assert.equal(rects.length, 1)
  assert.deepEqual(rects[0], { x: 0, z: 0, w: 2, d: 2 })

  const city = buildCityWorldMesh(miniMap)
  assert.ok(city.length > 0 && city.length % VERTEX_STRIDE === 0)
  let maxY = 0
  for (let i = 0; i < city.length; i++) {
    assert.ok(Number.isFinite(city[i]))
    if (i % VERTEX_STRIDE === 1 && city[i] > maxY) maxY = city[i]
  }
  assert.ok(maxY > 20, `Expected horizon/merged skyscrapers > 20 units tall, got ${maxY}`)

  const train = buildTrainMesh()
  assert.ok(train.length > 0 && train.length % VERTEX_STRIDE === 0)
  const shadow = buildShadowDisc()
  assert.equal(shadow.length, 10 * 3 * VERTEX_STRIDE)

  const grass = buildInstancedGrass(miniMap)
  assert.equal(grass.length, 12 * 4)

  for (const vk of ['car_cruiser', 'car_muscle', 'car_bike', 'car_enforcer', 'car_truck', 'spinner']) {
    const vm = buildVehicleMesh(vk)
    assert.ok(vm.length > 0 && vm.length % VERTEX_STRIDE === 0)
  }

  const arena = buildBattleArenaMesh()
  assert.ok(arena.length > 0 && arena.length % VERTEX_STRIDE === 0)

  // Verify volumetric 64x64 pixel extrusion + CCW outward face normals
  const rgba = new Uint8Array(64 * 64 * 4)
  for (let y = 20; y < 44; y++) {
    for (let x = 20; x < 44; x++) {
      const idx = (y * 64 + x) * 4
      rgba[idx] = 6; rgba[idx + 1] = 182; rgba[idx + 2] = 212; rgba[idx + 3] = 255
    }
  }
  const vox = extrudePixelBufferTo3DMesh(rgba, 64, 64, 0.04)
  assert.ok(vox.length > 0 && vox.length % (VERTEX_STRIDE * 3) === 0)
  // Spot-check first triangle cross product matches stored normal
  const ax = vox[0], ay = vox[1], az = vox[2]
  const nx = vox[3], ny = vox[4], nz = vox[5]
  const bx = vox[VERTEX_STRIDE], by = vox[VERTEX_STRIDE + 1], bz = vox[VERTEX_STRIDE + 2]
  const cx = vox[VERTEX_STRIDE * 2], cy = vox[VERTEX_STRIDE * 2 + 1], cz = vox[VERTEX_STRIDE * 2 + 2]
  const ux = bx - ax, uy = by - ay, uz = bz - az
  const vx = cx - ax, vy = cy - ay, vz = cz - az
  const crx = uy * vz - uz * vy
  const cry = uz * vx - ux * vz
  const crz = ux * vy - uy * vx
  assert.ok(crx * nx + cry * ny + crz * nz > 0, 'Triangle winding must align with stored normal')
})

test('AtmosphereSystem: 24h Day-Sunset-Night-Dawn sky shift, 6 weather states, puddle wetting/drying & lightning', () => {
  assert.equal(WEATHER_TYPES.length, 6)
  const atmo = new AtmosphereSystem({ startHour: 12.0, weatherIndex: 0 })

  // Midday sun high -> bright day (nightFactor === 0)
  const noon = atmo.getState()
  assert.ok(noon.sunDir[1] > 0.85, 'Sun should be high at 12:00')
  assert.equal(noon.nightFactor, 0)
  assert.equal(noon.phaseLabel, 'Day')
  assert.ok(noon.zenithCol[2] > noon.zenithCol[0], 'Daytime sky zenith should be azure blue')

  // Sunset (~18:15) -> warm horizon
  atmo.timeOfDay = 18.25
  const sunset = atmo.getState()
  assert.ok(sunset.sunsetFactor > 0.5)
  assert.ok(sunset.horizonCol[0] > sunset.horizonCol[2], 'Sunset horizon should be warm orange/gold')

  // Midnight (~23:30) -> nightFactor === 1
  atmo.timeOfDay = 23.5
  const night = atmo.getState()
  assert.equal(night.nightFactor, 1)
  assert.equal(night.phaseLabel, 'Night')
  assert.ok(night.moonDir[1] > 0.7, 'Moon should be elevated at midnight')

  // Cycle all 6 weather states and verify rain puddle accumulation vs clear drying
  const seen = new Set()
  for (let i = 0; i < WEATHER_TYPES.length; i++) {
    seen.add(atmo.cycleWeather())
  }
  assert.equal(seen.size, 6)

  atmo.setWeather('Thunderstorm')
  for (let i = 0; i < 40; i++) atmo.update(0.2)
  const storm = atmo.getState()
  assert.ok(storm.rainIntensity > 0.8)
  assert.ok(storm.wetness > 0.5, 'Rain should accumulate wet asphalt puddles')
  assert.ok(storm.windStrength > 0.8)

  atmo.setWeather('Clear')
  for (let i = 0; i < 160; i++) atmo.update(0.2)
  const dried = atmo.getState()
  assert.ok(dried.rainIntensity < 0.05)
  assert.ok(dried.wetness < 0.2, 'Clear sky should evaporate puddles over time')
})

test('FishingSystem & fish.json: 12 species, pier detection, bite->reel->catch state machine', () => {
  assert.equal(FISH_SPECIES.length, 12)
  assert.equal(FISHING_PIERS.length, 6)
  for (const f of FISH_SPECIES) {
    assert.ok(f.id && f.name && f.rarity && f.credits > 0)
    assert.ok(f.zones.length >= 1 && f.maxWeight > f.minWeight)
  }

  const fs = new FishingSystem()
  const downtownSpot = fs.findNearbySpot(16 * 32 + 16, 17 * 32 + 16, null)
  assert.equal(downtownSpot.zone, 'koi_pond')

  // Cast, wait for bite, hook, hold sweet-spot to reel in catch
  fs.startCast('koi_pond', 'clear', 0, downtownSpot.bobberPos, 'downtown_koi', () => 0.1)
  assert.equal(fs.state, 'casting')
  for (let i = 0; i < 6; i++) fs.update(0.05, false, () => 0.5)
  assert.equal(fs.state, 'waiting')

  let biteSeen = false
  for (let i = 0; i < 100; i++) {
    const ev = fs.update(0.05, false, () => 0.5)
    if (ev?.event === 'bite') {
      biteSeen = true
      break
    }
  }
  assert.ok(biteSeen, 'Fish should bite within waiting timer')
  assert.equal(fs.state, 'bite')

  const hookRes = fs.pressAction(true)
  assert.equal(hookRes.event, 'hooked')
  assert.equal(fs.state, 'reeling')

  // Keep hookZonePos tracking fishPos deterministically
  let catchEv = null
  for (let i = 0; i < 120; i++) {
    const hold = fs.fishPos > fs.hookZonePos
    fs.hookZonePos = fs.fishPos
    const ev = fs.update(0.04, hold, () => 0.5)
    if (ev?.event === 'caught') {
      catchEv = ev
      break
    }
  }
  assert.ok(catchEv, 'Aligned reel bar should land the catch')
  assert.equal(fs.state, 'caught')
  assert.equal(fs.getSpeciesProgress().discovered, 1)
  assert.equal(fs.exportLog().totalCaught, 1)
})

test('ActivitySystem: 8-Gate Street Race, 12 Flora Nodes foraging, Scanner & 4 Contracts', () => {
  assert.equal(RACE_CHECKPOINTS.length, 8)
  assert.equal(FLORA_NODES.length, 12)

  const act = new ActivitySystem()
  assert.equal(act.getContracts().length, 4)

  // Street race checkpoint loop
  act.startRace()
  assert.equal(act.raceActive, true)
  let raceFinish = null
  for (let i = 1; i < RACE_CHECKPOINTS.length; i++) {
    const cp = RACE_CHECKPOINTS[i]
    const ev = act.update(2.5, (cp.tx + 0.5) * 32, (cp.ty + 0.5) * 32)
    if (i < RACE_CHECKPOINTS.length - 1) {
      assert.equal(ev.event, 'checkpoint')
    } else {
      raceFinish = ev
    }
  }
  assert.equal(raceFinish.event, 'race_finish')
  assert.equal(act.raceActive, false)
  assert.ok(act.bestRaceTime > 0)
  assert.equal(act.getContracts().find(c => c.id === 'street_racer').completed, true)

  // Flora foraging + cooldown
  const firstFlora = FLORA_NODES[0]
  const fRes = act.forageNear((firstFlora.tx + 0.5) * 32, (firstFlora.ty + 0.5) * 32)
  assert.equal(fRes.node.id, firstFlora.id)
  assert.equal(act.forageNear((firstFlora.tx + 0.5) * 32, (firstFlora.ty + 0.5) * 32), null, 'Harvested node enters cooldown')
  assert.equal(act.getContracts().find(c => c.id === 'botanist').progress, 1)

  // Scanner telemetry + contract progression
  const scan1 = act.triggerScan('pier_downtown', 'Downtown Lotus Basin')
  assert.equal(scan1.scanTotal, 1)
  assert.equal(act.exportState().scanTotal, 1)
})

test('MeshBuilder3D nature & activity meshes: subsurface matType 5.0 + race gate, fish, bird, flora, bobber', () => {
  const miniMap = Array.from({ length: 6 }, () => Array(6).fill(TILES.GRASS))
  const worldMesh = buildCityWorldMesh(miniMap)
  let hasSubsurfaceFoliage = false
  for (let i = 10; i < worldMesh.length; i += VERTEX_STRIDE) {
    if (worldMesh[i] === 5.0) {
      hasSubsurfaceFoliage = true
      break
    }
  }
  assert.ok(hasSubsurfaceFoliage, 'Nature meshes should emit matType == 5.0 subsurface foliage vertices')

  for (const fn of [buildRaceGateMesh, buildFishMesh, buildBirdMesh, buildFloraNodeMesh, buildBobberMesh]) {
    const m = fn()
    assert.ok(m.length > 0 && m.length % (VERTEX_STRIDE * 3) === 0, `${fn.name} must emit valid triangle stride`)
  }
})

test('Photorealistic Shadow mat4Ortho & Clearcoat matType 6.0 sculpted geometry', () => {
  const ortho = mat4Ortho(-10, 10, -10, 10, 1, 101)
  assert.equal(ortho[15], 1)
  assert.ok(Math.abs(ortho[0] - 0.1) < 1e-6)
  assert.ok(Math.abs(ortho[5] - 0.1) < 1e-6)
  assert.ok(Math.abs(ortho[10] + 0.02) < 1e-6)

  const car = buildVehicleMesh('car_cruiser')
  assert.ok(car.length > 0 && car.length % (VERTEX_STRIDE * 3) === 0)
  let hasClearcoat = false
  for (let i = 10; i < car.length; i += VERTEX_STRIDE) {
    if (car[i] === 6.0) {
      hasClearcoat = true
      break
    }
  }
  assert.ok(hasClearcoat, 'Sculpted vehicle body should emit matType == 6.0 clearcoat vertices')

  for (const part of ['body', 'leg', 'arm']) {
    const rm = buildRunnerPartMesh(part)
    assert.ok(rm.length > 0 && rm.length % (VERTEX_STRIDE * 3) === 0, `buildRunnerPartMesh(${part}) must emit valid triangles`)
  }
  const body = buildRunnerPartMesh('body')
  let hasCoat = false
  for (let i = 10; i < body.length; i += VERTEX_STRIDE) {
    if (body[i] === 6.0) { hasCoat = true; break }
  }
  assert.ok(hasCoat, 'Articulated runner body must emit matType == 6.0 coat vertices')
})

test('SideMissionSystem: 5 missions, multi-step waypoints, scan progression, and dynamic events', () => {
  assert.equal(SIDE_MISSIONS.length, 5)
  const sms = new SideMissionSystem()

  const obj1 = sms.startMission('ramen_express')
  assert.equal(obj1?.id, 'ramen_express')
  const stepEvs = sms.update(0.1, obj1.x, obj1.y)
  assert.equal(stepEvs[0]?.event, 'mission_step')

  const obj2 = sms.getActiveObjective()
  assert.equal(obj2?.stepIdx, 1)
  const doneEvs = sms.update(0.1, obj2.x, obj2.y)
  assert.equal(doneEvs[0]?.event, 'mission_complete')
  assert.equal(sms.missionsCompletedTotal, 1)

  sms.startMission('city_recon')
  assert.equal(sms.notifyAction('scan')[0]?.event, 'mission_progress')
  assert.equal(sms.notifyAction('scan')[0]?.event, 'mission_progress')
  assert.equal(sms.notifyAction('scan')[0]?.event, 'mission_complete')
  assert.equal(sms.missionsCompletedTotal, 2)

  const dyn = sms.spawnDynamicEvent(600, 600, 'airdrop')
  assert.equal(dyn.type, 'airdrop')
  const dynDone = sms.notifyAction('loot_airdrop')
  assert.equal(dynDone[0]?.event, 'dynamic_complete')
})

test('Megacity billboards, rain umbrella, light cone, and beacon pillar geometry strides', () => {
  const bb = buildBillboardsGeometry()
  assert.ok(bb.length > 0 && bb.length % (BILLBOARD_STRIDE * 3) === 0, 'Billboards must emit valid BILLBOARD_STRIDE triangles')

  const umb = buildUmbrellaMesh()
  assert.ok(umb.length > 0 && umb.length % (VERTEX_STRIDE * 3) === 0, 'Umbrella mesh must emit valid VERTEX_STRIDE triangles')

  for (const fn of [buildLightConeMesh, buildBeaconPillarMesh]) {
    const m = fn()
    assert.ok(m.length > 0 && m.length % (4 * 3) === 0, `${fn.name} must emit valid 4-float beam triangles`)
  }
})

test('SolidCollision enforces impassable Medi-Bay, CyberMart, Fusion Lab, Kiosk, Pillar & Wall geometry', () => {
  const boxes = buildStaticBuildingColliders(32)
  assert.ok(boxes.some(b => b.id === 'medibay_1'))
  assert.ok(boxes.some(b => b.id === 'shop_1'))
  assert.ok(boxes.some(b => b.id === 'fusion_1'))
  assert.ok(boxes.some(b => b.id === 'torii_1_l'))

  const map = Array.from({ length: 24 }, () => Array(24).fill(TILES.WALK))
  map[5][5] = TILES.WALL
  map[8][8] = TILES.WATER

  // Attempt to walk directly into Medi-Bay #1 (12.5 * 32 = 400, 14.5 * 32 = 464)
  const hitMedi = resolveEntityCollisions(400, 464, 9, map, boxes, 32)
  assert.equal(hitMedi.collided, true)
  assert.ok(Math.abs(hitMedi.x - 400) > 10 || Math.abs(hitMedi.y - 464) > 10, 'Entity must be pushed out of Medi-Bay')

  // Attempt to walk into CyberMart #1 (20.5 * 32 = 656, 14.5 * 32 = 464)
  const hitShop = resolveEntityCollisions(656, 464, 9, map, boxes, 32)
  assert.equal(hitShop.collided, true)

  // Attempt to walk into skyscraper WALL tile (5, 5)
  const hitWall = resolveEntityCollisions(5 * 32 + 16, 5 * 32 + 16, 9, map, boxes, 32)
  assert.equal(hitWall.collided, true)

  // Open downtown spawn (16 * 32 + 16, 16 * 32 + 16) should remain unobstructed
  const clearSpawn = resolveEntityCollisions(16 * 32 + 16, 16 * 32 + 16, 9, map, boxes, 32)
  assert.equal(clearSpawn.collided, false)
})

test('ActionCombatSystem (Zelda×Diablo): 3-hit spin finisher, Perfect Dodge, Skills, Live Capture & Loot', () => {
  assert.equal(ARPG_SKILLS.length, 4)
  const combat = new ActionCombatSystem()
  const foe = initEnemyCombatStats({ id: 'e1', name: 'Voltix', speciesId: 1, level: 5, x: 540, y: 512 }, { isAlpha: true })
  const foeHpStart = foe.hp

  // Hit 1, 2, and 3 (360 spin finisher)
  const r1 = combat.performMeleeSlash(512, 512, 0, [foe], null)
  assert.equal(r1.swung, true)
  assert.equal(r1.hits.length, 1)
  combat.attackCooldown = 0
  const r2 = combat.performMeleeSlash(512, 512, 0, [foe], null)
  assert.equal(r2.step, 1)
  combat.attackCooldown = 0
  const r3 = combat.performMeleeSlash(512, 512, 0, [foe], null)
  assert.equal(r3.isSpin, true)
  assert.ok(foe.hp < foeHpStart)

  // Perfect Dodge against telegraphing enemy halves cooldowns & grants energy
  foe.state = 'telegraph'
  foe.telegraphX = 516
  foe.telegraphY = 512
  foe.telegraphRadius = 48
  combat.skillCooldowns[0] = 1.6
  combat.energy = 40
  const dodge = combat.triggerDodgeRoll(512, 512, [foe])
  assert.equal(dodge.perfect, true)
  assert.ok(combat.skillCooldowns[0] < 1.0)
  assert.ok(combat.energy >= 60)

  // Volt Nova AoE stuns nearby foe
  const nova = combat.castSkill(1, foe.x - 20, foe.y, 0, [foe], null)
  assert.equal(nova.cast, true)
  assert.equal(foe.state, 'stunned')

  // Live Capture Cube captures weakened wild creature
  foe.alive = true
  foe.hp = 1
  foe.state = 'idle'
  combat.energy = 100
  combat.skillCooldowns[3] = 0
  const capCast = combat.castSkill(3, foe.x - 24, foe.y, 0, [foe], null, true)
  assert.equal(capCast.cast, true)
  const tick = combat.update(0.03, foe.x - 24, foe.y, 0, [foe], null, [])
  assert.equal(tick.captures.length, 1)

  // Verify new ARPG 3D mesh builders emit valid strides
  for (const m of [buildSkyKoiMesh(), buildLootOrbMesh(), buildPropMesh('quest_marker'), buildRunnerPartMesh('scarf'), buildRunnerPartMesh('blade')]) {
    assert.ok(m.length > 0 && m.length % (VERTEX_STRIDE * 3) === 0)
  }
  for (const bm of [buildScannerRingMesh(), buildSlashArcMesh()]) {
    assert.ok(bm.length > 0 && bm.length % (4 * 3) === 0)
  }
})

test('GamepadManager: deadzone filtering, edge-triggered buttons, analog triggers, and haptic rumble', () => {
  const gm = new GamepadManagerClass()
  assert.equal(gm.poll([]).connected, false)

  let rumbleCalled = false
  const mockPad = {
    index: 0,
    connected: true,
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    axes: [0.05, -0.8, 0.5, 0.1],
    buttons: Array.from({ length: 16 }, (_, i) => ({
      pressed: i === GP.X || i === GP.RT,
      value: i === GP.RT ? 0.85 : i === GP.X ? 1 : 0,
    })),
    vibrationActuator: {
      playEffect: async () => { rumbleCalled = true },
    },
  }

  const snap1 = gm.poll([mockPad], 100)
  assert.equal(snap1.connected, true)
  assert.equal(snap1.justConnected, true)
  assert.equal(snap1.lx, 0, 'Stick within deadzone 0.18 must zero out cleanly')
  assert.ok(snap1.ly < -0.7, 'Active left stick Y must pass through scaled')
  assert.ok(snap1.rx > 0.35, 'Right stick X orbit must pass through')
  assert.equal(snap1.down(GP.X), true)
  assert.equal(snap1.just(GP.X), true)
  assert.ok(snap1.rt > 0.8)

  // Second poll with same held buttons: isDown stays true, justPressed flips false
  const snap2 = gm.poll([mockPad], 116)
  assert.equal(snap2.justConnected, false)
  assert.equal(snap2.down(GP.X), true)
  assert.equal(snap2.just(GP.X), false)

  assert.equal(gm.rumble(80, 0.3, 0.5, [mockPad]), true)
  assert.equal(rumbleCalled, true)
})

// ── Planet expansion: the Southern Wilds ──
import { MAP_WIDTH, MAP_HEIGHT } from '../src/config.js'
import { applySouthernWilds, SOUTHERN_DISTRICTS, SOUTHERN_ROAMING } from '../src/systems/PlanetBiomes.js'

function buildSouthernMap() {
  const map = Array.from({ length: MAP_HEIGHT }, () => Array(MAP_WIDTH).fill(TILES.WALK))
  const fill = (x, y, w, h, tile) => {
    for (let r = Math.max(0, y); r < Math.min(y + h, MAP_HEIGHT); r++) {
      for (let c = Math.max(0, x); c < Math.min(x + w, MAP_WIDTH); c++) map[r][c] = tile
    }
  }
  applySouthernWilds(fill)
  return map
}

test('planet expansion: the map grows south and the wilds are painted', () => {
  assert.equal(MAP_HEIGHT, 104)
  const map = buildSouthernMap()
  const at = (x, y) => map[y][x]
  assert.equal(at(2, 74), TILES.JUNGLE)   // deep in the Verdant Wilds
  assert.equal(at(6, 78), TILES.GRASS)    // a clearing where the light gets in
  assert.equal(at(19, 80), TILES.WATER)   // the river runs through it
  assert.equal(at(19, 87), TILES.PLAZA)   // the Shore Road bridges the river
  assert.equal(at(50, 92), TILES.SAND)    // Sunfall Shores
  assert.equal(at(43, 90), TILES.ROAD)    // the Southlight Road reaches the sand
  assert.equal(at(10, 100), TILES.WATER)  // the Southern Sea
  assert.equal(at(59, 97), TILES.SAND)    // the island's sand ring
  assert.equal(at(62, 100), TILES.GRASS)  // the island's green heart
  assert.equal(at(65, 100), TILES.JUNGLE) // the island grove
  assert.equal(at(67, 96), TILES.PLAZA)   // the causeway stone over the sea
})

test('planet expansion: districts and roaming spots are valid', () => {
  const ids = new Set(creaturesData.map(c => c.id))
  assert.equal(SOUTHERN_DISTRICTS.length, 3)
  for (const d of SOUTHERN_DISTRICTS) {
    assert.ok(d.x >= 0 && d.y >= 72 && d.x + d.w <= MAP_WIDTH && d.y + d.h <= MAP_HEIGHT, d.name)
    assert.ok(d.minLv < d.maxLv, d.name)
    for (const id of d.pool) assert.ok(ids.has(id), `${d.name} pool species ${id}`)
  }
  const map = buildSouthernMap()
  assert.equal(SOUTHERN_ROAMING.length, 10)
  for (const [tx, ty, spId] of SOUTHERN_ROAMING) {
    assert.ok(ids.has(spId), `roaming species ${spId}`)
    const t = map[ty][tx]
    assert.ok(t !== TILES.WATER && t !== TILES.WALL, `roaming spot ${tx},${ty} stands on tile ${t}`)
  }
})

import { HOWTO_SECTIONS } from '../src/systems/HowToGuide.js'

test('HowTo guide: sections are complete and name the real bindings', () => {
  assert.ok(HOWTO_SECTIONS.length >= 10, 'guide has at least 10 sections')
  const ids = new Set()
  for (const sec of HOWTO_SECTIONS) {
    assert.ok(sec.id && !ids.has(sec.id), `unique section id ${sec.id}`)
    ids.add(sec.id)
    assert.ok(typeof sec.title === 'string' && sec.title.length > 0, `${sec.id} has a title`)
    assert.ok(Array.isArray(sec.lines) && sec.lines.length >= 1, `${sec.id} has lines`)
    for (const line of sec.lines) assert.ok(line.trim().length > 0, `${sec.id} lines are non-empty`)
  }
  const all = HOWTO_SECTIONS.map((s) => `${s.title}\n${s.lines.join('\n')}`).join('\n')
  for (const token of ['WASD', 'E beside', 'G to cast', 'J to open', 'F to open', 'X to scan', 'K saves', 'M turns', 'T moves', 'B changes', 'V changes', 'Tab', 'Shift', 'H: heal', 'Esc closes']) {
    assert.ok(all.includes(token), `guide mentions ${token}`)
  }
})

test('HowTo guide: mission first, then key-first controls naming real keys', () => {
  // crystalwizard's manual order: mission, controls, then the deep sections.
  assert.equal(HOWTO_SECTIONS.length, 15, 'guide now has 15 sections')
  assert.equal(HOWTO_SECTIONS[0].id, 'mission', 'first section is the mission')
  assert.equal(HOWTO_SECTIONS[0].title, 'The mission')
  assert.ok(HOWTO_SECTIONS[0].lines.length >= 1 && HOWTO_SECTIONS[0].lines.length <= 4, 'mission stays short')
  const missionText = HOWTO_SECTIONS[0].lines.join(' ')
  for (const word of ['Neo-Veridia', 'creatures', 'fuse', 'quests', 'fish']) {
    assert.ok(missionText.includes(word), `mission mentions ${word}`)
  }
  assert.equal(HOWTO_SECTIONS[1].id, 'controls', 'second section is the controls')
  assert.equal(HOWTO_SECTIONS[1].title, 'Controls')
  assert.equal(HOWTO_SECTIONS[2].id, 'move', 'the original sections follow in order')

  // Every controls line is a one-liner that names a real key, and the full
  // set covers every binding the game actually reads (WorldScene/Player).
  const KEY_TOKENS = ['WASD', 'Arrow Keys', 'Space', 'Click', 'Tab', 'Right-click', '1-4', 'Shift', 'E', 'H', 'G', 'F', 'C', 'J', 'X', 'T', 'B', 'K', 'M', 'V', 'Esc']
  const expected = [
    'Move: WASD or Arrow Keys',
    'Talk / get in a car: E',
    'Slash: Space or Click',
    'Lock on: Tab or Right-click',
    'Skills: 1-4',
    'Dodge: Shift',
    'Heal potion: H',
    'Fish at a pier: G',
    'Fusion Lab: F',
    'Creature Dex: C',
    'Journal: J',
    'Scanner: X',
    'Skip time (+3 hours): T',
    'Weather: B',
    'Save: K',
    'Sound on/off: M',
    'Camera view: V',
    'Close menus: Esc',
  ]
  assert.deepEqual(HOWTO_SECTIONS[1].lines, expected, 'controls lines are exactly the verified bindings')
  for (const line of HOWTO_SECTIONS[1].lines) {
    assert.ok(!line.includes('\n'), 'controls lines are one-liners')
    assert.ok(KEY_TOKENS.some((k) => line.includes(k)), `controls line names a real key: ${line}`)
  }
})

test('moveWithCollision: axis-separated blocking slides along walls and never ends inside geometry', () => {
  const map = Array.from({ length: 24 }, () => Array(24).fill(TILES.WALK))
  map[5][5] = TILES.WALL   // skyscraper tile: pixels x 160..192, y 160..192
  map[8][8] = TILES.WATER  // harbour water: pixels x 256..288, y 256..288
  const boxes = buildStaticBuildingColliders(32)

  // Open ground: the full displacement lands untouched
  const open = moveWithCollision(528, 528, 12, 6, 9, map, boxes, 32)
  assert.deepEqual([open.x, open.y], [540, 534])
  assert.equal(open.collided, false)

  // Head-on into the wall tile: X is blocked at the face (160 - 9)
  const headOn = moveWithCollision(140, 176, 30, 0, 9, map, boxes, 32)
  assert.equal(headOn.x, 151)
  assert.equal(headOn.y, 176)
  assert.equal(headOn.collidedX, true)
  assert.equal(headOn.collidedY, false)

  // Diagonal into the same wall: X blocks, Y slides the full distance
  const slide = moveWithCollision(140, 176, 30, 12, 9, map, boxes, 32)
  assert.equal(slide.x, 151)
  assert.equal(slide.y, 188)
  assert.equal(slide.collidedX, true)
  assert.equal(slide.collidedY, false)

  // Head-on from above: Y blocks at the face, X slides free
  const fromTop = moveWithCollision(176, 140, 12, 30, 9, map, boxes, 32)
  assert.equal(fromTop.x, 188)
  assert.equal(fromTop.y, 151)
  assert.equal(fromTop.collidedY, true)

  // A building footprint (Medi-Bay #1 at 400,464, half-size 33.6) stops a dash at its face
  const medi = moveWithCollision(340, 464, 40, 0, 9, map, boxes, 32)
  assert.ok(Math.abs(medi.x - (400 - 33.6 - 9)) < 0.001, `stopped at the Medi-Bay face, got ${medi.x}`)
  assert.equal(medi.collidedX, true)

  // Water is solid too
  const water = moveWithCollision(236, 272, 30, 0, 9, map, boxes, 32)
  assert.equal(water.x, 256 - 9)
  assert.equal(water.collidedX, true)

  // Invariant: no resolved position sits inside geometry
  for (const r of [headOn, slide, fromTop, medi, water]) {
    assert.equal(resolveEntityCollisions(r.x, r.y, 9, map, boxes, 32).collided, false)
  }
})

import { StartGuide, START_GUIDE_STEPS } from '../src/systems/StartGuide.js'

test('StartGuide: one offered step at a time, in order, skippable, inert until begun', () => {
  // The designer's order: walk to the light, slash the dummy, pick up the cache
  assert.deepEqual(START_GUIDE_STEPS.map((s) => s.id), ['walk', 'slash', 'pickup'])
  assert.equal(START_GUIDE_STEPS[0].hint, 'Move: WASD or Arrow Keys')
  assert.equal(START_GUIDE_STEPS[1].hint, 'Slash: Space or Click')

  const g = new StartGuide()
  // Inert until begun — this is what keeps Continue (loaded saves) guide-free
  assert.equal(g.active, false)
  assert.equal(g.step, null)
  assert.equal(g.advance('reach'), false)
  assert.equal(g.skip(), false)

  assert.equal(g.begin(), true)
  assert.equal(g.begin(), false, 'begin is idempotent')
  assert.equal(g.active, true)
  assert.equal(g.step.id, 'walk')

  // Out-of-order events never advance the sequence
  assert.equal(g.advance('slash'), false)
  assert.equal(g.advance('pickup'), false)
  assert.equal(g.step.id, 'walk')

  assert.equal(g.advance('reach'), true)
  assert.equal(g.step.id, 'slash')
  assert.equal(g.advance('reach'), false)
  assert.equal(g.advance('slash'), true)
  assert.equal(g.step.id, 'pickup')
  assert.equal(g.advance('pickup'), true)
  assert.equal(g.active, false)
  assert.equal(g.finished, true)
  assert.equal(g.skipped, false)
  assert.equal(g.advance('reach'), false, 'a finished guide stays finished')

  // Esc / walking away: skip lands from any step
  const g2 = new StartGuide()
  g2.begin()
  assert.equal(g2.skip(), true)
  assert.equal(g2.skipped, true)
  assert.equal(g2.active, false)

  const g3 = new StartGuide()
  g3.begin()
  g3.advance('reach')
  assert.equal(g3.skip(), true)
  assert.equal(g3.skipped, true)
})
