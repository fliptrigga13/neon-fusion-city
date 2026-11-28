// ─────────────────────────────────────────────
// CyberRenderer3D.js — Real-Time WebGL2 3D HDR + MRT Bloom
// + Wet Reflection + 3D Voxel Creature & Flying Spinner Engine
// ─────────────────────────────────────────────
import { TILE_SIZE, MAP_WIDTH, MAP_HEIGHT, GAME_WIDTH, GAME_HEIGHT, TYPE_COLORS } from '../config.js'
import { CameraRig3D, mat4Identity, mat4LookAt, mat4Multiply, mat4Ortho, mat4TRS, projectToScreen } from './Math3D.js'
import {
  VERTEX_STRIDE,
  hexToRgbNorm,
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
} from './MeshBuilder3D.js'
import { createBillboardAtlasCanvas, buildBillboardsGeometry, BILLBOARD_STRIDE } from './TextureAtlas3D.js'
import {
  SHADOW_VERT,
  SHADOW_FRAG,
  QUAD_VERT,
  SKY_FRAG,
  WORLD_VERT,
  WORLD_FRAG,
  GRASS_VERT,
  GRASS_FRAG,
  RAIN_VERT,
  RAIN_FRAG,
  PARTICLE_VERT,
  PARTICLE_FRAG,
  BLOOM_BLUR_FRAG,
  COMPOSITE_FRAG,
  BILLBOARD_VERT,
  BILLBOARD_FRAG,
  BEAM_VERT,
  BEAM_FRAG,
} from './Shaders3D.js'
import AtmosphereSystem from '../systems/AtmosphereSystem.js'

const MAX_PARTICLES = 900
const MAX_RAIN = 480

function compileShader(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s)
    gl.deleteShader(s)
    throw new Error(`GLSL compile error: ${log}`)
  }
  return s
}

function createProgram(gl, vSrc, fSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc)
  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog)
    gl.deleteProgram(prog)
    throw new Error(`GLSL link error: ${log}`)
  }
  return prog
}

function generateDefaultPreviewMap() {
  const map = Array.from({ length: MAP_HEIGHT }, () => Array(MAP_WIDTH).fill(1))
  for (let z = 0; z < MAP_HEIGHT; z++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      if (z % 14 >= 8 && z % 14 <= 10) map[z][x] = 0
      else if (x % 16 >= 8 && x % 16 <= 10) map[z][x] = 0
      else if ((x % 16 >= 2 && x % 16 <= 6) && (z % 14 >= 2 && z % 14 <= 6)) map[z][x] = 2
      if (x >= 84) map[z][x] = 4
    }
  }
  return map
}

class CyberRenderer3DEngine {
  constructor() {
    this.gl = null
    this.canvas = null
    this.ready = false
    this.cameraRig = new CameraRig3D()
    this.meshes = new Map()
    this.voxelCache = new Map()
    this.grassVao = null
    this.grassInstanceCount = 0
    this.worldBuilt = false
    this.spinners = []
    this.particles = []
    this.rainDrops = []
    this.defaultAtmo = new AtmosphereSystem({ startHour: 16.5 })
    this.timeSec = 0
    this.width = GAME_WIDTH
    this.height = GAME_HEIGHT

    // Battle 3D transient state
    this.battleState = {
      lungePlayer: 0,
      lungeEnemy: 0,
      hitPlayer: 0,
      hitEnemy: 0,
      overdriveZoom: 0,
      cubeArcTime: 0,
      cubeArcDuration: 0,
    }
  }

  isReady() {
    return this.ready && Boolean(this.gl)
  }

  init(canvasId = 'gl3d-canvas') {
    if (this.ready) return true
    if (typeof document === 'undefined') return false
    const canvas = document.getElementById(canvasId)
    if (!canvas) return false

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: true,
      powerPreference: 'high-performance',
    })
    if (!gl) return false

    try {
      this.canvas = canvas
      this.gl = gl
      this._initPrograms(gl)
      this._initQuad(gl)
      this._initShadowMap(gl)
      this._initStaticMeshes()
      this._initParticleBuffers(gl)
      this._initRainBuffers(gl)
      this.resize()
      this._initSpinners()
      this.ready = true
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', () => this.resize())
      }
      return true
    } catch (err) {
      console.error('[CyberRenderer3D] Init failed:', err)
      this.ready = false
      return false
    }
  }

  _initPrograms(gl) {
    this.progShadow = this._wrapProg(gl, SHADOW_VERT, SHADOW_FRAG)
    this.progSky = this._wrapProg(gl, QUAD_VERT, SKY_FRAG)
    this.progWorld = this._wrapProg(gl, WORLD_VERT, WORLD_FRAG)
    this.progGrass = this._wrapProg(gl, GRASS_VERT, GRASS_FRAG)
    this.progRain = this._wrapProg(gl, RAIN_VERT, RAIN_FRAG)
    this.progParticles = this._wrapProg(gl, PARTICLE_VERT, PARTICLE_FRAG)
    this.progBlur = this._wrapProg(gl, QUAD_VERT, BLOOM_BLUR_FRAG)
    this.progComposite = this._wrapProg(gl, QUAD_VERT, COMPOSITE_FRAG)
    this.progBillboard = this._wrapProg(gl, BILLBOARD_VERT, BILLBOARD_FRAG)
    this.progBeam = this._wrapProg(gl, BEAM_VERT, BEAM_FRAG)
  }

  _initShadowMap(gl) {
    const size = 1024
    this.shadowSize = size
    this._shadowTick = 0
    this._shadowHasValidMap = false
    this.lightViewProj = mat4Identity()
    this.shadowTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    this.shadowFbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    this.shadowReady = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  _computeLightViewProj(atmo, focusX, focusZ) {
    const half = 26
    const texelWorld = (half * 2) / this.shadowSize
    const sx = Math.round(focusX / texelWorld) * texelWorld
    const sz = Math.round(focusZ / texelWorld) * texelWorld
    const ld = atmo.lightDir || [0.4, 0.85, -0.35]
    const ly = Math.max(0.24, ld[1])
    const eye = [sx + ld[0] * 48, ly * 48, sz + ld[2] * 48]
    const lView = mat4LookAt(eye, [sx, 0, sz], [0, 1, 0])
    const lProj = mat4Ortho(-half, half, -half, half, 2, 120)
    mat4Multiply(lProj, lView, this.lightViewProj)
  }

  _renderShadowPass(atmo, focusX, focusZ, drawCallback, force = false) {
    if (!this.shadowReady || !this.shadowFbo) return false
    this._shadowTick = (this._shadowTick || 0) + 1
    if (!force && this._shadowHasValidMap && this._shadowTick % 2 === 0) {
      return true
    }
    const gl = this.gl
    this._computeLightViewProj(atmo, focusX, focusZ)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo)
    gl.viewport(0, 0, this.shadowSize, this.shadowSize)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.8, 3.0)

    const ps = this.progShadow
    gl.useProgram(ps.program)
    gl.uniformMatrix4fv(ps.u.uLightViewProj, false, this.lightViewProj)
    gl.uniform1f(ps.u.uTime, this.timeSec)
    gl.uniform1f(ps.u.uWindStrength, atmo.windStrength || 0.25)

    const drawShadowMesh = (mesh, modelMat) => {
      if (!mesh || mesh.count === 0) return
      gl.uniformMatrix4fv(ps.u.uModel, false, modelMat)
      gl.bindVertexArray(mesh.vao)
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count)
    }
    drawCallback(drawShadowMesh)

    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this._shadowHasValidMap = true
    return true
  }

  _wrapProg(gl, vSrc, fSrc) {
    const program = createProgram(gl, vSrc, fSrc)
    const uniforms = {}
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i)
      const baseName = info.name.replace(/\[0\]$/, '')
      uniforms[baseName] = gl.getUniformLocation(program, info.name)
      uniforms[info.name] = uniforms[baseName]
    }
    return { program, u: uniforms }
  }

  _initQuad(gl) {
    const vao = gl.createVertexArray()
    const vbo = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.quadVao = vao
  }

  _uploadWorldMesh(key, floatData) {
    if (!this.gl || !floatData || floatData.length === 0) return null
    const gl = this.gl
    const prev = this.meshes.get(key)
    if (prev) {
      gl.deleteBuffer(prev.vbo)
      gl.deleteVertexArray(prev.vao)
    }

    const vao = gl.createVertexArray()
    const vbo = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW)

    const stride = VERTEX_STRIDE * 4
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0)      // aPos
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12)     // aNormal
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24)     // aColor
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36)     // aEmissive
    gl.enableVertexAttribArray(4)
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 40)     // aMatType
    gl.enableVertexAttribArray(5)
    gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 44)     // aSeed
    gl.bindVertexArray(null)

    const mesh = { vao, vbo, count: floatData.length / VERTEX_STRIDE }
    this.meshes.set(key, mesh)
    return mesh
  }

  _initStaticMeshes() {
    for (const vk of ['car_cruiser', 'car_muscle', 'car_bike', 'car_enforcer', 'car_truck', 'spinner']) {
      this._uploadWorldMesh(vk, buildVehicleMesh(vk))
    }
    for (const pk of ['runner', 'npc', 'boss', 'medibay', 'fusion', 'shop', 'paynspray', 'chest', 'chest_open', 'datacube', 'quest_marker']) {
      this._uploadWorldMesh(`prop_${pk}`, buildPropMesh(pk))
    }
    this._uploadWorldMesh('maglev_train', buildTrainMesh())
    this._uploadWorldMesh('shadow_disc', buildShadowDisc())
    this._uploadWorldMesh('battle_arena', buildBattleArenaMesh())
    this._uploadWorldMesh('race_gate', buildRaceGateMesh())
    this._uploadWorldMesh('koi_fish', buildFishMesh())
    this._uploadWorldMesh('bird', buildBirdMesh())
    this._uploadWorldMesh('flora_node', buildFloraNodeMesh())
    this._uploadWorldMesh('bobber', buildBobberMesh())
    this._uploadWorldMesh('runner_body', buildRunnerPartMesh('body'))
    this._uploadWorldMesh('runner_leg', buildRunnerPartMesh('leg'))
    this._uploadWorldMesh('runner_arm', buildRunnerPartMesh('arm'))
    this._uploadWorldMesh('runner_scarf', buildRunnerPartMesh('scarf'))
    this._uploadWorldMesh('runner_blade', buildRunnerPartMesh('blade'))
    this._uploadWorldMesh('sky_koi', buildSkyKoiMesh())
    this._uploadWorldMesh('loot_orb', buildLootOrbMesh())
    this._uploadWorldMesh('umbrella', buildUmbrellaMesh())
    this._initBillboardsAndBeams()
  }

  triggerScanPulse(worldX, worldY) {
    this.scanPulse = { x: worldX / TILE_SIZE, z: worldY / TILE_SIZE, age: 0, maxAge: 1.15 }
  }

  _uploadFadeMesh(floatData) {
    const gl = this.gl
    const vao = gl.createVertexArray()
    const vbo = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12)
    gl.bindVertexArray(null)
    return { vao, vbo, count: floatData.length / 4 }
  }

  _initBillboardsAndBeams() {
    const gl = this.gl
    const atlasCanvas = createBillboardAtlasCanvas()
    if (atlasCanvas) {
      const tex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      this.billboardTex = tex
    }

    const bbData = buildBillboardsGeometry()
    const vao = gl.createVertexArray()
    const vbo = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, bbData, gl.STATIC_DRAW)
    const stride = BILLBOARD_STRIDE * 4
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20)
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24)
    gl.bindVertexArray(null)
    this.billboardMesh = { vao, vbo, count: bbData.length / BILLBOARD_STRIDE }

    this.lightConeMesh = this._uploadFadeMesh(buildLightConeMesh())
    this.beaconPillarMesh = this._uploadFadeMesh(buildBeaconPillarMesh())
    this.scannerRingMesh = this._uploadFadeMesh(buildScannerRingMesh())
    this.slashArcMesh = this._uploadFadeMesh(buildSlashArcMesh())
    this.scanPulse = null
  }

  _initParticleBuffers(gl) {
    this.particleArray = new Float32Array(MAX_PARTICLES * 8) // x,y,z, r,g,b,a, size
    this.partVao = gl.createVertexArray()
    this.partVbo = gl.createBuffer()
    gl.bindVertexArray(this.partVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo)
    gl.bufferData(gl.ARRAY_BUFFER, this.particleArray.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28)
    gl.bindVertexArray(null)
  }

  _initRainBuffers(gl) {
    this.rainArray = new Float32Array(MAX_RAIN * 2 * 4) // 2 verts per drop: x, y, z, alpha
    this.rainDrops = Array.from({ length: MAX_RAIN }, () => ({
      x: (Math.random() - 0.5) * 26,
      y: Math.random() * 16,
      z: (Math.random() - 0.5) * 26,
      speed: 17 + Math.random() * 7,
      len: 0.45 + Math.random() * 0.35,
    }))
    this.rainVao = gl.createVertexArray()
    this.rainVbo = gl.createBuffer()
    gl.bindVertexArray(this.rainVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rainVbo)
    gl.bufferData(gl.ARRAY_BUFFER, this.rainArray.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12)
    gl.bindVertexArray(null)
  }

  _initSpinners() {
    this.spinners = []
    for (let i = 0; i < 22; i++) {
      const horiz = i % 2 === 0
      this.spinners.push({
        x: horiz ? (i * 5) % MAP_WIDTH : 9.5 + (i % 5) * 16,
        y: 8.2 + (i % 6) * 2.5,
        z: horiz ? 9.5 + (i % 5) * 14 : (i * 7) % MAP_HEIGHT,
        speed: (horiz ? 1 : 0.9) * (7.0 + (i % 4) * 2.8) * (i % 4 < 2 ? 1 : -1),
        horiz,
      })
    }
    this.trains = [
      { axis: 'x', pos: 12, fixed: 23.5, y: 6.22, speed: 15.5, rot: 0 },
      { axis: 'x', pos: 58, fixed: 23.5, y: 6.22, speed: 15.5, rot: 0 },
      { axis: 'z', pos: 60, fixed: 43.5, y: 6.97, speed: -13.5, rot: -Math.PI / 2 },
    ]
    this.fishes = [
      { cx: 14.0, cz: 18.5, rx: 1.15, rz: 0.72, phase: 0.0, speed: 0.95, tint: [1.0, 0.48, 0.24] },
      { cx: 14.0, cz: 18.5, rx: 0.95, rz: 0.55, phase: 2.1, speed: 1.15, tint: [1.0, 0.85, 0.35] },
      { cx: 14.0, cz: 18.5, rx: 1.30, rz: 0.82, phase: 4.2, speed: 0.82, tint: [1.0, 0.35, 0.65] },
      { cx: 55.2, cz: 18.5, rx: 1.75, rz: 1.05, phase: 0.5, speed: 0.90, tint: [1.0, 0.52, 0.26] },
      { cx: 55.2, cz: 18.5, rx: 1.40, rz: 0.90, phase: 2.6, speed: 1.08, tint: [0.22, 0.90, 0.95] },
      { cx: 55.2, cz: 18.5, rx: 1.90, rz: 1.20, phase: 4.8, speed: 0.78, tint: [1.0, 0.88, 0.42] },
      { cx: 86.2, cz: 25.0, rx: 1.80, rz: 2.20, phase: 1.0, speed: 0.72, tint: [0.35, 0.82, 1.0] },
      { cx: 86.2, cz: 39.0, rx: 1.80, rz: 2.40, phase: 3.3, speed: 0.85, tint: [0.95, 0.45, 0.85] },
    ]
    this.birds = Array.from({ length: 6 }, (_, i) => ({
      cx: i < 3 ? 52.0 : 85.0,
      cz: i < 3 ? 16.0 : 28.0 + i * 4,
      y: 7.5 + (i % 3) * 1.4,
      r: 5.5 + (i % 3) * 2.2,
      phase: i * 1.1,
      speed: 0.38 + (i % 2) * 0.12,
    }))
    this.ambientSpawnTimer = 0
  }

  resize() {
    if (!this.gl || !this.canvas) return
    const rect = this.canvas.getBoundingClientRect()
    const dpr = Math.min(1.15, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1)
    const w = Math.max(640, Math.round((rect.width || GAME_WIDTH) * dpr))
    const h = Math.max(420, Math.round((rect.height || GAME_HEIGHT) * dpr))
    if (this.canvas.width === w && this.canvas.height === h && this.sceneFbo) return

    this.canvas.width = w
    this.canvas.height = h
    this.width = w
    this.height = h
    this._rebuildFBOs(w, h)
  }

  _createColorTex(gl, w, h) {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return tex
  }

  _rebuildFBOs(w, h) {
    const gl = this.gl
    const cleanup = [this.sceneFbo, this.pingFbo, this.pongFbo]
    cleanup.forEach(f => f && gl.deleteFramebuffer(f))
    ;[this.sceneTex, this.brightTex, this.pingTex, this.pongTex].forEach(t => t && gl.deleteTexture(t))
    if (this.depthRb) gl.deleteRenderbuffer(this.depthRb)

    // Main MRT Scene FBO (RGBA8 scene + RGBA8 bright + DEPTH24)
    this.sceneFbo = gl.createFramebuffer()
    this.sceneTex = this._createColorTex(gl, w, h)
    this.brightTex = this._createColorTex(gl, w, h)
    this.depthRb = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depthRb)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.brightTex, 0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depthRb)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])

    const hw = Math.max(160, Math.floor(w * 0.5))
    const hh = Math.max(100, Math.floor(h * 0.5))
    this.bloomW = hw
    this.bloomH = hh

    this.pingFbo = gl.createFramebuffer()
    this.pingTex = this._createColorTex(gl, hw, hh)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pingFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pingTex, 0)

    this.pongFbo = gl.createFramebuffer()
    this.pongTex = this._createColorTex(gl, hw, hh)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pongFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pongTex, 0)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  buildWorld(mapData) {
    if (!this.isReady()) return
    const gl = this.gl
    const cityData = buildCityWorldMesh(mapData)
    this._uploadWorldMesh('city_world', cityData)

    // Instanced Grass Setup
    const instData = buildInstancedGrass(mapData)
    this.grassInstanceCount = instData.length / 4
    if (this.grassVao) gl.deleteVertexArray(this.grassVao)

    // Tapered 2-triangle cross blade
    const bladeVerts = new Float32Array([
      -0.06, 0, 0,  0.06, 0, 0,  0.0, 1, 0,
       0, 0, -0.06, 0, 0, 0.06,  0.0, 1, 0,
    ])
    const vao = gl.createVertexArray()
    const vboBlade = gl.createBuffer()
    const vboInst = gl.createBuffer()
    gl.bindVertexArray(vao)

    gl.bindBuffer(gl.ARRAY_BUFFER, vboBlade)
    gl.bufferData(gl.ARRAY_BUFFER, bladeVerts, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)

    gl.bindBuffer(gl.ARRAY_BUFFER, vboInst)
    gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0)
    gl.vertexAttribDivisor(1, 1)

    gl.bindVertexArray(null)
    this.grassVao = vao
    this.worldBuilt = true
  }

  ensureVoxelMeshFromTexture(phaserScene, texKey) {
    if (!this.isReady() || !texKey) return null
    if (this.voxelCache.has(texKey)) return this.voxelCache.get(texKey)
    if (!phaserScene?.textures?.exists(texKey)) return null

    const tex = phaserScene.textures.get(texKey)
    const src = tex.getSourceImage?.()
    if (!src) return null

    let ctx = tex.getContext?.()
    let w = src.width || 64
    let h = src.height || 64
    if (!ctx && typeof document !== 'undefined') {
      const tmp = document.createElement('canvas')
      tmp.width = w
      tmp.height = h
      ctx = tmp.getContext('2d')
      ctx.drawImage(src, 0, 0)
    }
    if (!ctx) return null

    const imgData = ctx.getImageData(0, 0, w, h)
    const meshData = extrudePixelBufferTo3DMesh(imgData.data, w, h, w >= 64 ? 0.040 : 0.065)
    const mesh = this._uploadWorldMesh(`vox_${texKey}`, meshData)
    this.voxelCache.set(texKey, mesh)
    return mesh
  }

  spawnParticle(x, y, z, vx, vy, vz, r, g, b, a = 1, size = 18, life = 0.7) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push({ x, y, z, vx, vy, vz, r, g, b, a, size, life, maxLife: life })
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      if (p.life <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
    }
  }

  _updateSpinners(dt) {
    for (const s of this.spinners) {
      if (s.horiz) {
        s.x += s.speed * dt
        if (s.x > MAP_WIDTH + 6) s.x = -6
        if (s.x < -6) s.x = MAP_WIDTH + 6
      } else {
        s.z += s.speed * dt
        if (s.z > MAP_HEIGHT + 6) s.z = -6
        if (s.z < -6) s.z = MAP_HEIGHT + 6
      }
    }
    for (const tr of this.trains || []) {
      tr.pos += tr.speed * dt
      const maxPos = tr.axis === 'x' ? MAP_WIDTH + 14 : MAP_HEIGHT + 14
      if (tr.pos > maxPos) tr.pos = -14
      if (tr.pos < -14) tr.pos = maxPos
    }
    for (const f of this.fishes || []) {
      f.phase += f.speed * dt
    }
    for (const b of this.birds || []) {
      b.phase += b.speed * dt
    }
  }

  projectToScreen(x3d, y3d, z3d) {
    return projectToScreen(this.cameraRig.viewProj, x3d, y3d, z3d, GAME_WIDTH, GAME_HEIGHT)
  }

  cycleCameraMode() {
    return this.cameraRig.cycleMode()
  }

  getCameraModeName() {
    return this.cameraRig.modeName
  }

  getCameraYaw() {
    return this.cameraRig.yaw
  }

  adjustCameraYaw(deltaRad) {
    this.cameraRig.adjustYaw(deltaRad)
  }

  adjustCameraZoom(delta) {
    this.cameraRig.adjustZoom(delta)
  }

  _beginFrame(lights, atmo, playerPos, occlusionCutout, shadowEnabled = false) {
    const gl = this.gl
    this.resize()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo)
    gl.viewport(0, 0, this.width, this.height)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    gl.clearColor(atmo.zenithCol[0], atmo.zenithCol[1], atmo.zenithCol[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    // 1. Sky Dome + FBM Clouds + Sun/Moon Pass
    const rig = this.cameraRig
    const fx = rig.target[0] - rig.eye[0]
    const fy = rig.target[1] - rig.eye[1]
    const fz = rig.target[2] - rig.eye[2]
    const fl = Math.hypot(fx, fy, fz) || 1
    const fwd = [fx / fl, fy / fl, fz / fl]
    let rx = -fwd[2], ry = 0, rz = fwd[0]
    const rl = Math.hypot(rx, rz) || 1
    rx /= rl; rz /= rl
    const ux = ry * fwd[2] - rz * fwd[1]
    const uy = rz * fwd[0] - rx * fwd[2]
    const uz = rx * fwd[1] - ry * fwd[0]

    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.useProgram(this.progSky.program)
    const su = this.progSky.u
    gl.uniform1f(su.uTime, this.timeSec)
    gl.uniform3fv(su.uCamForward, fwd)
    gl.uniform3f(su.uCamRight, rx, ry, rz)
    gl.uniform3f(su.uCamUp, ux, uy, uz)
    gl.uniform1f(su.uAspect, this.width / Math.max(1, this.height))
    gl.uniform1f(su.uTanHalfFov, Math.tan((rig.fovDeg * Math.PI) / 360))
    gl.uniform3fv(su.uZenithCol, atmo.zenithCol)
    gl.uniform3fv(su.uMidCol, atmo.midCol)
    gl.uniform3fv(su.uHorizonCol, atmo.horizonCol)
    gl.uniform3fv(su.uSunDir, atmo.sunDir)
    gl.uniform3fv(su.uSunCol, atmo.lightColor)
    gl.uniform3fv(su.uMoonDir, atmo.moonDir)
    gl.uniform1f(su.uNightFactor, atmo.nightFactor)
    gl.uniform1f(su.uCloudCover, atmo.cloudCover)
    gl.uniform1f(su.uLightning, atmo.lightningFlash)
    gl.uniform2fv(su.uWindOffset, atmo.windOffset)
    gl.bindVertexArray(this.quadVao)
    gl.drawArrays(gl.TRIANGLES, 0, 6)

    // 2. Setup World 3D Shader State + Shadow Map Texture Unit 2
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)

    const pw = this.progWorld
    gl.useProgram(pw.program)
    gl.uniformMatrix4fv(pw.u.uViewProj, false, rig.viewProj)
    gl.uniformMatrix4fv(pw.u.uLightViewProj, false, this.lightViewProj)
    gl.uniform1f(pw.u.uWindStrength, atmo.windStrength || 0.25)
    gl.uniform3fv(pw.u.uCamPos, rig.eye)
    gl.uniform3fv(pw.u.uPlayerPos, playerPos)
    gl.uniform1f(pw.u.uOcclusionCutout, occlusionCutout ? (rig.modeIndex === 0 ? 0.35 : 1.0) : 0.0)
    gl.uniform1f(pw.u.uTime, this.timeSec)
    gl.uniform1f(pw.u.uNightFactor, atmo.nightFactor)
    gl.uniform1f(pw.u.uWetness, atmo.wetness)
    gl.uniform1f(pw.u.uRainIntensity, atmo.rainIntensity || 0.0)
    gl.uniform1f(pw.u.uLightning, atmo.lightningFlash)
    gl.uniform3fv(pw.u.uSunDir, atmo.lightDir)
    gl.uniform3fv(pw.u.uSunColor, atmo.lightColor)
    gl.uniform3fv(pw.u.uHemiSky, atmo.hemiSky)
    gl.uniform3fv(pw.u.uHemiGround, atmo.hemiGround)
    gl.uniform3fv(pw.u.uZenithCol, atmo.zenithCol)
    gl.uniform3fv(pw.u.uMidCol, atmo.midCol)
    gl.uniform3fv(pw.u.uHorizonCol, atmo.horizonCol)
    gl.uniform3fv(pw.u.uFogColor, atmo.fogColor)
    gl.uniform1f(pw.u.uFogDensity, atmo.fogDensity)
    gl.uniform1f(pw.u.uShadowEnabled, shadowEnabled && this.shadowReady ? 1.0 : 0.0)
    if (this.shadowTex) {
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
      gl.uniform1i(pw.u.uShadowMap, 2)
    }

    const count = Math.min(16, lights.length)
    gl.uniform1i(pw.u.uLightCount, count)
    if (count > 0) {
      const posArr = new Float32Array(64)
      const colArr = new Float32Array(64)
      for (let i = 0; i < count; i++) {
        const L = lights[i]
        posArr[i * 4] = L.x; posArr[i * 4 + 1] = L.y; posArr[i * 4 + 2] = L.z; posArr[i * 4 + 3] = L.r
        colArr[i * 4] = L.cr; colArr[i * 4 + 1] = L.cg; colArr[i * 4 + 2] = L.cb; colArr[i * 4 + 3] = L.intensity
      }
      gl.uniform4fv(pw.u.uLightPosRadius, posArr)
      gl.uniform4fv(pw.u.uLightColorIntensity, colArr)
    }
  }

  _drawMesh(mesh, modelMat, hitFlash = 0, tint = [1, 1, 1]) {
    if (!mesh || mesh.count === 0) return
    const gl = this.gl
    const u = this.progWorld.u
    const nMat = new Float32Array([
      modelMat[0], modelMat[1], modelMat[2],
      modelMat[4], modelMat[5], modelMat[6],
      modelMat[8], modelMat[9], modelMat[10],
    ])
    gl.uniformMatrix4fv(u.uModel, false, modelMat)
    gl.uniformMatrix3fv(u.uNormalMat, false, nMat)
    gl.uniform3fv(u.uColorTint, tint)
    gl.uniform1f(u.uHitFlash, hitFlash)
    gl.bindVertexArray(mesh.vao)
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count)
  }

  _updateAndDrawRain(dt, centerX, centerZ, atmo) {
    if (!atmo || atmo.rainIntensity <= 0.02 || !this.rainVao) return
    const gl = this.gl
    const count = Math.min(MAX_RAIN, Math.floor(MAX_RAIN * atmo.rainIntensity))
    const slantX = -0.14 * (0.4 + atmo.windStrength)
    const slantZ = 0.08 * (0.4 + atmo.windStrength)

    for (let i = 0; i < count; i++) {
      const d = this.rainDrops[i]
      d.y -= d.speed * dt
      d.x += slantX * d.speed * dt
      d.z += slantZ * d.speed * dt
      if (d.y < 0.05) {
        d.y = 12 + Math.random() * 4
        d.x = (Math.random() - 0.5) * 24
        d.z = (Math.random() - 0.5) * 24
      }
      const wx = centerX + d.x
      const wz = centerZ + d.z
      const off = i * 8
      const alpha = 0.24 + 0.32 * atmo.rainIntensity
      // Top of raindrop streak
      this.rainArray[off] = wx
      this.rainArray[off + 1] = d.y + d.len
      this.rainArray[off + 2] = wz
      this.rainArray[off + 3] = alpha
      // Bottom of raindrop streak
      this.rainArray[off + 4] = wx + slantX * d.len
      this.rainArray[off + 5] = d.y
      this.rainArray[off + 6] = wz + slantZ * d.len
      this.rainArray[off + 7] = alpha * 0.35
    }

    gl.disable(gl.CULL_FACE)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.progRain.program)
    gl.uniformMatrix4fv(this.progRain.u.uViewProj, false, this.cameraRig.viewProj)
    const rCol = [
      Math.min(1, atmo.hemiSky[0] * 1.15 + 0.28 + atmo.lightningFlash * 0.6),
      Math.min(1, atmo.hemiSky[1] * 1.15 + 0.32 + atmo.lightningFlash * 0.7),
      Math.min(1, atmo.hemiSky[2] * 1.20 + 0.38 + atmo.lightningFlash * 0.9),
    ]
    gl.uniform3fv(this.progRain.u.uRainColor, rCol)
    gl.bindVertexArray(this.rainVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rainVbo)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rainArray.subarray(0, count * 8))
    gl.drawArrays(gl.LINES, 0, count * 2)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.enable(gl.CULL_FACE)
  }

  _finishFrame(bloomStrength = 0.72, chroma = 0.0012, exposure = 1.12) {
    const gl = this.gl
    // 3. Additive 3D Particles Pass
    if (this.particles.length > 0) {
      const n = Math.min(MAX_PARTICLES, this.particles.length)
      for (let i = 0; i < n; i++) {
        const p = this.particles[i]
        const k = p.life / p.maxLife
        const off = i * 8
        this.particleArray[off] = p.x
        this.particleArray[off + 1] = p.y
        this.particleArray[off + 2] = p.z
        this.particleArray[off + 3] = p.r
        this.particleArray[off + 4] = p.g
        this.particleArray[off + 5] = p.b
        this.particleArray[off + 6] = p.a * k
        this.particleArray[off + 7] = p.size * (0.5 + 0.5 * k)
      }
      gl.disable(gl.CULL_FACE)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.useProgram(this.progParticles.program)
      gl.uniformMatrix4fv(this.progParticles.u.uViewProj, false, this.cameraRig.viewProj)
      gl.uniform1f(this.progParticles.u.uPointScale, this.height * 0.45)
      gl.bindVertexArray(this.partVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleArray.subarray(0, n * 8))
      gl.drawArrays(gl.POINTS, 0, n)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    }

    // 4. Dual-pass Separable Gaussian Bloom (half-res ping-pong)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.useProgram(this.progBlur.program)
    gl.bindVertexArray(this.quadVao)
    gl.viewport(0, 0, this.bloomW, this.bloomH)

    for (let pass = 0; pass < 2; pass++) {
      const horiz = pass === 0
      gl.bindFramebuffer(gl.FRAMEBUFFER, horiz ? this.pingFbo : this.pongFbo)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, horiz ? this.brightTex : this.pingTex)
      gl.uniform1i(this.progBlur.u.uTex, 0)
      gl.uniform2f(this.progBlur.u.uDirection, horiz ? 1.0 : 0.0, horiz ? 0.0 : 1.0)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    // 5. Final ACES HDR Composite to Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.width, this.height)
    gl.useProgram(this.progComposite.program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex)
    gl.uniform1i(this.progComposite.u.uSceneTex, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.pongTex)
    gl.uniform1i(this.progComposite.u.uBloomTex, 1)
    gl.uniform1f(this.progComposite.u.uBloomStrength, bloomStrength)
    gl.uniform1f(this.progComposite.u.uChroma, chroma)
    gl.uniform1f(this.progComposite.u.uExposure, exposure)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.bindVertexArray(null)
  }

  renderMenuFrame(deltaMs, atmosphere = null) {
    if (!this.isReady()) return
    if (!this.worldBuilt) this.buildWorld(generateDefaultPreviewMap())
    const dt = Math.min(0.05, deltaMs / 1000)
    this.timeSec += dt
    this._updateSpinners(dt)
    this._updateParticles(dt)
    const atmo = atmosphere || this.defaultAtmo.update(dt)
    this.cameraRig.updateMenu(this.timeSec, this.width / Math.max(1, this.height))

    const lightMult = 0.4 + 0.6 * atmo.nightFactor
    const lights = [
      { x: 46, y: 8, z: 32, r: 28, cr: 0.05, cg: 0.85, cb: 0.98, intensity: 1.4 * lightMult },
      { x: 54, y: 6, z: 22, r: 24, cr: 0.92, cg: 0.28, cb: 0.65, intensity: 1.3 * lightMult },
    ]
    const shadowOk = this._renderShadowPass(atmo, 46, 32, (drawShadow) => {
      drawShadow(this.meshes.get('city_world'), mat4Identity())
    })
    this._beginFrame(lights, atmo, [46, 0, 32], false, shadowOk)
    this._drawMesh(this.meshes.get('city_world'), mat4Identity())

    const spMesh = this.meshes.get('spinner')
    for (const s of this.spinners) {
      const rot = s.horiz ? (s.speed > 0 ? 0 : Math.PI) : (s.speed > 0 ? Math.PI / 2 : -Math.PI / 2)
      this._drawMesh(spMesh, mat4TRS(s.x, s.y, s.z, rot, 1.1, 1.1, 1.1))
    }
    const koiMesh = this.meshes.get('sky_koi')
    if (koiMesh) {
      const ka = this.timeSec * 0.35
      this._drawMesh(koiMesh, mat4TRS(46 + Math.cos(ka) * 8, 7.2 + Math.sin(this.timeSec) * 0.35, 32 + Math.sin(ka) * 6, -ka - Math.PI * 0.5, 1.4, 1.4, 1.4))
    }
    const trainMesh = this.meshes.get('maglev_train')
    for (const tr of this.trains || []) {
      const tx = tr.axis === 'x' ? tr.pos : tr.fixed
      const tz = tr.axis === 'x' ? tr.fixed : tr.pos
      this._drawMesh(trainMesh, mat4TRS(tx, tr.y, tz, tr.rot, 1, 1, 1))
    }
    this._updateAndDrawRain(dt, this.cameraRig.target[0], this.cameraRig.target[2], atmo)
    this._finishFrame(0.36 + 0.36 * atmo.nightFactor, 0.0009, atmo.exposure || 1.12)
  }

  renderWorldFrame(scene, state) {
    if (!this.isReady()) return
    const dt = Math.min(0.05, (state.deltaMs || 16) / 1000)
    this.timeSec += dt
    this._updateSpinners(dt)
    this._updateParticles(dt)

    const px = state.playerX / TILE_SIZE
    const pz = state.playerY / TILE_SIZE
    const atmo = state.atmosphere || this.defaultAtmo.getState()

    this.cameraRig.updateWorld(
      dt, px, pz, state.heading || 0, state.speedNorm || 0,
      Boolean(state.isDriving), Boolean(state.nitro),
      this.width / Math.max(1, this.height)
    )

    // Dynamic Point Lights (warm champagne fill + amber kiosks + rose sakura + turquoise water + headlights)
    const cityLightBoost = 0.45 + 0.55 * atmo.nightFactor
    const lights = [
      { x: px, y: 1.4, z: pz, r: 5.5, cr: 1.0, cg: 0.90, cb: 0.80, intensity: 0.48 * cityLightBoost },
    ]
    if (state.isDriving) {
      const hx = px + Math.cos(state.heading) * 2.8
      const hz = pz + Math.sin(state.heading) * 2.8
      lights.push({ x: hx, y: 0.7, z: hz, r: 10.5, cr: 1.0, cg: 0.90, cb: 0.62, intensity: 1.55 })
    }
    for (const enf of state.enforcers || []) {
      if (lights.length >= 8) break
      const flashRed = Math.sin(this.timeSec * 14) > 0
      lights.push({
        x: enf.x / TILE_SIZE, y: 1.2, z: enf.y / TILE_SIZE, r: 8.5,
        cr: flashRed ? 1.0 : 0.15, cg: 0.15, cb: flashRed ? 0.2 : 1.0, intensity: 1.65,
      })
    }
    for (const lm of state.landmarks || []) {
      if (lights.length >= 8) break
      if (Math.hypot(lm.x / TILE_SIZE - px, lm.y / TILE_SIZE - pz) < 22) {
        const rgb = hexToRgbNorm(lm.color || 0x8B5CF6)
        lights.push({ x: lm.x / TILE_SIZE, y: 1.4, z: lm.y / TILE_SIZE, r: 7.5, cr: rgb[0], cg: rgb[1], cb: rgb[2], intensity: 1.10 * cityLightBoost })
      }
    }
    const accentLights = [
      { x: 13.2, z: 12.1, r: 6.2, col: [1.0, 0.62, 0.18], boost: 1.25 },
      { x: 18.6, z: 12.1, r: 6.2, col: [1.0, 0.62, 0.18], boost: 1.25 },
      { x: 16.5, z: 13.5, r: 8.5, col: [1.0, 0.30, 0.62], boost: 1.20 },
      { x: 14.5, z: 18.0, r: 7.5, col: [0.08, 0.92, 0.82], boost: 1.15 },
      { x: 50.8, z: 14.0, r: 6.2, col: [1.0, 0.62, 0.18], boost: 1.25 },
      { x: 55.2, z: 18.0, r: 7.8, col: [0.08, 0.92, 0.82], boost: 1.15 },
    ]
    for (const al of accentLights) {
      if (lights.length >= 12) break
      if (Math.hypot(al.x - px, al.z - pz) < 24) {
        lights.push({ x: al.x, y: 1.35, z: al.z, r: al.r, cr: al.col[0], cg: al.col[1], cb: al.col[2], intensity: al.boost * (0.35 + 0.65 * atmo.nightFactor) })
      }
    }

    const shadowOk = this._renderShadowPass(atmo, px, pz, (drawShadow) => {
      drawShadow(this.meshes.get('city_world'), mat4Identity())
      for (const v of state.vehicles || []) {
        const vm = this.meshes.get(v.vehicleKey) || this.meshes.get('car_cruiser')
        drawShadow(vm, mat4TRS(v.x / TILE_SIZE, 0.02, v.y / TILE_SIZE, v.rotation, 1, 1, 1))
      }
      for (const npc of state.npcs || []) {
        const nm = this.meshes.get(npc.isBoss ? 'prop_boss' : 'prop_npc')
        drawShadow(nm, mat4TRS(npc.x / TILE_SIZE, 0.08, npc.y / TILE_SIZE, Math.PI / 2, 1, 1, 1))
      }
      if (!state.isDriving) {
        drawShadow(this.meshes.get('runner_body') || this.meshes.get('prop_runner'), mat4TRS(px, 0.08, pz, state.heading ?? Math.PI / 2, 1, 1, 1))
      }
    })

    this._beginFrame(lights, atmo, [px, 0, pz], true, shadowOk)
    this._drawMesh(this.meshes.get('city_world'), mat4Identity())

    // Instanced Wind-Reactive 3D Grass
    if (this.grassVao && this.grassInstanceCount > 0) {
      const gl = this.gl
      gl.disable(gl.CULL_FACE)
      gl.useProgram(this.progGrass.program)
      const gu = this.progGrass.u
      gl.uniformMatrix4fv(gu.uViewProj, false, this.cameraRig.viewProj)
      gl.uniform1f(gu.uTime, this.timeSec)
      gl.uniform1f(gu.uWindStrength, atmo.windStrength)
      gl.uniform3f(gu.uPlayerPos, px, 0, pz)
      gl.uniform3fv(gu.uSunColor, atmo.lightColor)
      gl.uniform3fv(gu.uHemiSky, atmo.hemiSky)
      gl.uniform1f(gu.uNightFactor, atmo.nightFactor)
      gl.uniform3fv(gu.uFogColor, atmo.fogColor)
      gl.uniform1f(gu.uFogDensity, atmo.fogDensity)
      gl.bindVertexArray(this.grassVao)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.grassInstanceCount)
      gl.enable(gl.CULL_FACE)
      gl.useProgram(this.progWorld.program)
    }

    // 3D Flying Spinners, Holographic Sky-Koi & Elevated Maglev Bullet Trains overhead
    const spMesh = this.meshes.get('spinner')
    for (const s of this.spinners) {
      const rot = s.horiz ? (s.speed > 0 ? 0 : Math.PI) : (s.speed > 0 ? Math.PI / 2 : -Math.PI / 2)
      this._drawMesh(spMesh, mat4TRS(s.x, s.y, s.z, rot, 1.05, 1.05, 1.05))
      if (Math.hypot(s.x - px, s.z - pz) < 24 && Math.random() < 0.16) {
        const cyan = Math.random() < 0.55
        this.spawnParticle(s.x, s.y + 0.15, s.z, 0, 0, 0, cyan ? 0.08 : 1.0, cyan ? 0.90 : 0.22, 1.0, 0.85, 0.13, 0.35)
      }
    }
    const koiMesh = this.meshes.get('sky_koi')
    if (koiMesh) {
      const k1 = this.timeSec * 0.34
      this._drawMesh(koiMesh, mat4TRS(16.0 + Math.cos(k1) * 5.2, 6.6 + Math.sin(this.timeSec * 1.4) * 0.3, 14.5 + Math.sin(k1) * 4.0, -k1 - Math.PI * 0.5, 1.35, 1.35, 1.35))
      const k2 = this.timeSec * 0.28 + 2.4
      this._drawMesh(koiMesh, mat4TRS(52.0 + Math.cos(k2) * 4.8, 6.2 + Math.cos(this.timeSec * 1.2) * 0.25, 16.0 + Math.sin(k2) * 4.2, -k2 - Math.PI * 0.5, 1.25, 1.25, 1.25))
    }
    const trainMesh = this.meshes.get('maglev_train')
    for (const tr of this.trains || []) {
      const tx = tr.axis === 'x' ? tr.pos : tr.fixed
      const tz = tr.axis === 'x' ? tr.fixed : tr.pos
      this._drawMesh(trainMesh, mat4TRS(tx, tr.y, tz, tr.rot, 1, 1, 1))
    }

    const shadowMesh = this.meshes.get('shadow_disc')

    // 3D Vehicles & Enforcers (real-world metric proportions + ground contact shadow + drift/nitro VFX)
    for (const v of state.vehicles || []) {
      const vm = this.meshes.get(v.vehicleKey) || this.meshes.get('car_cruiser')
      const roll = v.mode === 'player' && state.drifting ? 0.12 : 0
      const vx = v.x / TILE_SIZE
      const vz = v.y / TILE_SIZE
      const isBike = v.vehicleKey === 'car_bike'
      this._drawMesh(shadowMesh, mat4TRS(vx, 0.022, vz, v.rotation, isBike ? 0.72 : 1.35, 1, isBike ? 0.34 : 0.72))
      this._drawMesh(vm, mat4TRS(vx, 0.02, vz, v.rotation, 1.0, 1.0, 1.0, 0, roll))
      if (v.mode === 'player' && state.nitro) {
        const bx = vx - Math.cos(v.rotation) * 0.65
        const bz = vz - Math.sin(v.rotation) * 0.65
        this.spawnParticle(bx, 0.18, bz, -Math.cos(v.rotation) * 4, 0.35, -Math.sin(v.rotation) * 4, 0.1, 0.88, 1.0, 0.95, 0.34, 0.28)
      }
      if (v.mode === 'player' && state.drifting) {
        const rv = -Math.sin(v.rotation) * 0.22
        const rz = Math.cos(v.rotation) * 0.22
        const bx = vx - Math.cos(v.rotation) * 0.52
        const bz = vz - Math.sin(v.rotation) * 0.52
        this.spawnParticle(bx - rv, 0.10, bz - rz, (Math.random() - 0.5) * 1.4, 0.6, (Math.random() - 0.5) * 1.4, 1.0, 0.55, 0.14, 0.95, 0.22, 0.30)
        this.spawnParticle(bx + rv, 0.10, bz + rz, (Math.random() - 0.5) * 1.4, 0.6, (Math.random() - 0.5) * 1.4, 0.12, 0.92, 1.0, 0.95, 0.22, 0.30)
      }
    }

    // Landmarks, Nature Nodes, Street Race Gate, Wildlife & Fishing Bobber
    const fishMesh = this.meshes.get('koi_fish')
    for (const f of this.fishes || []) {
      if (Math.hypot(f.cx - px, f.cz - pz) < 28) {
        const fx = f.cx + Math.cos(f.phase) * f.rx
        const fz = f.cz + Math.sin(f.phase * 1.3) * f.rz
        const heading = Math.atan2(Math.cos(f.phase * 1.3) * f.rz * 1.3, -Math.sin(f.phase) * f.rx)
        this._drawMesh(fishMesh, mat4TRS(fx, -0.17 + Math.sin(f.phase * 3) * 0.02, fz, -heading, 1, 1, 1), 0, f.tint)
      }
    }

    const birdMesh = this.meshes.get('bird')
    for (const b of this.birds || []) {
      const bx = b.cx + Math.cos(b.phase) * b.r
      const bz = b.cz + Math.sin(b.phase) * b.r
      const by = b.y + Math.sin(this.timeSec * 4.5 + b.phase) * 0.22
      const rot = -b.phase - Math.PI * 0.5
      this._drawMesh(birdMesh, mat4TRS(bx, by, bz, rot, 1.15, 1.0, 1.15))
    }

    // Ambient floating Sakura blossoms (delicate 0.14 petals!) & Fireflies (0.16!)
    this.ambientSpawnTimer = (this.ambientSpawnTimer || 0) - dt
    if (this.ambientSpawnTimer <= 0) {
      this.ambientSpawnTimer = 0.10
      if (Math.hypot(16 - px, 16 - pz) < 24) {
        this.spawnParticle(
          11 + Math.random() * 12, 1.8 + Math.random() * 1.9, 11.5 + Math.random() * 7.5,
          -0.35 + Math.random() * 0.7, -0.42, 0.18 + Math.random() * 0.4,
          1.0, 0.54, 0.80, 0.92, 0.14, 2.6
        )
      }
      if (atmo.nightFactor > 0.35 && Math.hypot(52 - px, 16 - pz) < 26) {
        this.spawnParticle(
          46 + Math.random() * 13, 0.35 + Math.random() * 1.2, 11 + Math.random() * 10,
          (Math.random() - 0.5) * 0.45, 0.16 + Math.random() * 0.25, (Math.random() - 0.5) * 0.45,
          0.35, 1.0, 0.65, 0.95, 0.16, 2.0
        )
      }
    }

    const floraMesh = this.meshes.get('flora_node')
    for (const fn of state.floraNodes || []) {
      if (!fn.ready) continue
      const pulse = 1.0 + Math.sin(this.timeSec * 3.2 + fn.x) * 0.08
      const rgb = hexToRgbNorm(fn.color?.replace('#', '') || 'FF5CAD')
      this._drawMesh(floraMesh, mat4TRS(fn.x / TILE_SIZE, 0.08, fn.y / TILE_SIZE, this.timeSec * 0.8, pulse, pulse, pulse), 0, rgb)
    }

    if (state.raceCheckpoint) {
      const gateMesh = this.meshes.get('race_gate')
      const gx = state.raceCheckpoint.x / TILE_SIZE
      const gz = state.raceCheckpoint.y / TILE_SIZE
      const pulseY = 1.0 + Math.sin(this.timeSec * 4.5) * 0.04
      this._drawMesh(gateMesh, mat4TRS(gx, 0.02, gz, 0, 1.0, pulseY, 1.0))
    }

    if (state.fishing && state.fishing.isActive && state.fishing.bobberPos) {
      const bobMesh = this.meshes.get('bobber')
      const bx = state.fishing.bobberPos.x / TILE_SIZE
      const bz = state.fishing.bobberPos.y / TILE_SIZE
      const biteJitter = state.fishing.state === 'bite' ? Math.sin(this.timeSec * 28) * 0.08 : Math.sin(this.timeSec * 3.5) * 0.025
      this._drawMesh(bobMesh, mat4TRS(bx, -0.22 + biteJitter, bz, this.timeSec * 1.5, 1.2, 1.2, 1.2))
    }

    for (const lm of state.landmarks || []) {
      const pm = this.meshes.get(`prop_${lm.propType}`)
      const spin = lm.propType === 'fusion' || lm.propType === 'medibay' ? this.timeSec * 1.1 : 0
      const bob = lm.propType === 'fusion' ? 0 : Math.sin(this.timeSec * 2.2 + lm.x) * 0.05
      this._drawMesh(pm, mat4TRS(lm.x / TILE_SIZE, 0.08 + bob, lm.y / TILE_SIZE, spin, 1, 1, 1))
    }

    for (const ch of state.chests || []) {
      const cm = this.meshes.get(ch.opened ? 'prop_chest_open' : 'prop_chest')
      this._drawMesh(cm, mat4TRS(ch.x / TILE_SIZE, 0.08, ch.y / TILE_SIZE, 0, 1, 1, 1))
    }

    // NPCs, Mission Giver 3D Hologram Crystals & Live Combat Syndicate Bosses
    const questMarkerMesh = this.meshes.get('prop_quest_marker')
    for (const npc of state.npcs || []) {
      if (npc.alive === false) continue
      const nx = npc.x / TILE_SIZE
      const nz = npc.y / TILE_SIZE
      this._drawMesh(shadowMesh, mat4TRS(nx, 0.095, nz, 0, npc.isBoss ? 0.52 : 0.42, 1, npc.isBoss ? 0.52 : 0.42))
      const nm = this.meshes.get(npc.isBoss ? 'prop_boss' : 'prop_npc')
      const sc = npc.isBoss ? 1.22 : 1.0
      this._drawMesh(nm, mat4TRS(nx, 0.08, nz, npc.heading ?? Math.PI / 2, sc, sc, sc), npc.hitFlash || 0)
      if (npc.isMissionGiver && questMarkerMesh) {
        const qRgb = hexToRgbNorm((npc.questColor || '#facc15').replace('#', ''))
        const qBob = Math.sin(this.timeSec * 3.5 + nx) * 0.05
        this._drawMesh(questMarkerMesh, mat4TRS(nx, 0.70 + qBob, nz, this.timeSec * 2.2, 1, 1, 1), 0, qRgb)
      }
    }

    // Walking Cyber-Citizens (with animated stride + umbrellas during rain)
    const bodyMesh = this.meshes.get('runner_body') || this.meshes.get('prop_runner')
    const legMesh = this.meshes.get('runner_leg')
    const armMesh = this.meshes.get('runner_arm')
    const umbMesh = this.meshes.get('umbrella')
    const rainActive = (atmo.rainIntensity || 0) > 0.20

    for (const ped of state.pedestrians || []) {
      const cx = ped.x / TILE_SIZE
      const cz = ped.y / TILE_SIZE
      if (Math.hypot(cx - px, cz - pz) > 30) continue
      const h = ped.heading || 0
      const walking = ped.walking !== false
      const stride = walking ? Math.sin(this.timeSec * 9.5 + (ped.phase || 0)) * 0.48 : 0
      const bob = walking ? Math.abs(Math.sin(this.timeSec * 9.5 + (ped.phase || 0))) * 0.025 : 0
      const by = 0.08 + bob
      const rvx = -Math.sin(h)
      const rvz = Math.cos(h)

      this._drawMesh(shadowMesh, mat4TRS(cx, 0.092, cz, 0, 0.36, 1, 0.36))
      this._drawMesh(bodyMesh, mat4TRS(cx, by, cz, h, 0.95, 0.95, 0.95), 0, ped.tint || [1, 1, 1])
      if (legMesh && armMesh) {
        this._drawMesh(legMesh, mat4TRS(cx - rvx * 0.042, by + 0.17, cz - rvz * 0.042, h, 0.95, 0.95, 0.95, 0, stride))
        this._drawMesh(legMesh, mat4TRS(cx + rvx * 0.042, by + 0.17, cz + rvz * 0.042, h, 0.95, 0.95, 0.95, 0, -stride))
        this._drawMesh(armMesh, mat4TRS(cx - rvx * 0.098, by + 0.33, cz - rvz * 0.098, h, 0.95, 0.95, 0.95, 0, -stride * 0.8))
        this._drawMesh(armMesh, mat4TRS(cx + rvx * 0.098, by + 0.33, cz + rvz * 0.098, h, 0.95, 0.95, 0.95, 0, stride * 0.8))
      }
      if (rainActive && umbMesh) {
        this._drawMesh(umbMesh, mat4TRS(cx, by + 0.36, cz, h, 1, 1, 1), 0, ped.umbTint || [1, 1, 1])
      }
    }

    // Free-Roaming 3D Wild Creatures & Diablo Elites
    for (const wc of state.wildCreatures || []) {
      if (wc.alive === false) continue
      const wx = wc.x / TILE_SIZE
      const wz = wc.y / TILE_SIZE
      if (Math.hypot(wx - px, wz - pz) > 30) continue
      const vox = this.ensureVoxelMeshFromTexture(scene, wc.spriteKey)
      if (!vox) continue
      const hop = Math.abs(Math.sin(this.timeSec * 5.2 + (wc.phase || 0))) * 0.06
      const sc = wc.isAlpha ? 0.34 : 0.26
      const tint = wc.affix === 'ARCANE' ? [1.18, 0.72, 1.32]
        : wc.affix === 'BLAZING' ? [1.32, 0.78, 0.56]
        : wc.isAlpha ? [1.28, 1.08, 0.62] : [1, 1, 1]
      this._drawMesh(shadowMesh, mat4TRS(wx, 0.092, wz, 0, wc.isAlpha ? 0.46 : 0.34, 1, wc.isAlpha ? 0.46 : 0.34))
      this._drawMesh(vox, mat4TRS(wx, 0.085 + hop, wz, (wc.heading || 0) - Math.PI / 2, sc, sc, sc), wc.hitFlash || 0, tint)
    }

    // 3D Diablo Loot Orbs & Combat Projectiles
    const orbMesh = this.meshes.get('loot_orb')
    const cubeMesh = this.meshes.get('prop_datacube')
    const combat = state.combat || {}
    for (const l of combat.lootDrops || []) {
      if (!orbMesh) continue
      const lx = l.x / TILE_SIZE
      const lz = l.y / TILE_SIZE
      const bob = Math.sin(this.timeSec * 4.2 + lx) * 0.05
      const rgb = hexToRgbNorm((l.color || '#facc15').replace('#', ''))
      this._drawMesh(orbMesh, mat4TRS(lx, 0.14 + bob, lz, this.timeSec * 2.8, 1, 1, 1), 0, rgb)
    }
    for (const pr of combat.projectiles || []) {
      const rx = pr.x / TILE_SIZE
      const rz = pr.y / TILE_SIZE
      if (pr.isCapture && cubeMesh) {
        this._drawMesh(cubeMesh, mat4TRS(rx, 0.32, rz, this.timeSec * 12, 0.52, 0.52, 0.52))
      } else if (orbMesh) {
        const rgb = hexToRgbNorm((pr.color || '#22d3ee').replace('#', ''))
        this._drawMesh(orbMesh, mat4TRS(rx, 0.26, rz, Math.atan2(pr.vy, pr.vx), 1.45, 0.85, 1.45), 0, rgb)
      }
    }

    // Articulated Player Runner + Flowing Cyber-Scarf + Neon Katana + Partner Voxel Creature
    if (!state.isDriving) {
      const h = state.heading ?? Math.PI / 2
      const sn = state.speedNorm || 0
      const bob = sn > 0.05 ? Math.abs(Math.sin(this.timeSec * 12)) * 0.036 : Math.sin(this.timeSec * 2.2) * 0.006
      const stride = sn > 0.05 ? Math.sin(this.timeSec * 12) * Math.min(1, sn) * 0.62 : 0
      const leanZ = -sn * 0.14
      const bodyY = 0.08 + bob
      const rvx = -Math.sin(h)
      const rvz = Math.cos(h)

      this._drawMesh(shadowMesh, mat4TRS(px, 0.092, pz, 0, 0.42, 1, 0.42))
      const bodyMesh = this.meshes.get('runner_body') || this.meshes.get('prop_runner')
      const legMesh = this.meshes.get('runner_leg')
      const armMesh = this.meshes.get('runner_arm')
      const scarfMesh = this.meshes.get('runner_scarf')
      const bladeMesh = this.meshes.get('runner_blade')
      const pFlash = state.playerHitFlash || 0

      this._drawMesh(bodyMesh, mat4TRS(px, bodyY, pz, h, 1, 1, 1, 0, leanZ), pFlash)
      if (scarfMesh) {
        const flutter = Math.sin(this.timeSec * (5 + sn * 9)) * (0.14 + sn * 0.28)
        this._drawMesh(scarfMesh, mat4TRS(px - Math.cos(h) * 0.05, bodyY + 0.35, pz - Math.sin(h) * 0.05, h + flutter * 0.45, 1, 1, 1, 0, -0.18 + Math.abs(flutter) * 0.25))
      }
      if (bladeMesh) {
        const swingT = state.bladeSwingTimer || 0
        const swingYaw = state.cycloneActive
          ? this.timeSec * 18
          : swingT > 0
            ? h + (swingT / 0.24 - 0.5) * 2.4
            : h - 0.55
        this._drawMesh(bladeMesh, mat4TRS(px + rvx * 0.11, bodyY + 0.26, pz + rvz * 0.11, swingYaw, 1, 1, 1))
      }
      if (legMesh && armMesh) {
        this._drawMesh(legMesh, mat4TRS(px - rvx * 0.045, bodyY + 0.18, pz - rvz * 0.045, h, 1, 1, 1, 0, stride), pFlash)
        this._drawMesh(legMesh, mat4TRS(px + rvx * 0.045, bodyY + 0.18, pz + rvz * 0.045, h, 1, 1, 1, 0, -stride), pFlash)
        this._drawMesh(armMesh, mat4TRS(px - rvx * 0.105, bodyY + 0.35, pz - rvz * 0.105, h, 1, 1, 1, 0, -stride * 0.85), pFlash)
        this._drawMesh(armMesh, mat4TRS(px + rvx * 0.105, bodyY + 0.35, pz + rvz * 0.105, h, 1, 1, 1, 0, stride * 0.85), pFlash)
      }

      if (sn > 0.92) {
        this.spawnParticle(
          px - Math.cos(h) * 0.2, 0.25, pz - Math.sin(h) * 0.2,
          -Math.cos(h) * 2.5, 0.6, -Math.sin(h) * 2.5,
          0.08, 0.92, 1.0, 0.9, 0.22, 0.24
        )
      }

      if (state.leadCreature) {
        const vox = this.ensureVoxelMeshFromTexture(scene, state.leadCreature.spriteKey)
        if (vox) {
          const followX = px - Math.cos(h) * 0.52 - Math.sin(h) * 0.68
          const followZ = pz - Math.sin(h) * 0.52 + Math.cos(h) * 0.68
          const hop = Math.abs(Math.sin(this.timeSec * 6)) * 0.05
          this._drawMesh(shadowMesh, mat4TRS(followX, 0.092, followZ, 0, 0.34, 1, 0.34))
          this._drawMesh(vox, mat4TRS(followX, 0.085 + hop, followZ, h - Math.PI / 2 + 0.2, 0.25, 0.25, 0.25))
          if (Math.random() < 0.14) {
            this.spawnParticle(followX, 0.28, followZ, 0, 0.4, 0, 0.12, 0.92, 1.0, 0.85, 0.12, 0.45)
          }
        }
      }
    }

    this._drawBillboards(atmo)
    this._drawVolumetricBeams(state, atmo, px, pz, dt)
    this._updateAndDrawRain(dt, px, pz, atmo)
    const chroma = state.nitro ? 0.0036 : 0.0008
    const bloom = (state.nitro ? 0.88 : 0.36 + 0.36 * atmo.nightFactor) + atmo.lightningFlash * 0.22
    this._finishFrame(bloom, chroma, atmo.exposure || 1.12)
  }

  _drawBillboards(atmo) {
    if (!this.progBillboard || !this.billboardMesh || !this.billboardTex) return
    const gl = this.gl
    gl.useProgram(this.progBillboard.program)
    const u = this.progBillboard.u
    gl.uniformMatrix4fv(u.uViewProj, false, this.cameraRig.viewProj)
    gl.uniform3fv(u.uCamPos, this.cameraRig.eye)
    gl.uniform1f(u.uTime, this.timeSec)
    gl.uniform1f(u.uNightFactor, atmo.nightFactor)
    gl.uniform3fv(u.uFogColor, atmo.fogColor)
    gl.uniform1f(u.uFogDensity, atmo.fogDensity)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.billboardTex)
    gl.uniform1i(u.uAtlas, 0)
    gl.bindVertexArray(this.billboardMesh.vao)
    gl.drawArrays(gl.TRIANGLES, 0, this.billboardMesh.count)
    gl.bindVertexArray(null)
  }

  _drawVolumetricBeams(state, atmo, px, pz, dt = 0.016) {
    if (!this.progBeam || !this.lightConeMesh || !this.beaconPillarMesh) return
    const gl = this.gl
    const bu = this.progBeam.u
    gl.disable(gl.CULL_FACE)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
    gl.useProgram(this.progBeam.program)
    gl.uniformMatrix4fv(bu.uViewProj, false, this.cameraRig.viewProj)
    gl.uniform1f(bu.uTime, this.timeSec)

    const coneFade = 0.08 + 0.20 * atmo.nightFactor + 0.08 * (atmo.rainIntensity || 0)

    // 1. Moving Vehicle Headlight Cones + Rooftop Light Cones at dusk/night/rain
    if (atmo.nightFactor > 0.12 || (atmo.rainIntensity || 0) > 0.15) {
      gl.bindVertexArray(this.lightConeMesh.vao)
      gl.uniform3f(bu.uColor, 1.0, 0.86, 0.52)
      gl.uniform1f(bu.uAlpha, coneFade * 0.95)
      for (const v of state.vehicles || []) {
        const vx = v.x / TILE_SIZE
        const vz = v.y / TILE_SIZE
        if (Math.hypot(vx - px, vz - pz) > 26) continue
        const bx = vx + Math.cos(v.rotation) * 1.15
        const bz = vz + Math.sin(v.rotation) * 1.15
        gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(bx, 0.02, bz, v.rotation, 0.85, 0.65, 0.85))
        gl.drawArrays(gl.TRIANGLES, 0, this.lightConeMesh.count)
      }

      // Downtown Plaza & Kiosk Volumetric Mist Cones (Magenta / Cyan / Gold)
      const coneCoords = [[12.5, 11.5], [19.5, 11.5], [12.5, 19.5], [19.5, 19.5], [52.5, 14.5]]
      const conePalette = [[1.0, 0.22, 0.68], [0.08, 0.90, 1.0], [1.0, 0.72, 0.22]]
      gl.uniform1f(bu.uAlpha, coneFade * 0.78)
      for (let i = 0; i < coneCoords.length; i++) {
        const [lx, lz] = coneCoords[i]
        if (Math.hypot(lx - px, lz - pz) < 28) {
          const c = conePalette[i % conePalette.length]
          gl.uniform3f(bu.uColor, c[0], c[1], c[2])
          gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(lx, 0.04, lz, 0, 1.4, 2.5, 1.4))
          gl.drawArrays(gl.TRIANGLES, 0, this.lightConeMesh.count)
        }
      }

      // Sweeping Megacity Searchlights into the Night Sky (Orchid-Violet & Electric Cyan)
      if (atmo.nightFactor > 0.35) {
        gl.uniform1f(bu.uAlpha, 0.18 * atmo.nightFactor)
        for (let i = 0; i < 4; i++) {
          if (i % 2 === 0) gl.uniform3f(bu.uColor, 0.74, 0.32, 1.0)
          else gl.uniform3f(bu.uColor, 0.08, 0.88, 1.0)
          const sx = 18 + i * 16
          const sz = 10 + (i % 2) * 20
          const sway = Math.sin(this.timeSec * 0.55 + i * 1.4) * 0.28
          gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(sx, 26.0, sz, 0, 3.2, -16.0, 3.2, 0, sway))
          gl.drawArrays(gl.TRIANGLES, 0, this.lightConeMesh.count)
        }
      }
    }

    // 2. Active Side Mission Beacon + Slim Diablo Loot Drop Light Beams
    gl.bindVertexArray(this.beaconPillarMesh.vao)
    if (state.missionBeacon) {
      const rgb = hexToRgbNorm((state.missionBeacon.color || '#22d3ee').replace('#', ''))
      gl.uniform3f(bu.uColor, rgb[0], rgb[1], rgb[2])
      gl.uniform1f(bu.uAlpha, 0.42)
      gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(state.missionBeacon.x / TILE_SIZE, 0.05, state.missionBeacon.y / TILE_SIZE, this.timeSec, 1, 1, 1))
      gl.drawArrays(gl.TRIANGLES, 0, this.beaconPillarMesh.count)
    }
    const combat = state.combat || {}
    for (const l of combat.lootDrops || []) {
      const rgb = hexToRgbNorm((l.color || '#facc15').replace('#', ''))
      gl.uniform3f(bu.uColor, rgb[0], rgb[1], rgb[2])
      gl.uniform1f(bu.uAlpha, 0.46)
      gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(l.x / TILE_SIZE, 0.08, l.y / TILE_SIZE, this.timeSec * 2, 0.22, 0.24, 0.22))
      gl.drawArrays(gl.TRIANGLES, 0, this.beaconPillarMesh.count)
    }

    // 3. Zelda Sword Slash Arcs
    if (this.slashArcMesh && combat.slashArcs?.length) {
      gl.bindVertexArray(this.slashArcMesh.vao)
      for (const sa of combat.slashArcs) {
        const p = Math.min(1, sa.age / Math.max(0.01, sa.maxAge))
        const sc = (sa.radius / TILE_SIZE) * (0.85 + 0.25 * p)
        const rgb = hexToRgbNorm((sa.color || '#22d3ee').replace('#', ''))
        gl.uniform3f(bu.uColor, rgb[0], rgb[1], rgb[2])
        gl.uniform1f(bu.uAlpha, (1 - p) * 0.92)
        const sweepRot = sa.angle + (sa.isSpin ? p * Math.PI * 2.2 : (p - 0.5) * 1.1)
        gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(sa.x / TILE_SIZE, 0.28, sa.y / TILE_SIZE, sweepRot, sc, 1.2, sc))
        gl.drawArrays(gl.TRIANGLES, 0, this.slashArcMesh.count)
      }
    }

    // 4. Holographic Rings: Shockwaves, Enemy Red Telegraph Zones, Z-Target Lock-On, Partner Halo & Kiroshi Scan
    if (this.scannerRingMesh) {
      gl.bindVertexArray(this.scannerRingMesh.vao)
      for (const sw of combat.shockwaves || []) {
        const p = Math.min(1, sw.age / Math.max(0.01, sw.maxAge))
        const r = (sw.radius + (sw.maxRadius - sw.radius) * p) / TILE_SIZE
        const rgb = hexToRgbNorm((sw.color || '#f472b6').replace('#', ''))
        gl.uniform3f(bu.uColor, rgb[0], rgb[1], rgb[2])
        gl.uniform1f(bu.uAlpha, (1 - p) * 0.9)
        gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(sw.x / TILE_SIZE, 0.08, sw.y / TILE_SIZE, 0, r, 1, r))
        gl.drawArrays(gl.TRIANGLES, 0, this.scannerRingMesh.count)
      }
      for (const e of [...(state.wildCreatures || []), ...(state.npcs || [])]) {
        if (e.alive !== false && e.state === 'telegraph') {
          const r = (e.telegraphRadius || 50) / TILE_SIZE
          const pulse = 0.55 + 0.45 * Math.sin(this.timeSec * 24)
          gl.uniform3f(bu.uColor, 1.0, 0.14, 0.20)
          gl.uniform1f(bu.uAlpha, 0.85 * pulse)
          gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(e.telegraphX / TILE_SIZE, 0.09, e.telegraphY / TILE_SIZE, 0, r, 1, r))
          gl.drawArrays(gl.TRIANGLES, 0, this.scannerRingMesh.count)
        }
      }
      if (combat.lockedTarget) {
        const lt = combat.lockedTarget
        const pulse = 0.65 + Math.sin(this.timeSec * 6) * 0.12
        gl.uniform3f(bu.uColor, 1.0, 0.78, 0.16)
        gl.uniform1f(bu.uAlpha, 0.90)
        gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(lt.x / TILE_SIZE, 0.09, lt.y / TILE_SIZE, 0, pulse, 1, pulse))
        gl.drawArrays(gl.TRIANGLES, 0, this.scannerRingMesh.count)
      }
      if (!state.isDriving && state.leadCreature) {
        const h = state.heading ?? Math.PI / 2
        const followX = px - Math.cos(h) * 0.52 - Math.sin(h) * 0.68
        const followZ = pz - Math.sin(h) * 0.52 + Math.cos(h) * 0.68
        gl.uniform3f(bu.uColor, 0.12, 0.92, 1.0)
        gl.uniform1f(bu.uAlpha, 0.34)
        gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(followX, 0.07, followZ, 0, 0.42, 1, 0.42))
        gl.drawArrays(gl.TRIANGLES, 0, this.scannerRingMesh.count)
      }
      if (this.scanPulse) {
        this.scanPulse.age += dt
        const p = this.scanPulse.age / this.scanPulse.maxAge
        if (p >= 1) {
          this.scanPulse = null
        } else {
          const r = 0.8 + p * 14.5
          gl.uniform3f(bu.uColor, 0.46, 0.72, 1.0)
          gl.uniform1f(bu.uAlpha, (1 - p) * 0.85)
          gl.uniformMatrix4fv(bu.uModel, false, mat4TRS(this.scanPulse.x, 0.11, this.scanPulse.z, 0, r, 1, r))
          gl.drawArrays(gl.TRIANGLES, 0, this.scannerRingMesh.count)
        }
      }
    }

    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.enable(gl.CULL_FACE)
  }

  triggerBattleAttack(who, moveType = 'electric', isOverdrive = false) {
    const start = who === 'player' ? [-3.3, 1.4, 1.5] : [3.3, 1.4, -1.7]
    const end = who === 'player' ? [3.3, 1.4, -1.7] : [-3.3, 1.4, 1.5]
    const rgb = hexToRgbNorm(TYPE_COLORS[moveType]?.hex || 0x06B6D4)
    const count = isOverdrive ? 85 : 42

    for (let i = 0; i < count; i++) {
      const t = i / count
      const bx = start[0] + (end[0] - start[0]) * t + (Math.random() - 0.5) * 0.5
      const by = start[1] + (end[1] - start[1]) * t + Math.sin(t * Math.PI) * 1.1 + (Math.random() - 0.5) * 0.4
      const bz = start[2] + (end[2] - start[2]) * t + (Math.random() - 0.5) * 0.5
      this.spawnParticle(
        bx, by, bz,
        (Math.random() - 0.5) * 2.5, Math.random() * 2.2, (Math.random() - 0.5) * 2.5,
        rgb[0], rgb[1], rgb[2], 1.0, isOverdrive ? 0.95 : 0.62, 0.48 + Math.random() * 0.35
      )
    }

    if (who === 'player') {
      this.battleState.lungePlayer = 0.25
      this.battleState.hitEnemy = 0.22
    } else {
      this.battleState.lungeEnemy = 0.25
      this.battleState.hitPlayer = 0.22
    }
    if (isOverdrive) {
      this.battleState.overdriveZoom = 1.0
      this.cameraRig.addShake(0.45, 0.35)
    } else {
      this.cameraRig.addShake(0.18, 0.18)
    }
  }

  triggerBattleCaptureThrow() {
    this.battleState.cubeArcTime = 0.48
    this.battleState.cubeArcDuration = 0.48
  }

  renderBattleFrame(scene, deltaMs, playerCreature, enemyCreature, atmosphere = null) {
    if (!this.isReady()) return
    const dt = Math.min(0.05, deltaMs / 1000)
    this.timeSec += dt
    this._updateParticles(dt)
    const atmo = atmosphere || this.defaultAtmo.getState()

    const bs = this.battleState
    bs.lungePlayer = Math.max(0, bs.lungePlayer - dt)
    bs.lungeEnemy = Math.max(0, bs.lungeEnemy - dt)
    bs.hitPlayer = Math.max(0, bs.hitPlayer - dt)
    bs.hitEnemy = Math.max(0, bs.hitEnemy - dt)
    bs.overdriveZoom = Math.max(0, bs.overdriveZoom - dt * 1.2)
    bs.cubeArcTime = Math.max(0, bs.cubeArcTime - dt)

    this.cameraRig.updateBattle(this.timeSec, bs.overdriveZoom, this.width / Math.max(1, this.height))

    const lights = [
      { x: -3.3, y: 2.8, z: 1.5, r: 10, cr: 0.05, cg: 0.85, cb: 0.98, intensity: 1.45 },
      { x: 3.3,  y: 2.8, z: -1.7, r: 10, cr: 0.94, cg: 0.28, cb: 0.65, intensity: 1.45 },
      { x: 0,    y: 7.5, z: 0, r: 22, cr: 0.55, cg: 0.45, cb: 1.0, intensity: 0.95 },
    ]
    this._beginFrame(lights, atmo, [0, 0, 0], false)
    this._drawMesh(this.meshes.get('battle_arena'), mat4Identity())

    // 3D Voxel Player Creature (front faces +Z, rotated slightly toward enemy)
    const pMesh = this.ensureVoxelMeshFromTexture(scene, playerCreature?.spriteKey)
    if (pMesh) {
      const lp = Math.sin((bs.lungePlayer / 0.25) * Math.PI) * 1.4
      const bob = Math.sin(this.timeSec * 2.6) * 0.14
      const flash = bs.hitPlayer > 0 ? Math.min(1, bs.hitPlayer * 6) : 0
      this._drawMesh(pMesh, mat4TRS(-3.3 + lp * 0.8, 0.35 + bob, 1.5 - lp * 0.4, -0.32, 1.3, 1.3, 1.3), flash)
    }

    // 3D Voxel Enemy Creature (front faces +Z, rotated toward player & camera)
    const eMesh = this.ensureVoxelMeshFromTexture(scene, enemyCreature?.spriteKey)
    if (eMesh) {
      const le = Math.sin((bs.lungeEnemy / 0.25) * Math.PI) * 1.4
      const bob = Math.sin(this.timeSec * 2.4 + 1.2) * 0.14
      const flash = bs.hitEnemy > 0 ? Math.min(1, bs.hitEnemy * 6) : 0
      this._drawMesh(eMesh, mat4TRS(3.3 - le * 0.8, 0.35 + bob, -1.7 + le * 0.4, 0.48, 1.3, 1.3, 1.3), flash)
    }

    // 3D Capture Cube Arc
    if (bs.cubeArcTime > 0 && bs.cubeArcDuration > 0) {
      const p = 1 - bs.cubeArcTime / bs.cubeArcDuration
      const cx = -3.3 + 6.6 * p
      const cz = 1.5 - 3.2 * p
      const cy = 1.2 + Math.sin(p * Math.PI) * 3.1
      this._drawMesh(this.meshes.get('prop_datacube'), mat4TRS(cx, cy, cz, this.timeSec * 14, 1.2, 1.2, 1.2))
    }

    this._finishFrame(0.88, 0.0014 + bs.overdriveZoom * 0.004)
  }

  renderFusionFrame(scene, deltaMs, fusedCreature) {
    if (!this.isReady()) return
    const dt = Math.min(0.05, deltaMs / 1000)
    this.timeSec += dt
    this.cameraRig.updateFusion(this.timeSec, this.width / Math.max(1, this.height))
    if (!this.fusionAtmo) {
      this.fusionAtmo = new AtmosphereSystem({ startHour: 23.0 }).getState()
    }

    const lights = [
      { x: 1.5, y: 3.0, z: 2.5, r: 12, cr: 0.05, cg: 0.85, cb: 0.98, intensity: 1.5 },
      { x: -1.5, y: 2.2, z: -1.5, r: 12, cr: 0.94, cg: 0.28, cb: 0.65, intensity: 1.4 },
    ]
    this._beginFrame(lights, this.fusionAtmo, [0, 0, 0], false)

    // Pedestal + Spinning Hybrid Voxel Creature on Right-Center Reactor Slot
    this._drawMesh(this.meshes.get('prop_fusion'), mat4TRS(0, 0, 0, this.timeSec * 0.5, 1.15, 1.15, 1.15))
    if (fusedCreature) {
      const vox = this.ensureVoxelMeshFromTexture(scene, fusedCreature.spriteKey)
      if (vox) {
        const bob = Math.sin(this.timeSec * 2.5) * 0.1
        this._drawMesh(vox, mat4TRS(0, 0.55 + bob, 0, this.timeSec * 1.15, 1.05, 1.05, 1.05))
      }
    }
    this._finishFrame(0.92, 0.0012)
  }
}

const CyberRenderer3D = new CyberRenderer3DEngine()
export default CyberRenderer3D
