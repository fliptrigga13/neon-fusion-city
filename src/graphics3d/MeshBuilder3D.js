// ─────────────────────────────────────────────
// MeshBuilder3D.js — Real-World Metric Scale (1 unit = 4 meters)
// Merged Multi-Tier Skyscrapers, Overhanging Skybridges,
// Elevated Maglev Monorail + Bullet Train, 3D Cyber-Trees,
// Streetlights, Horizon Mega-Arcologies, Real-Scale Cars & Voxelizer
// Vertex stride: 12 floats [x,y,z, nx,ny,nz, r,g,b, emissive, matType, seed]
// ─────────────────────────────────────────────
import { TILES } from '../config.js'

export const VERTEX_STRIDE = 12

const NEON_PALETTE = [
  [0.02, 0.90, 1.00], // electric cyan
  [1.00, 0.14, 0.58], // hot magenta
  [1.00, 0.76, 0.12], // imperial gold
  [0.06, 0.96, 0.58], // neon emerald
  [0.68, 0.30, 1.00], // royal orchid
  [1.00, 0.34, 0.24], // sunset coral
  [0.22, 0.72, 1.00], // azure ice
  [1.00, 0.46, 0.76], // sakura rose
]

export function hexToRgbNorm(hex) {
  const n = typeof hex === 'string' ? parseInt(hex, 16) : (hex || 0x06B6D4)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function pushVert(out, x, y, z, nx, ny, nz, col, emissive, matType, seed) {
  out.push(x, y, z, nx, ny, nz, col[0], col[1], col[2], emissive, matType, seed)
}

export function pushQuad(out, p0, p1, p2, p3, n, col, emissive = 0, matType = 0, seed = 0) {
  pushVert(out, p0[0], p0[1], p0[2], n[0], n[1], n[2], col, emissive, matType, seed)
  pushVert(out, p1[0], p1[1], p1[2], n[0], n[1], n[2], col, emissive, matType, seed)
  pushVert(out, p2[0], p2[1], p2[2], n[0], n[1], n[2], col, emissive, matType, seed)

  pushVert(out, p0[0], p0[1], p0[2], n[0], n[1], n[2], col, emissive, matType, seed)
  pushVert(out, p2[0], p2[1], p2[2], n[0], n[1], n[2], col, emissive, matType, seed)
  pushVert(out, p3[0], p3[1], p3[2], n[0], n[1], n[2], col, emissive, matType, seed)
}

export function pushBox(out, cx, cy, cz, w, h, d, col, emissive = 0, matType = 0, seed = 0, facesMask = 63) {
  const hx = w * 0.5, hy = h * 0.5, hz = d * 0.5
  const x0 = cx - hx, x1 = cx + hx
  const y0 = cy - hy, y1 = cy + hy
  const z0 = cz - hz, z1 = cz + hz

  if (facesMask & 1) {
    pushQuad(out, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, emissive, matType, seed)
  }
  if (facesMask & 2) {
    pushQuad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, emissive, matType, seed)
  }
  if (facesMask & 4) {
    pushQuad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, emissive, matType, seed)
  }
  if (facesMask & 8) {
    pushQuad(out, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, emissive, matType, seed)
  }
  if (facesMask & 16) {
    pushQuad(out, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, emissive, matType, seed)
  }
  if (facesMask & 32) {
    pushQuad(out, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, emissive, matType, seed)
  }
}

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

function quadNormal(p0, p1, p2) {
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2]
  const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2]
  return norm3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
}

function pushSmoothTri(out, p0, n0, c0, p1, n1, c1, p2, n2, c2, emissive, matType, seed) {
  pushVert(out, p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], c0, emissive, matType, seed)
  pushVert(out, p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], c1, emissive, matType, seed)
  pushVert(out, p2[0], p2[1], p2[2], n2[0], n2[1], n2[2], c2, emissive, matType, seed)
}

function pushSlopedBox(out, cx, y0, cz, wb, db, wt, dt, h, col, emissive = 0, matType = 0, seed = 0) {
  const x0b = cx - wb * 0.5, x1b = cx + wb * 0.5
  const z0b = cz - db * 0.5, z1b = cz + db * 0.5
  const x0t = cx - wt * 0.5, x1t = cx + wt * 0.5
  const z0t = cz - dt * 0.5, z1t = cz + dt * 0.5
  const y1 = y0 + h

  const B0 = [x0b, y0, z1b], B1 = [x1b, y0, z1b], B2 = [x1b, y0, z0b], B3 = [x0b, y0, z0b]
  const T0 = [x0t, y1, z1t], T1 = [x1t, y1, z1t], T2 = [x1t, y1, z0t], T3 = [x0t, y1, z0t]

  const faces = [
    [T0, T1, T2, T3], // top
    [B3, B2, B1, B0], // bottom
    [B0, B1, T1, T0], // front +Z
    [B2, B3, T3, T2], // back -Z
    [B1, B2, T2, T1], // right +X
    [B3, B0, T0, T3], // left -X
  ]
  for (const [p0, p1, p2, p3] of faces) {
    const n = quadNormal(p0, p1, p2)
    pushQuad(out, p0, p1, p2, p3, n, col, emissive, matType, seed)
  }
}

function pushCylinder(out, cx, cy, cz, rBot, rTop, h, segs, colBot, colTop, emissive = 0, matType = 0, seed = 0, axis = 'y') {
  const halfH = h * 0.5
  const slope = (rBot - rTop) / Math.max(0.001, h)
  const mapPt = (lx, ly, lz) => {
    if (axis === 'z') return [cx + lx, cy - lz, cz + ly]
    if (axis === 'x') return [cx + ly, cy + lz, cz - lx]
    return [cx + lx, cy + ly, cz + lz]
  }
  const mapN = (nx, ny, nz) => {
    if (axis === 'z') return norm3(nx, -nz, ny)
    if (axis === 'x') return norm3(ny, nz, -nx)
    return norm3(nx, ny, nz)
  }

  const cTop = mapPt(0, halfH, 0)
  const cBot = mapPt(0, -halfH, 0)
  const nTop = mapN(0, 1, 0)
  const nBot = mapN(0, -1, 0)

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const c0 = Math.cos(a0), s0 = Math.sin(a0)
    const c1 = Math.cos(a1), s1 = Math.sin(a1)

    const b0 = mapPt(c0 * rBot, -halfH, s0 * rBot)
    const b1 = mapPt(c1 * rBot, -halfH, s1 * rBot)
    const t0 = mapPt(c0 * rTop, halfH, s0 * rTop)
    const t1 = mapPt(c1 * rTop, halfH, s1 * rTop)

    const ns0 = mapN(c0, slope, s0)
    const ns1 = mapN(c1, slope, s1)

    pushSmoothTri(out, b0, ns0, colBot, t0, ns0, colTop, t1, ns1, colTop, emissive, matType, seed)
    pushSmoothTri(out, b0, ns0, colBot, t1, ns1, colTop, b1, ns1, colBot, emissive, matType, seed)

    if (rTop > 0.002) {
      pushSmoothTri(out, cTop, nTop, colTop, t1, nTop, colTop, t0, nTop, colTop, emissive, matType, seed)
    }
    if (rBot > 0.002) {
      pushSmoothTri(out, cBot, nBot, colBot, b0, nBot, colBot, b1, nBot, colBot, emissive, matType, seed)
    }
  }
}

function pushSphereBlob(out, cx, cy, cz, rx, ry, rz, latSegs, lonSegs, colBot, colTop, emissive = 0, matType = 0, seed = 0, jitter = 0) {
  const mixCol = (t) => [
    colBot[0] + (colTop[0] - colBot[0]) * t,
    colBot[1] + (colTop[1] - colBot[1]) * t,
    colBot[2] + (colTop[2] - colBot[2]) * t,
  ]
  const sample = (phi, theta) => {
    const sp = Math.sin(phi), cp = Math.cos(phi)
    const ct = Math.cos(theta), st = Math.sin(theta)
    const j = jitter > 0 ? 1 + (hash2D(seed * 23 + phi * 7.1, theta * 5.3) - 0.5) * jitter : 1
    const p = [cx + sp * ct * rx * j, cy + cp * ry * j, cz + sp * st * rz * j]
    const n = norm3(sp * ct / Math.max(0.05, rx), cp / Math.max(0.05, ry), sp * st / Math.max(0.05, rz))
    const col = mixCol(cp * 0.5 + 0.5)
    return { p, n, col }
  }

  for (let i = 0; i < latSegs; i++) {
    const phi0 = (i / latSegs) * Math.PI
    const phi1 = ((i + 1) / latSegs) * Math.PI
    for (let j = 0; j < lonSegs; j++) {
      const th0 = (j / lonSegs) * Math.PI * 2
      const th1 = ((j + 1) / lonSegs) * Math.PI * 2
      const v00 = sample(phi0, th0)
      const v01 = sample(phi0, th1)
      const v10 = sample(phi1, th0)
      const v11 = sample(phi1, th1)
      if (i > 0) {
        pushSmoothTri(out, v00.p, v00.n, v00.col, v01.p, v01.n, v01.col, v11.p, v11.n, v11.col, emissive, matType, seed)
      }
      if (i < latSegs - 1) {
        pushSmoothTri(out, v00.p, v00.n, v00.col, v11.p, v11.n, v11.col, v10.p, v10.n, v10.col, emissive, matType, seed)
      }
    }
  }
}

export function mergeTileRects(mapData, matchFn) {
  const H = mapData.length
  const W = mapData[0].length
  const used = Array.from({ length: H }, () => new Uint8Array(W))
  const rects = []

  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      if (!matchFn(mapData[z][x]) || used[z][x]) continue
      let w = 1
      while (x + w < W && matchFn(mapData[z][x + w]) && !used[z][x + w]) {
        w++
      }
      let d = 1
      while (z + d < H) {
        let rowOk = true
        for (let k = 0; k < w; k++) {
          if (!matchFn(mapData[z + d][x + k]) || used[z + d][x + k]) {
            rowOk = false
            break
          }
        }
        if (!rowOk) break
        d++
      }
      for (let rz = 0; rz < d; rz++) {
        for (let rx = 0; rx < w; rx++) {
          used[z + rz][x + rx] = 1
        }
      }
      rects.push({ x, z, w, d })
    }
  }
  return rects
}

/**
 * Greedy 2D maximal-rectangle decomposition merging contiguous WALL tiles
 * into unified architectural building footprints.
 */
export function mergeWallRects(mapData) {
  return mergeTileRects(mapData, (t) => t === TILES.WALL)
}

function pushSkyscraper(out, bx, bz, bw, bd, totalH, neonCol, seed, withDetails = true) {
  const cx = bx + bw * 0.5
  const cz = bz + bd * 0.5

  // 1. Ground-floor dark sapphire-obsidian podium (0 .. 1.5 = 6m tall) + cantilevered awning
  const podH = 1.5
  pushBox(out, cx, podH * 0.5, cz, bw * 0.98, podH, bd * 0.98, [0.075, 0.085, 0.145], 0.0, 0, seed, 61)
  pushBox(out, cx, podH + 0.06, cz, bw + 0.10, 0.10, bd + 0.10, neonCol, 0.72, 4.0, seed, 61)

  // Recessed glass shopfront windows on podium walls
  if (withDetails) {
    pushBox(out, cx, 0.74, cz, bw + 0.01, 0.96, Math.max(0.4, bd - 0.7), neonCol, 0.18, 1.0, seed, 16 | 32)
    pushBox(out, cx, 0.74, cz, Math.max(0.4, bw - 0.7), 0.96, bd + 0.01, neonCol, 0.18, 1.0, seed, 4 | 8)
  }

  // 2. Main curtain-wall shaft (1.5 .. mainTop)
  const mainH = Math.max(5.0, totalH * 0.74 - podH)
  const mainMidY = podH + mainH * 0.5
  pushBox(out, cx, mainMidY, cz, bw * 0.92, mainH, bd * 0.92, neonCol, 0.28, 1.0, seed, 61)

  if (withDetails && bw >= 2 && bd >= 2) {
    const colFrame = [0.10, 0.11, 0.15]
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(out, cx + sx * (bw * 0.45), (podH + mainH) * 0.5, cz + sz * (bd * 0.45), 0.26, podH + mainH, 0.26, colFrame, 0, 0, seed, 61)
      }
    }
    for (let ly = 4.2; ly < podH + mainH - 1.0; ly += 4.5) {
      pushBox(out, cx, ly, cz, bw * 0.96, 0.13, bd * 0.96, [0.12, 0.13, 0.18], 0.0, 0, seed, 61)
    }
    if (seed > 0.35) {
      pushBox(out, cx + bw * 0.48, podH + mainH * 0.45, cz + bd * 0.32, 0.11, mainH * 0.52, 0.30, neonCol, 1.35, 4.0, seed)
    }
  }

  // 3. Setback Penthouse Tier
  const mainTop = podH + mainH
  const pentH = Math.max(2.2, totalH - mainTop)
  const pw = bw * 0.68
  const pd = bd * 0.68
  pushBox(out, cx, mainTop + pentH * 0.5, cz, pw, pentH, pd, neonCol, 0.35, 1.0, seed + 0.17, 61)

  const roofY = mainTop + pentH
  pushBox(out, cx, roofY + 0.10, cz, pw + 0.16, 0.18, pd + 0.16, neonCol, 1.15, 4.0, seed)

  if (withDetails) {
    pushBox(out, cx - pw * 0.2, roofY + 0.42, cz + pd * 0.15, 0.65, 0.50, 0.65, [0.14, 0.15, 0.20], 0, 0, seed, 61)
    if (totalH > 14) {
      const spireH = 3.2 + seed * 4.5
      pushCylinder(out, cx, roofY + spireH * 0.5, cz, 0.11, 0.03, spireH, 6, [0.42, 0.48, 0.58], [0.68, 0.74, 0.84], 0, 6.0, seed)
      pushSphereBlob(out, cx, roofY + spireH + 0.14, cz, 0.16, 0.16, 0.16, 3, 6, [1.0, 0.2, 0.2], [1.0, 0.35, 0.3], 1.4, 4.0, seed)
    }
  }
}

function pushTree(out, x, z, h, seed, species = 'auto', smooth = false) {
  const sp = species === 'auto'
    ? (seed < 0.30 ? 'sakura' : seed < 0.62 ? 'willow' : seed < 0.85 ? 'cypress' : 'palm')
    : species

  const barkBot = [0.30, 0.15, 0.10]
  const barkTop = [0.44, 0.24, 0.16]

  if (sp === 'sakura') {
    const trunkH = h * 0.46
    pushCylinder(out, x, trunkH * 0.5, z, 0.125, 0.065, trunkH, 5, barkBot, barkTop, 0, 0, seed)
    pushCylinder(out, x + 0.15, trunkH * 0.88, z - 0.08, 0.05, 0.024, 0.40, 4, barkBot, barkTop, 0, 0, seed, 'x')
    pushCylinder(out, x - 0.13, trunkH * 0.90, z + 0.13, 0.046, 0.022, 0.34, 4, barkBot, barkTop, 0, 0, seed, 'z')
    const baseY = trunkH + h * 0.18
    const r = h * 0.38
    const lat = smooth ? 4 : 3
    const lon = smooth ? 7 : 5
    const deepPink = [0.88, 0.20, 0.52]
    const brightPink = [1.00, 0.52, 0.78]
    const softCream = [1.00, 0.84, 0.92]
    const clusters = [
      [0.00, 0.02, 0.00, 0.76, 0.56, 0.76, deepPink, brightPink],
      [0.54, -0.05, 0.18, 0.58, 0.46, 0.58, deepPink, brightPink],
      [-0.52, -0.04, -0.22, 0.56, 0.45, 0.56, deepPink, softCream],
      [0.14, 0.42, -0.10, 0.58, 0.46, 0.58, brightPink, softCream],
      [-0.20, 0.08, 0.52, 0.52, 0.42, 0.52, deepPink, brightPink],
      [0.34, 0.24, -0.44, 0.50, 0.42, 0.50, brightPink, softCream],
    ]
    for (let i = 0; i < clusters.length; i++) {
      const [ox, oy, oz, sx, sy, sz, c0, c1] = clusters[i]
      pushSphereBlob(out, x + ox * r, baseY + oy * h * 0.42, z + oz * r, r * sx, h * 0.38 * sy, r * sz, lat, lon, c0, c1, 0.09, 5.0, seed + i * 0.07, 0.22)
    }
    return
  }

  if (sp === 'willow') {
    const trunkH = h * 0.50
    pushCylinder(out, x, trunkH * 0.5, z, 0.13, 0.07, trunkH, 5, barkBot, barkTop, 0, 0, seed)
    const r = h * 0.42
    const deepGreen = [0.05, 0.44, 0.22]
    const brightGreen = [0.18, 0.80, 0.42]
    pushSphereBlob(out, x, trunkH + h * 0.26, z, r, h * 0.24, r, 3, 5, deepGreen, brightGreen, 0.06, 5.0, seed, 0.14)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + seed * 3
      const fx = x + Math.cos(a) * r * 0.66
      const fz = z + Math.sin(a) * r * 0.66
      pushCylinder(out, fx, trunkH + h * 0.04, fz, 0.03, 0.09, h * 0.50, 4, [0.08, 0.60, 0.30], brightGreen, 0.07, 5.0, seed + i * 0.1)
    }
    return
  }

  if (sp === 'palm') {
    const segH = h * 0.22
    for (let i = 0; i < 4; i++) {
      const lean = i * 0.065
      pushCylinder(out, x + lean, segH * (i + 0.5), z, 0.085 - i * 0.01, 0.075 - i * 0.01, segH * 1.05, 5, [0.34, 0.22, 0.14], [0.44, 0.29, 0.19], 0, 0, seed)
    }
    const topX = x + 0.20
    const topY = segH * 4.0
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + seed * 2
      const fx = topX + Math.cos(a) * h * 0.22
      const fz = z + Math.sin(a) * h * 0.22
      pushSphereBlob(out, fx, topY - 0.04, fz, h * 0.26, 0.06, 0.12, 2, 4, [0.08, 0.58, 0.24], [0.20, 0.84, 0.38], 0.06, 5.0, seed + i * 0.1)
    }
    return
  }

  // Sculpted Conical Cypress
  const trunkH = h * 0.28
  pushCylinder(out, x, trunkH * 0.5, z, 0.10, 0.055, trunkH, 5, barkBot, barkTop, 0, 0, seed)
  const w = h * 0.28
  const c0 = [0.04, 0.40, 0.22], c1 = [0.12, 0.70, 0.40]
  pushCylinder(out, x, trunkH + h * 0.14, z, w, w * 0.62, h * 0.28, 5, c0, c1, 0.04, 5.0, seed)
  pushCylinder(out, x, trunkH + h * 0.36, z, w * 0.76, w * 0.34, h * 0.28, 5, c0, c1, 0.05, 5.0, seed)
  pushCylinder(out, x, trunkH + h * 0.58, z, w * 0.44, 0.04, h * 0.26, 5, c0, [0.16, 0.78, 0.46], 0.06, 5.0, seed)
}

function pushLotusPad(out, x, z, seed) {
  pushCylinder(out, x, -0.195, z, 0.22, 0.22, 0.022, 7, [0.06, 0.46, 0.22], [0.10, 0.64, 0.32], 0.02, 5.0, seed)
  if (seed > 0.38) {
    pushSphereBlob(out, x, -0.145, z, 0.09, 0.065, 0.09, 3, 6, [0.92, 0.28, 0.58], [1.0, 0.68, 0.84], 0.28, 5.0, seed)
  }
}

function pushRockCluster(out, x, z, scale, seed) {
  pushSphereBlob(out, x, -0.10, z, 0.28 * scale, 0.18 * scale, 0.24 * scale, 3, 6, [0.22, 0.24, 0.26], [0.42, 0.45, 0.48], 0, 0, seed, 0.26)
  pushSphereBlob(out, x + 0.18 * scale, -0.13, z - 0.12 * scale, 0.19 * scale, 0.13 * scale, 0.18 * scale, 3, 5, [0.18, 0.26, 0.20], [0.36, 0.40, 0.42], 0, 0, seed + 0.3, 0.25)
}

function pushRamenKiosk(out, x, z, seed) {
  // Lacquered cedar booth + warm golden-orange glowing interior + vermilion trim & noren curtains
  pushBox(out, x, 0.34, z, 1.35, 0.52, 0.72, [0.38, 0.20, 0.11], 0, 0, seed, 61)
  pushBox(out, x, 0.62, z + 0.06, 1.44, 0.07, 0.84, [0.46, 0.28, 0.16], 0, 0, seed)
  pushBox(out, x, 0.94, z - 0.16, 1.30, 0.64, 0.38, [0.12, 0.10, 0.14], 0, 0, seed)
  pushBox(out, x, 0.92, z + 0.04, 1.12, 0.42, 0.08, [1.0, 0.62, 0.16], 0.92, 4.0, seed)
  for (const sx of [-0.62, 0.62]) {
    pushCylinder(out, x + sx, 0.94, z + 0.32, 0.032, 0.030, 0.68, 5, [0.26, 0.14, 0.08], [0.36, 0.20, 0.12], 0, 0, seed)
  }
  pushSlopedBox(out, x, 1.24, z, 1.56, 1.04, 1.42, 0.82, 0.24, [0.92, 0.14, 0.24], 0.08, 6.0, seed)
  for (let i = -1; i <= 1; i++) {
    pushBox(out, x + i * 0.36, 1.14, z + 0.40, 0.26, 0.22, 0.03, [0.92, 0.14, 0.24], 0.12, 0, seed)
  }
  pushSphereBlob(out, x - 0.56, 1.10, z + 0.42, 0.08, 0.10, 0.08, 3, 5, [1.0, 0.48, 0.12], [1.0, 0.72, 0.26], 1.10, 4.0, seed)
  pushSphereBlob(out, x + 0.56, 1.10, z + 0.42, 0.08, 0.10, 0.08, 3, 5, [1.0, 0.48, 0.12], [1.0, 0.72, 0.26], 1.10, 4.0, seed)
}

function pushCyberTorii(out, x, z, span = 2.8, seed = 0.2) {
  const half = span * 0.5
  const h = 2.95
  const vermilion = [0.92, 0.14, 0.22]
  const darkBase = [0.10, 0.11, 0.16]
  for (const sx of [-half, half]) {
    pushBox(out, x + sx, 0.16, z, 0.30, 0.32, 0.30, darkBase, 0, 6.0, seed)
    pushCylinder(out, x + sx, h * 0.5, z, 0.11, 0.095, h, 7, vermilion, [1.0, 0.22, 0.28], 0.04, 6.0, seed)
  }
  pushSlopedBox(out, x, h - 0.02, z, span + 1.05, 0.34, span + 1.32, 0.40, 0.20, darkBase, 0.04, 6.0, seed)
  pushBox(out, x, h - 0.12, z, span + 0.96, 0.12, 0.32, vermilion, 0.10, 6.0, seed)
  pushBox(out, x, h - 0.54, z, span + 0.42, 0.12, 0.20, vermilion, 0.08, 6.0, seed)
  pushBox(out, x, h + 0.19, z, span + 0.85, 0.05, 0.12, [1.0, 0.76, 0.14], 1.25, 4.0, seed)
  for (const ox of [-0.72, 0, 0.72]) {
    pushSphereBlob(out, x + ox, h - 0.76, z, 0.10, 0.14, 0.10, 3, 5, [1.0, 0.45, 0.14], [1.0, 0.78, 0.28], 1.18, 4.0, seed + ox)
  }
}

function pushBench(out, x, z, alongX = true, seed = 0.2) {
  const len = 0.72, wid = 0.26
  const sx = alongX ? len : wid, sz = alongX ? wid : len
  pushBox(out, x, 0.18, z, sx, 0.04, sz, [0.36, 0.22, 0.12], 0, 0, seed)
  pushBox(out, x - (alongX ? 0.28 : 0), 0.11, z - (alongX ? 0 : 0.28), 0.06, 0.12, 0.06, [0.12, 0.14, 0.18], 0, 6.0, seed)
  pushBox(out, x + (alongX ? 0.28 : 0), 0.11, z + (alongX ? 0 : 0.28), 0.06, 0.12, 0.06, [0.12, 0.14, 0.18], 0, 6.0, seed)
}

function pushStreetLampAndSignal(out, x, z, armDirX, armDirZ, isSignal, seed) {
  const poleH = 2.45
  pushSlopedBox(out, x, 0.08, z, 0.09, 0.09, 0.06, 0.06, poleH - 0.08, [0.16, 0.18, 0.24], 0, 6.0, seed)
  pushBox(out, x + armDirX * 0.40, poleH, z + armDirZ * 0.40, armDirX ? 0.84 : 0.05, 0.05, armDirZ ? 0.84 : 0.05, [0.24, 0.27, 0.34], 0, 6.0, seed)
  const lampCol = isSignal ? [0.10, 0.92, 0.62] : [0.98, 0.92, 0.78]
  pushBox(out, x + armDirX * 0.78, poleH - 0.04, z + armDirZ * 0.78, 0.20, 0.06, 0.14, [0.14, 0.16, 0.22], 0, 6.0, seed)
  pushBox(out, x + armDirX * 0.78, poleH - 0.08, z + armDirZ * 0.78, 0.16, 0.03, 0.11, lampCol, 1.35, 4.0, seed)
  if (isSignal) {
    pushBox(out, x + armDirX * 0.52, poleH - 0.18, z + armDirZ * 0.52, 0.12, 0.24, 0.12, [0.08, 0.09, 0.12])
    pushBox(out, x + armDirX * 0.52, poleH - 0.24, z + armDirZ * 0.52, 0.14, 0.06, 0.14, [1.0, 0.22, 0.22], 1.25, 4.0, seed)
  }
}

/**
 * Build entire real-world scale 96x72 Cyberpunk Megacity + Skybridges +
 * Elevated Maglev Viaduct + Trees + 280m Horizon Mega-Arcologies.
 */
export function buildCityWorldMesh(mapData) {
  const out = []
  const H = mapData.length
  const W = mapData[0].length

  // 1a. Merged Ground, Roads, Sidewalks, Grass Beds & Water Surfaces (dramatically lowers triangle count)
  for (const r of mergeTileRects(mapData, (t) => t === TILES.ROAD || t === TILES.CROSSWALK)) {
    pushQuad(out, [r.x, 0, r.z + r.d], [r.x + r.w, 0, r.z + r.d], [r.x + r.w, 0, r.z], [r.x, 0, r.z], [0, 1, 0], [0.068, 0.075, 0.098], 0, 2.0, 0.2)
  }
  for (const r of mergeTileRects(mapData, (t) => t === TILES.WALK || t === TILES.PLAZA)) {
    pushBox(out, r.x + r.w * 0.5, 0.04, r.z + r.d * 0.5, r.w, 0.08, r.d, [0.34, 0.33, 0.37], 0, 0, 0.1, 61)
  }
  for (const r of mergeTileRects(mapData, (t) => t === TILES.GRASS)) {
    pushBox(out, r.x + r.w * 0.5, 0.03, r.z + r.d * 0.5, r.w, 0.06, r.d, [0.04, 0.20, 0.11], 0, 0, 0.3, 1)
  }
  for (const r of mergeTileRects(mapData, (t) => t === TILES.SAND)) {
    pushBox(out, r.x + r.w * 0.5, 0.025, r.z + r.d * 0.5, r.w, 0.05, r.d, [0.78, 0.64, 0.38], 0, 0, 0.15, 1)
  }
  for (const r of mergeTileRects(mapData, (t) => t === TILES.JUNGLE)) {
    pushBox(out, r.x + r.w * 0.5, 0.05, r.z + r.d * 0.5, r.w, 0.10, r.d, [0.03, 0.15, 0.06], 0, 0, 0.3, 1)
  }
  for (const r of mergeTileRects(mapData, (t) => t === TILES.WATER)) {
    pushQuad(out, [r.x, -0.22, r.z + r.d], [r.x + r.w, -0.22, r.z + r.d], [r.x + r.w, -0.22, r.z], [r.x, -0.22, r.z], [0, 1, 0], [0.02, 0.16, 0.28], 0, 3.0, 0.4)
  }

  // 1b. Sparse Road Lines, Crosswalks, Streetlights, Trees, Lotus Pads & Boss Gateways
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const t = mapData[z][x]
      const cx = x + 0.5
      const cz = z + 0.5
      const seed = hash2D(x, z)

      if (t === TILES.ROAD) {
        const isHCenter = mapData[z - 1]?.[x] === TILES.ROAD && mapData[z + 1]?.[x] === TILES.ROAD
        const isVCenter = mapData[z]?.[x - 1] === TILES.ROAD && mapData[z]?.[x + 1] === TILES.ROAD
        if (isHCenter && !isVCenter && x % 2 === 0) {
          pushBox(out, cx, 0.006, cz, 0.50, 0.006, 0.06, [0.84, 0.72, 0.28], 0.04, 0, seed, 1)
        } else if (isVCenter && !isHCenter && z % 2 === 0) {
          pushBox(out, cx, 0.006, cz, 0.06, 0.006, 0.50, [0.84, 0.72, 0.28], 0.04, 0, seed, 1)
        }
      } else if (t === TILES.CROSSWALK) {
        for (let s = 0; s < 3; s++) {
          pushBox(out, cx, 0.006, z + 0.2 + s * 0.3, 0.74, 0.006, 0.12, [0.86, 0.88, 0.90], 0.03, 0, seed, 1)
        }
      } else if (t === TILES.WALK) {
        const rN = mapData[z - 1]?.[x] === TILES.ROAD
        const rS = mapData[z + 1]?.[x] === TILES.ROAD
        const rW = mapData[z]?.[x - 1] === TILES.ROAD
        const rE = mapData[z]?.[x + 1] === TILES.ROAD
        const isCorner = (rN || rS) && (rW || rE)
        if (isCorner || ((rN || rS) && x % 12 === 0) || ((rW || rE) && z % 12 === 0)) {
          const ax = rE ? 1 : rW ? -1 : 0
          const az = rS ? 1 : rN ? -1 : 0
          pushStreetLampAndSignal(out, cx, cz, ax, az, isCorner, seed)
        }
      } else if (t === TILES.GRASS) {
        if (seed > 0.87 && x > 1 && z > 1) {
          pushTree(out, cx, cz, 1.55 + seed * 1.45, seed, x >= 76 ? 'palm' : 'auto')
        }
      } else if (t === TILES.JUNGLE) {
        if (seed > 0.5) {
          pushTree(out, cx, cz, 2.3 + seed * 1.9, seed, 'auto')
        }
      } else if (t === TILES.SAND) {
        if (seed > 0.93) {
          pushTree(out, cx, cz, 2.4 + seed, seed, 'palm')
        }
      } else if (t === TILES.WATER) {
        if (x < 80 && seed > 0.52) {
          pushLotusPad(out, cx + (seed - 0.6) * 0.3, cz - (seed - 0.5) * 0.3, seed)
        }
      } else if (t === TILES.BOSS_PAD) {
        pushBox(out, cx, 0.12, cz, 1.45, 0.24, 1.45, [0.22, 0.08, 0.28], 0.2, 2.0, seed)
        pushBox(out, cx, 0.25, cz, 1.05, 0.04, 1.05, [0.93, 0.28, 0.60], 1.2, 4.0, seed)
        for (const [ox, oz] of [[-0.65, -0.65], [0.65, -0.65], [0.65, 0.65], [-0.65, 0.65]]) {
          pushBox(out, cx + ox, 2.0, cz + oz, 0.22, 4.0, 0.22, [0.14, 0.11, 0.26], 0.05, 0, seed)
          pushBox(out, cx + ox, 4.1, cz + oz, 0.30, 0.32, 0.30, [0.98, 0.80, 0.08], 1.35, 4.0, seed)
        }
      }
    }
  }

  // 2. Merged Multi-Tier Skyscrapers (9 to 36 units = 36m to 144m tall!)
  const wallRects = mergeWallRects(mapData)
  for (const r of wallRects) {
    const seed = hash2D(r.x, r.z)
    const areaFactor = Math.min(1.0, (r.w * r.d) / 28)
    const totalH = 10.5 + areaFactor * 16.0 + seed * 10.5
    const neonCol = NEON_PALETTE[Math.floor(seed * 19) % NEON_PALETTE.length]
    pushSkyscraper(out, r.x, r.z, r.w, r.d, totalH, neonCol, seed, true)
  }

  // 3. 6 Overhanging 3D Skybridges spanning boulevards (y = 5.4 .. 8.2 = 21m..33m overhead)
  const skybridges = [
    { cx: 16.5, y: 5.8, cz: 9.5,  w: 2.2, h: 1.15, d: 5.2, col: NEON_PALETTE[0] },
    { cx: 33.5, y: 6.8, cz: 9.5,  w: 2.4, h: 1.2,  d: 5.2, col: NEON_PALETTE[1] },
    { cx: 9.5,  y: 5.4, cz: 31.5, w: 5.2, h: 1.1,  d: 2.0, col: NEON_PALETTE[2] },
    { cx: 25.5, y: 7.4, cz: 30.5, w: 5.2, h: 1.25, d: 2.2, col: NEON_PALETTE[3] },
    { cx: 34.5, y: 6.2, cz: 37.5, w: 2.3, h: 1.2,  d: 5.4, col: NEON_PALETTE[0] },
    { cx: 9.5,  y: 6.0, cz: 45.5, w: 5.2, h: 1.15, d: 2.1, col: NEON_PALETTE[4] },
  ]
  for (const sb of skybridges) {
    // Sleek dark steel frame + glass corridor skybridge with subtle architectural edge strip
    pushBox(out, sb.cx, sb.y - sb.h * 0.42, sb.cz, sb.w + 0.08, 0.18, sb.d + 0.08, [0.10, 0.12, 0.17], 0, 6.0, 0.42)
    pushBox(out, sb.cx, sb.y + sb.h * 0.44, sb.cz, sb.w + 0.08, 0.14, sb.d + 0.08, [0.10, 0.12, 0.17], 0, 6.0, 0.42)
    pushBox(out, sb.cx, sb.y, sb.cz, sb.w * 0.92, sb.h * 0.72, sb.d * 0.96, [0.16, 0.22, 0.30], 0.12, 1.0, 0.42)
    pushBox(out, sb.cx, sb.y - sb.h * 0.42, sb.cz, sb.w + 0.11, 0.05, sb.d + 0.11, sb.col, 0.75, 4.0, 0.42)
  }

  // 4. Elevated 3D Maglev Monorail Viaduct (y = 6.0 = 24m overhead)
  const monoY = 6.0
  // East-West Viaduct along z = 23.5
  pushBox(out, 47, monoY, 23.5, 92, 0.38, 1.1, [0.12, 0.14, 0.24], 0.05, 0, 0.2)
  pushBox(out, 47, monoY + 0.22, 23.5, 92, 0.08, 0.22, [0.02, 0.85, 0.98], 1.1, 4.0, 0.2, 1)
  for (let px = 4; px <= 82; px += 9) {
    pushBox(out, px, monoY * 0.5, 23.5, 0.42, monoY, 0.42, [0.15, 0.17, 0.28], 0.04, 0, 0.2, 61)
    pushBox(out, px, monoY - 0.35, 23.5, 0.65, 0.18, 1.15, [0.02, 0.78, 0.95], 0.7, 4.0, 0.2)
  }
  // North-South Viaduct along x = 43.5
  pushBox(out, 43.5, monoY + 0.75, 36, 1.1, 0.38, 68, [0.12, 0.14, 0.24], 0.05, 0, 0.3)
  pushBox(out, 43.5, monoY + 0.97, 36, 0.22, 0.08, 68, [0.93, 0.28, 0.60], 1.1, 4.0, 0.3, 1)
  for (let pz = 4; pz <= 68; pz += 9) {
    if (Math.abs(pz - 23.5) < 2) continue
    pushBox(out, 43.5, (monoY + 0.75) * 0.5, pz, 0.42, monoY + 0.75, 0.42, [0.15, 0.17, 0.28], 0.04, 0, 0.3, 61)
  }

  // 5. Harbor Seawall & Cranes along x = 83..85
  pushBox(out, 83.8, 0.05, 52, 0.45, 0.55, 104, [0.14, 0.16, 0.24], 0, 0, 0.1, 61)
  for (const cz of [14, 30, 46, 62]) {
    pushBox(out, 83.5, 4.5, cz, 0.35, 9.0, 0.35, [0.98, 0.45, 0.09], 0.05, 0, 0.4, 61)
    pushBox(out, 85.2, 8.8, cz, 3.8, 0.32, 0.32, [0.98, 0.45, 0.09], 0.1, 0, 0.4)
    pushBox(out, 86.9, 8.9, cz, 0.35, 0.35, 0.35, [1.0, 0.25, 0.25], 1.3, 4.0, 0.4)
  }

  // 5b. Hand-crafted Lush Nature Groves, Koi Bridges, & Fishing Pier Lanterns
  const downtownSakura = [
    [11.4, 13.5, 2.3], [11.4, 15.6, 2.5], [16.5, 11.6, 2.6],
    [19.2, 11.6, 2.4], [22.2, 12.4, 2.7], [22.3, 16.5, 2.4],
  ]
  for (let i = 0; i < downtownSakura.length; i++) {
    const [sx, sz, sh] = downtownSakura[i]
    pushCylinder(out, sx, 0.095, sz, 0.42, 0.42, 0.07, 8, [0.22, 0.23, 0.26], [0.28, 0.29, 0.32], 0, 0, 0.1)
    pushTree(out, sx, sz, sh, 0.2 + i * 0.11, 'sakura', true)
  }

  // Harbor coastal palms
  for (const [px, pz, ph] of [[81.4, 18.5, 2.8], [81.4, 25.8, 2.6], [81.4, 33.2, 2.9], [81.4, 41.0, 2.7]]) {
    pushTree(out, px, pz, ph, 0.9, 'palm')
  }

  // Street Ramen Kiosks, Cyber-Torii Festival Arches, Plaza Medallion & Planters
  pushRamenKiosk(out, 13.2, 12.1, 0.15)
  pushRamenKiosk(out, 18.6, 12.1, 0.45)
  pushRamenKiosk(out, 50.8, 14.0, 0.75)
  pushCyberTorii(out, 16.0, 12.6, 2.8, 0.2)
  pushCyberTorii(out, 52.5, 14.2, 2.8, 0.5)

  // Flush Octagonal Downtown Plaza Medallion with Concentric Neon Rings
  pushCylinder(out, 16.0, 0.084, 15.0, 1.15, 1.15, 0.014, 8, [0.06, 0.07, 0.13], [0.09, 0.10, 0.17], 0.04, 6.0, 0.1)
  pushCylinder(out, 16.0, 0.092, 15.0, 0.94, 0.94, 0.008, 12, [0.04, 0.90, 1.00], [0.04, 0.90, 1.00], 0.85, 4.0, 0.2)
  pushCylinder(out, 16.0, 0.095, 15.0, 0.86, 0.86, 0.009, 12, [0.07, 0.08, 0.14], [0.09, 0.11, 0.18], 0.02, 6.0, 0.2)
  pushCylinder(out, 16.0, 0.100, 15.0, 0.50, 0.50, 0.008, 8, [1.00, 0.76, 0.14], [1.00, 0.76, 0.14], 0.90, 4.0, 0.3)
  pushCylinder(out, 16.0, 0.103, 15.0, 0.42, 0.42, 0.009, 8, [0.08, 0.09, 0.16], [0.10, 0.12, 0.20], 0.02, 6.0, 0.3)
  // Flanking Plaza Planters with Emerald Shrubs
  for (const px of [13.8, 18.2]) {
    pushBox(out, px, 0.18, 13.6, 0.62, 0.20, 0.46, [0.16, 0.18, 0.24], 0, 6.0, 0.2)
    pushSphereBlob(out, px, 0.36, 13.6, 0.24, 0.18, 0.18, 3, 5, [0.05, 0.46, 0.22], [0.16, 0.82, 0.38], 0.08, 5.0, px * 0.1, 0.18)
  }
  pushBench(out, 17.6, 15.2, false, 0.2)
  pushBench(out, 18.8, 17.5, true, 0.3)
  pushBench(out, 49.5, 16.4, true, 0.4)
  pushBench(out, 56.8, 15.6, false, 0.5)

  // Downtown Lotus Basin timber pier, cylindrical pilings, natural river stones & far-corner stone lantern
  pushBox(out, 15.4, 0.08, 18.0, 0.84, 0.10, 0.80, [0.36, 0.23, 0.13], 0, 0, 0.3)
  pushCylinder(out, 15.04, -0.04, 17.66, 0.055, 0.055, 0.34, 6, [0.22, 0.14, 0.09], [0.30, 0.19, 0.12], 0, 0, 0.3)
  pushCylinder(out, 15.04, -0.04, 18.34, 0.055, 0.055, 0.34, 6, [0.22, 0.14, 0.09], [0.30, 0.19, 0.12], 0, 0, 0.3)
  pushCylinder(out, 12.25, 0.38, 19.55, 0.065, 0.050, 0.72, 6, [0.24, 0.25, 0.28], [0.32, 0.34, 0.38], 0, 0, 0.3)
  pushSlopedBox(out, 12.25, 0.72, 19.55, 0.22, 0.22, 0.16, 0.16, 0.20, [1.0, 0.76, 0.32], 1.15, 4.0, 0.3)
  for (const [rx, rz, rs] of [[12.2, 17.2, 1.15], [13.5, 19.8, 1.25], [15.4, 19.7, 1.0], [53.3, 17.3, 1.3], [57.6, 20.4, 1.25], [56.8, 17.2, 1.05]]) {
    pushRockCluster(out, rx, rz, rs, (rx + rz) * 0.03)
  }

  // Neon Park Koi Bridge arching across Park Koi Pond (x=55, z=17..20)
  for (let i = 0; i < 6; i++) {
    const tz = 16.8 + i * 0.68
    const archY = 0.16 + Math.sin((i / 5) * Math.PI) * 0.38
    pushBox(out, 55.2, archY, tz, 1.15, 0.12, 0.74, [0.76, 0.18, 0.16], 0.06, 0, 0.4)
    pushBox(out, 54.68, archY + 0.32, tz, 0.08, 0.52, 0.08, [0.92, 0.24, 0.20], 0.08, 0, 0.4)
    pushBox(out, 55.72, archY + 0.32, tz, 0.08, 0.52, 0.08, [0.92, 0.24, 0.20], 0.08, 0, 0.4)
  }
  // Pier warm lanterns at Harbor piers
  for (const [lx, lz] of [[83.4, 23.0], [83.4, 37.0]]) {
    pushBox(out, lx, 0.7, lz, 0.09, 1.3, 0.09, [0.22, 0.16, 0.14], 0, 0, 0.5)
    pushBox(out, lx, 1.42, lz, 0.24, 0.30, 0.24, [1.0, 0.80, 0.28], 1.3, 4.0, 0.5)
  }

  // 6. Colossal Horizon Mega-Arcologies ringing the exterior (28m..72m = 112m..288m tall!)
  const horizonRing = [
    // North horizon
    [-10, -18, 12, 10, 44], [8, -22, 14, 12, 58], [28, -19, 13, 11, 48], [46, -24, 16, 13, 72], [68, -20, 14, 11, 52],
    // West horizon
    [-18, 4, 11, 14, 46], [-20, 24, 12, 16, 64], [-18, 44, 11, 14, 50], [-16, 62, 11, 12, 42],
    // South horizon
    [4, 78, 14, 11, 48], [24, 80, 15, 12, 62], [44, 79, 16, 13, 68], [66, 78, 14, 11, 46],
    // East across the cyber harbor
    [104, 4, 13, 14, 54], [106, 26, 15, 16, 70], [104, 48, 14, 15, 58], [102, 68, 12, 12, 44],
  ]
  for (let i = 0; i < horizonRing.length; i++) {
    const [hx, hz, hw, hd, hh] = horizonRing[i]
    const col = NEON_PALETTE[i % NEON_PALETTE.length]
    pushSkyscraper(out, hx, hz, hw, hd, hh, col, (i + 1) * 0.17, false)
  }

  return new Float32Array(out)
}

/**
 * Sleek 8.5-unit futuristic Maglev Bullet Train for elevated monorail viaducts.
 */
export function buildTrainMesh() {
  const out = []
  pushSlopedBox(out, 0, 0.12, 0, 8.2, 0.78, 7.6, 0.68, 0.62, [0.18, 0.22, 0.32], 0.0, 6.0, 0.2)
  pushBox(out, 0, 0.48, 0, 7.2, 0.20, 0.70, [0.06, 0.86, 0.98], 0.95, 4.0, 0.2)
  pushSlopedBox(out, 4.10, 0.18, 0, 0.55, 0.68, 0.22, 0.54, 0.32, [0.95, 0.96, 1.0], 1.15, 4.0, 0.2)
  pushBox(out, -4.16, 0.34, 0, 0.12, 0.14, 0.58, [1.0, 0.18, 0.28], 1.25, 4.0, 0.2)
  return new Float32Array(out)
}

/**
 * Octagonal flat ground contact shadow disc (radius 0.5 at Y=0).
 */
export function buildShadowDisc() {
  const out = []
  const n = 10
  const col = [0.015, 0.015, 0.03]
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2
    const a1 = ((i + 1) / n) * Math.PI * 2
    const p0 = [0, 0, 0]
    const p1 = [Math.cos(a1) * 0.5, 0, Math.sin(a1) * 0.5]
    const p2 = [Math.cos(a0) * 0.5, 0, Math.sin(a0) * 0.5]
    pushVert(out, p0[0], p0[1], p0[2], 0, 1, 0, col, 0, 0, 0)
    pushVert(out, p1[0], p1[1], p1[2], 0, 1, 0, col, 0, 0, 0)
    pushVert(out, p2[0], p2[1], p2[2], 0, 1, 0, col, 0, 0, 0)
  }
  return new Float32Array(out)
}

export function buildInstancedGrass(mapData) {
  const instances = []
  const H = mapData.length
  const W = mapData[0].length

  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const groundTile = mapData[z][x]
      if (groundTile !== TILES.GRASS && groundTile !== TILES.JUNGLE) continue
      const bladeCount = groundTile === TILES.JUNGLE ? 10 : 6
      for (let i = 0; i < bladeCount; i++) {
        const rx = hash2D(x * 13 + i, z * 7)
        const rz = hash2D(x * 5, z * 17 + i)
        const px = x + 0.1 + rx * 0.8
        const pz = z + 0.1 + rz * 0.8
        const bh = 0.22 + hash2D(x + i, z + i) * 0.28
        const colorSeed = hash2D(x * 3 + i, z * 9 + i)
        instances.push(px, pz, bh, colorSeed)
      }
    }
  }
  return new Float32Array(instances)
}

/**
 * Real-World Metric Scale Vehicles (1 unit = 4m: standard car ~1.15 long x 0.50 wide x 0.36 tall).
 */
export function buildVehicleMesh(vehicleKey) {
  const out = []

  if (vehicleKey === 'car_bike') {
    const bodyCol = [0.98, 0.14, 0.54]
    const glowCol = [0.04, 0.90, 1.00]
    pushCylinder(out, -0.21, 0.105, 0, 0.105, 0.105, 0.085, 10, [0.05, 0.055, 0.07], [0.07, 0.075, 0.09], 0, 0, 0.1, 'z')
    pushCylinder(out, 0.22, 0.105, 0, 0.105, 0.105, 0.075, 10, [0.05, 0.055, 0.07], [0.07, 0.075, 0.09], 0, 0, 0.1, 'z')
    pushCylinder(out, -0.21, 0.105, 0, 0.058, 0.058, 0.092, 8, [0.55, 0.60, 0.68], [0.75, 0.80, 0.88], 0, 6.0, 0.1, 'z')
    pushCylinder(out, 0.22, 0.105, 0, 0.058, 0.058, 0.082, 8, [0.55, 0.60, 0.68], [0.75, 0.80, 0.88], 0, 6.0, 0.1, 'z')
    pushSlopedBox(out, 0, 0.11, 0, 0.56, 0.14, 0.44, 0.11, 0.13, bodyCol, 0.03, 6.0, 0.2)
    pushSlopedBox(out, 0.11, 0.22, 0, 0.22, 0.13, 0.10, 0.09, 0.09, [0.14, 0.22, 0.34], 0.04, 1.0, 0.2)
    pushBox(out, 0.28, 0.19, 0, 0.05, 0.05, 0.09, [1.0, 0.96, 0.72], 1.25, 4.0)
    pushBox(out, -0.28, 0.20, 0, 0.04, 0.05, 0.09, glowCol, 1.15, 4.0)
    return new Float32Array(out)
  }

  if (vehicleKey === 'spinner') {
    const bodyCol = [0.16, 0.20, 0.30]
    const neonCol = [0.04, 0.84, 0.98]
    pushSlopedBox(out, 0, 0.13, 0, 1.38, 0.64, 1.20, 0.56, 0.20, bodyCol, 0.02, 6.0, 0.2)
    pushSlopedBox(out, 0.03, 0.32, 0, 0.72, 0.46, 0.46, 0.34, 0.16, [0.10, 0.18, 0.30], 0.04, 1.0, 0.3)
    for (const sz of [-0.35, 0.35]) {
      pushCylinder(out, -0.06, 0.20, sz, 0.09, 0.09, 0.84, 8, [0.14, 0.16, 0.22], [0.22, 0.24, 0.30], 0, 6.0, 0.2, 'x')
      pushBox(out, -0.50, 0.20, sz, 0.08, 0.10, 0.12, neonCol, 1.35, 4.0)
      pushBox(out, 0.38, 0.20, sz, 0.08, 0.08, 0.12, [1.0, 0.94, 0.65], 1.2, 4.0)
    }
    return new Float32Array(out)
  }

  const presets = {
    car_cruiser:  { col: [0.06, 0.52, 0.96], trim: [0.58, 0.68, 0.82], len: 1.16, wid: 0.50, cabH: 0.16 },
    car_muscle:   { col: [0.98, 0.28, 0.08], trim: [1.00, 0.78, 0.14], len: 1.24, wid: 0.53, cabH: 0.15 },
    car_enforcer: { col: [0.08, 0.10, 0.18], trim: [0.92, 0.96, 1.00], len: 1.20, wid: 0.52, cabH: 0.17 },
    car_truck:    { col: [0.16, 0.42, 0.56], trim: [0.08, 0.86, 0.58], len: 1.82, wid: 0.64, cabH: 0.32 },
  }
  const p = presets[vehicleKey] || presets.car_cruiser
  const hl = p.len * 0.5
  const hw = p.wid * 0.5

  // Real Cylindrical Tires + Chrome Alloy Rims
  for (const wx of [-hl * 0.58, hl * 0.58]) {
    for (const wz of [-hw - 0.015, hw + 0.015]) {
      pushCylinder(out, wx, 0.095, wz, 0.095, 0.095, 0.075, 10, [0.05, 0.05, 0.065], [0.07, 0.075, 0.09], 0, 0, 0.1, 'z')
      pushCylinder(out, wx, 0.095, wz, 0.055, 0.055, 0.082, 8, [0.55, 0.60, 0.68], [0.78, 0.82, 0.90], 0, 6.0, 0.1, 'z')
    }
  }

  // Sculpted Clearcoat Body + Sloped Aerodynamic Glass Cabin
  pushSlopedBox(out, 0, 0.095, 0, p.len, p.wid, p.len * 0.94, p.wid * 0.92, 0.17, p.col, 0.02, 6.0, 0.25)
  pushBox(out, 0.08, 0.268, 0, p.len * 0.66, 0.016, p.wid * 0.24, p.trim, 0.05, 6.0, 0.3)
  const cabX = vehicleKey === 'car_truck' ? 0.36 : -0.06
  const cabLen = vehicleKey === 'car_truck' ? 0.54 : p.len * 0.50
  pushSlopedBox(out, cabX, 0.26, 0, cabLen, p.wid * 0.80, cabLen * 0.66, p.wid * 0.64, p.cabH, [0.10, 0.16, 0.26], 0.05, 1.0, 0.4)

  if (vehicleKey === 'car_truck') {
    pushSlopedBox(out, -0.36, 0.26, 0, 0.98, p.wid * 0.94, 0.95, p.wid * 0.92, 0.42, [0.20, 0.23, 0.28], 0.0, 0, 0.2)
  } else {
    pushBox(out, -hl + 0.08, 0.31, 0, 0.09, 0.025, p.wid * 0.90, p.trim, 0.10, 6.0, 0.3)
  }

  for (const lz of [-hw * 0.62, hw * 0.62]) {
    pushBox(out, hl + 0.01, 0.17, lz, 0.03, 0.06, 0.10, [1.0, 0.95, 0.74], 1.35, 4.0)
  }
  pushBox(out, -hl - 0.01, 0.18, 0, 0.03, 0.05, p.wid * 0.80, [1.0, 0.16, 0.22], 1.25, 4.0)

  if (vehicleKey === 'car_enforcer') {
    pushBox(out, cabX, 0.27 + p.cabH + 0.025, -0.09, 0.09, 0.05, 0.16, [0.98, 0.15, 0.22], 1.45, 4.0)
    pushBox(out, cabX, 0.27 + p.cabH + 0.025, 0.09, 0.09, 0.05, 0.16, [0.18, 0.52, 1.0], 1.45, 4.0)
  }

  return new Float32Array(out)
}

/**
 * Real-World Scale Humans (0.48 units = 1.9m) & Architectural Landmarks (2.4..5.2 units).
 */
export function buildPropMesh(propType) {
  const out = []
  if (propType === 'runner' || propType === 'npc' || propType === 'boss') {
    const coatCol = propType === 'boss' ? [0.84, 0.14, 0.24]
      : propType === 'npc' ? [0.22, 0.18, 0.42]
      : [0.10, 0.13, 0.24]
    const visorCol = propType === 'boss' ? [1.00, 0.78, 0.12]
      : propType === 'npc' ? [0.98, 0.28, 0.64]
      : [0.04, 0.90, 1.00]

    // Athletic tapered boots/trousers
    pushCylinder(out, 0, 0.095, -0.045, 0.036, 0.030, 0.19, 6, [0.05, 0.06, 0.09], [0.09, 0.10, 0.14], 0, 0)
    pushCylinder(out, 0, 0.095, 0.045, 0.036, 0.030, 0.19, 6, [0.05, 0.06, 0.09], [0.09, 0.10, 0.14], 0, 0)
    // Tapered techwear jacket + shoulder pads + subtle vertical neon lapel piping (no clunky collar pillow)
    pushSlopedBox(out, 0, 0.18, 0, 0.13, 0.18, 0.115, 0.155, 0.20, coatCol, 0.02, 6.0)
    pushBox(out, 0, 0.372, 0, 0.105, 0.022, 0.125, [0.11, 0.13, 0.19], 0, 6.0)
    pushBox(out, 0.062, 0.28, -0.042, 0.012, 0.15, 0.014, visorCol, 0.95, 4.0)
    pushBox(out, 0.062, 0.28,  0.042, 0.012, 0.15, 0.014, visorCol, 0.95, 4.0)
    pushBox(out, -0.064, 0.30, 0, 0.014, 0.13, 0.024, visorCol, 0.95, 4.0)
    pushSphereBlob(out, 0, 0.365, -0.095, 0.038, 0.026, 0.044, 3, 5, [0.14, 0.16, 0.22], [0.18, 0.20, 0.28], 0, 6.0)
    pushSphereBlob(out, 0, 0.365,  0.095, 0.038, 0.026, 0.044, 3, 5, [0.14, 0.16, 0.22], [0.18, 0.20, 0.28], 0, 6.0)
    pushCylinder(out, 0, 0.275, -0.102, 0.030, 0.025, 0.16, 6, coatCol, coatCol, 0, 6.0)
    pushCylinder(out, 0, 0.275, 0.102, 0.030, 0.025, 0.16, 6, coatCol, coatCol, 0, 6.0)
    // Head, styled hair crown & slim wraparound visor
    pushSphereBlob(out, 0, 0.442, 0, 0.058, 0.058, 0.058, 4, 7, [0.76, 0.64, 0.56], [0.88, 0.78, 0.70], 0, 0)
    pushSphereBlob(out, -0.012, 0.468, 0, 0.064, 0.046, 0.064, 3, 7, [0.06, 0.07, 0.12], [0.12, 0.14, 0.22], 0, 6.0)
    pushBox(out, 0.052, 0.444, 0, 0.024, 0.022, 0.096, visorCol, 1.25, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'quest_marker') {
    // Refined holographic spinning diamond crystal for Mission Giver markers
    pushCylinder(out, 0, 0.040, 0, 0.062, 0.003, 0.080, 4, [0.85, 0.92, 1.0], [1.0, 1.0, 1.0], 1.25, 4.0)
    pushCylinder(out, 0, -0.040, 0, 0.003, 0.062, 0.080, 4, [1.0, 1.0, 1.0], [0.85, 0.92, 1.0], 1.25, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'medibay') {
    // Sleek pearl-white & turquoise cylindrical glass medical pavilion
    pushCylinder(out, 0, 0.11, 0, 1.18, 1.12, 0.22, 10, [0.09, 0.12, 0.18], [0.14, 0.18, 0.26], 0.04, 6.0)
    pushCylinder(out, 0, 0.24, 0, 1.06, 1.06, 0.04, 10, [0.06, 0.88, 0.66], [0.18, 0.96, 0.78], 0.85, 4.0)
    pushCylinder(out, 0, 1.25, 0, 0.86, 0.86, 1.98, 10, [0.08, 0.22, 0.28], [0.14, 0.34, 0.42], 0.18, 1.0, 0.3)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25
      pushCylinder(out, Math.cos(a) * 0.94, 1.25, Math.sin(a) * 0.94, 0.075, 0.065, 2.02, 6, [0.78, 0.84, 0.92], [0.94, 0.97, 1.0], 0, 6.0)
    }
    pushCylinder(out, 0, 2.34, 0, 1.12, 0.94, 0.18, 10, [0.86, 0.90, 0.96], [0.96, 0.98, 1.0], 0.04, 6.0)
    pushCylinder(out, 0, 2.46, 0, 0.98, 0.98, 0.05, 10, [0.06, 0.92, 0.64], [0.12, 0.98, 0.72], 1.10, 4.0)
    // Floating emerald holographic cross
    pushBox(out, 0, 2.98, 0, 0.22, 0.82, 0.20, [0.08, 0.95, 0.62], 1.25, 4.0)
    pushBox(out, 0, 2.98, 0, 0.82, 0.22, 0.20, [0.08, 0.95, 0.62], 1.25, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'fusion') {
    // Hexagonal reactor pedestal + helical pylons + floating core crystal + neon containment halo
    pushCylinder(out, 0, 0.14, 0, 1.25, 1.15, 0.28, 6, [0.09, 0.07, 0.18], [0.15, 0.12, 0.28], 0.08, 6.0)
    pushCylinder(out, 0, 0.30, 0, 0.88, 0.88, 0.06, 6, [0.58, 0.34, 1.0], [0.06, 0.88, 1.0], 1.05, 4.0)
    for (const [ox, col] of [[-0.86, [1.0, 0.20, 0.62]], [0.86, [0.04, 0.88, 1.0]]]) {
      pushSlopedBox(out, ox, 0.32, 0, 0.24, 0.24, 0.16, 0.16, 4.2, col, 0.82, 4.0)
    }
    pushBox(out, 0, 2.55, 0, 1.85, 0.10, 0.26, [0.64, 0.34, 1.0], 1.12, 4.0)
    pushBox(out, 0, 4.60, 0, 2.05, 0.22, 0.36, [0.55, 0.36, 0.96], 1.15, 4.0)
    pushCylinder(out, 0, 2.86, 0, 0.38, 0.02, 0.42, 4, [1.0, 0.32, 0.72], [0.16, 0.92, 1.0], 1.35, 4.0)
    pushCylinder(out, 0, 2.44, 0, 0.02, 0.38, 0.42, 4, [0.16, 0.92, 1.0], [1.0, 0.32, 0.72], 1.35, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'shop') {
    // Sleek modern Tokyo storefront: dark frame + 3 recessed glass bays + vertical mullions + dual neon fascia
    pushBox(out, 0, 0.10, 0, 2.35, 0.20, 1.80, [0.10, 0.11, 0.16], 0, 6.0)
    pushBox(out, 0, 1.25, -0.10, 2.04, 2.12, 1.48, [0.06, 0.09, 0.16], 0.14, 1.0, 0.5)
    // Recessed counter & shelves inside glass (muted warm glow, zero flat yellow slab!)
    pushBox(out, 0, 0.52, 0.36, 1.48, 0.42, 0.28, [0.16, 0.18, 0.26], 0, 6.0)
    pushBox(out, 0, 0.78, 0.34, 1.38, 0.10, 0.20, [0.96, 0.58, 0.24], 0.24, 0, 0.2)
    // Crisp dark vertical glass mullions across the front facade
    for (const sx of [-1.02, -0.34, 0.34, 1.02]) {
      pushBox(out, sx, 1.25, 0.68, 0.11, 2.18, 0.14, [0.14, 0.17, 0.24], 0, 6.0)
    }
    pushSlopedBox(out, 0, 2.32, 0.10, 2.38, 1.98, 2.24, 1.84, 0.26, [0.12, 0.14, 0.22], 0.04, 6.0)
    pushBox(out, 0, 2.36, 0.12, 2.42, 0.07, 2.02, [0.04, 0.88, 1.0], 1.20, 4.0)
    pushBox(out, 0, 2.26, 0.12, 2.40, 0.05, 1.98, [1.0, 0.18, 0.58], 1.15, 4.0)
    pushCylinder(out, 0, 3.08, 0, 0.05, 0.015, 1.10, 6, [0.55, 0.60, 0.70], [0.85, 0.90, 0.98], 0, 6.0)
    pushSphereBlob(out, 0, 3.66, 0, 0.08, 0.08, 0.08, 3, 6, [0.04, 0.92, 1.0], [1.0, 0.42, 0.76], 1.25, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'paynspray') {
    // 2.4-unit (9.6m) Drive-In Garage Bay
    pushBox(out, -1.05, 1.1, 0, 0.35, 2.2, 2.0, [0.22, 0.22, 0.26])
    pushBox(out, 1.05, 1.1, 0, 0.35, 2.2, 2.0, [0.22, 0.22, 0.26])
    pushBox(out, 0, 2.28, 0, 2.5, 0.32, 2.1, [0.98, 0.45, 0.09], 1.2, 4.0)
    return new Float32Array(out)
  }

  if (propType === 'chest' || propType === 'chest_open') {
    const closed = propType === 'chest'
    pushBox(out, 0, 0.16, 0, 0.44, 0.28, 0.32, closed ? [0.45, 0.28, 0.08] : [0.20, 0.22, 0.26])
    pushBox(out, 0, closed ? 0.32 : 0.26, 0, 0.48, 0.08, 0.35, closed ? [0.98, 0.80, 0.08] : [0.35, 0.37, 0.42], closed ? 0.95 : 0, closed ? 4.0 : 0)
    if (closed) {
      pushBox(out, 0, 0.58, 0, 0.16, 0.16, 0.16, [0.02, 0.85, 0.95], 1.25, 4.0)
    }
    return new Float32Array(out)
  }

  // datacube
  pushBox(out, 0, 0, 0, 0.38, 0.38, 0.38, [0.02, 0.78, 0.95], 1.1, 4.0)
  pushBox(out, 0, 0, 0, 0.42, 0.10, 0.42, [0.93, 0.28, 0.60], 1.2, 4.0)
  return new Float32Array(out)
}

/**
 * High-Altitude Sky-Colosseum surrounded by 18 towering 80m-220m cyberpunk skyscrapers.
 */
export function buildBattleArenaMesh() {
  const out = []
  pushQuad(out, [-18, 0, 18], [18, 0, 18], [18, 0, -18], [-18, 0, -18], [0, 1, 0], [0.06, 0.07, 0.14], 0, 2.0, 0.5)

  for (let i = -14; i <= 14; i += 4) {
    pushBox(out, i, 0.02, 0, 0.08, 0.02, 32, [0.35, 0.22, 0.78], 0.7, 4.0, 0.1, 1)
    pushBox(out, 0, 0.02, i, 32, 0.02, 0.08, [0.02, 0.65, 0.82], 0.7, 4.0, 0.2, 1)
  }

  pushBox(out, -3.3, 0.14, 1.5, 2.8, 0.28, 2.8, [0.10, 0.15, 0.30], 0.1, 2.0)
  pushBox(out, -3.3, 0.29, 1.5, 2.4, 0.04, 2.4, [0.02, 0.82, 0.95], 1.15, 4.0)

  pushBox(out, 3.3, 0.14, -1.7, 2.8, 0.28, 2.8, [0.18, 0.09, 0.28], 0.1, 2.0)
  pushBox(out, 3.3, 0.29, -1.7, 2.4, 0.04, 2.4, [0.93, 0.28, 0.60], 1.15, 4.0)

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2
    const px = Math.cos(a) * 13.5
    const pz = Math.sin(a) * 11.5
    const neonCol = NEON_PALETTE[i % NEON_PALETTE.length]
    pushBox(out, px, 4.2, pz, 0.85, 8.4, 0.85, [0.08, 0.09, 0.18], 0, 1.0, i * 0.13)
    pushBox(out, px, 8.5, pz, 1.1, 0.35, 1.1, neonCol, 1.3, 4.0)
  }

  // Surrounding Megacity Skyline Towers around the Battle Colosseum (20..55 units tall!)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const dist = 28 + (i % 3) * 11
    const bx = Math.cos(a) * dist - 4
    const bz = Math.sin(a) * dist - 4
    const bw = 6 + (i % 3) * 2
    const bd = 6 + ((i + 1) % 3) * 2
    const hh = 22 + (i % 5) * 7
    const col = NEON_PALETTE[i % NEON_PALETTE.length]
    pushSkyscraper(out, bx, bz, bw, bd, hh, col, i * 0.19, false)
  }

  return new Float32Array(out)
}

export function extrudePixelBufferTo3DMesh(rgba, width = 64, height = 64, voxelSize = 0.042) {
  const solid = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    solid[i] = rgba[i * 4 + 3] > 120 ? 1 : 0
  }

  const dist = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) dist[i] = solid[i] ? 3 : 0
  for (let pass = 0; pass < 2; pass++) {
    const next = new Uint8Array(dist)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x
        if (!solid[idx]) continue
        const minN = Math.min(
          x > 0 ? dist[idx - 1] : 0,
          x < width - 1 ? dist[idx + 1] : 0,
          y > 0 ? dist[idx - width] : 0,
          y < height - 1 ? dist[idx + width] : 0
        )
        next[idx] = Math.min(3, minN + 1)
      }
    }
    dist.set(next)
  }

  let maxY = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (solid[y * width + x]) maxY = y
    }
  }

  const out = []
  const halfW = width * 0.5
  const visited = new Uint8Array(width * height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      if (!solid[idx] || visited[idx]) continue

      const p = idx * 4
      const r = rgba[p] / 255
      const g = rgba[p + 1] / 255
      const b = rgba[p + 2] / 255
      const dLevel = dist[idx]

      let runW = 1
      while (x + runW < width) {
        const nIdx = y * width + (x + runW)
        if (!solid[nIdx] || visited[nIdx] || dist[nIdx] !== dLevel) break
        const np = nIdx * 4
        if (rgba[np] !== rgba[p] || rgba[np + 1] !== rgba[p + 1] || rgba[np + 2] !== rgba[p + 2]) break
        runW++
      }

      for (let k = 0; k < runW; k++) visited[idx + k] = 1

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const maxC = Math.max(r, g, b)
      const sat = maxC - Math.min(r, g, b)
      const emissive = lum > 0.75 || (sat > 0.65 && lum > 0.45) ? 0.78 : 0.08

      const cx = (x + runW * 0.5 - halfW) * voxelSize
      const cy = (maxY - y + 0.5) * voxelSize
      const thickZ = (dLevel === 1 ? 4 : dLevel === 2 ? 8 : 12) * voxelSize

      let mask = 4 | 8 | 16 | 32
      let topCovered = y > 0
      let botCovered = y < height - 1
      for (let k = 0; k < runW; k++) {
        if (topCovered && dist[(y - 1) * width + (x + k)] < dLevel) topCovered = false
        if (botCovered && dist[(y + 1) * width + (x + k)] < dLevel) botCovered = false
      }
      if (!topCovered) mask |= 1
      if (!botCovered) mask |= 2

      pushBox(out, cx, cy, 0, runW * voxelSize, voxelSize, thickZ, [r, g, b], emissive, 0, 0, mask)
    }
  }

  return new Float32Array(out)
}

export function buildRaceGateMesh() {
  const out = []
  pushBox(out, -1.65, 1.45, 0, 0.22, 2.9, 0.22, [0.12, 0.14, 0.24], 0.05, 0)
  pushBox(out, 1.65, 1.45, 0, 0.22, 2.9, 0.22, [0.12, 0.14, 0.24], 0.05, 0)
  pushBox(out, -1.65, 1.45, 0, 0.26, 2.7, 0.10, [0.04, 0.90, 1.0], 1.4, 4.0)
  pushBox(out, 1.65, 1.45, 0, 0.26, 2.7, 0.10, [1.0, 0.20, 0.58], 1.4, 4.0)
  pushBox(out, 0, 2.85, 0, 3.6, 0.28, 0.26, [1.0, 0.80, 0.16], 1.35, 4.0)
  return new Float32Array(out)
}

export function buildFishMesh() {
  const out = []
  pushSphereBlob(out, 0, 0, 0, 0.16, 0.055, 0.065, 3, 6, [0.95, 0.38, 0.16], [1.0, 0.62, 0.32], 0.28, 4.0, 0.1)
  pushSlopedBox(out, -0.17, -0.025, 0, 0.10, 0.02, 0.04, 0.08, 0.07, [1.0, 0.86, 0.70], 0.22, 4.0, 0.2)
  return new Float32Array(out)
}

export function buildBirdMesh() {
  const out = []
  pushSphereBlob(out, 0, 0, 0, 0.14, 0.04, 0.045, 3, 6, [0.88, 0.92, 0.96], [1.0, 1.0, 1.0], 0.05, 0, 0.1)
  pushSlopedBox(out, -0.02, 0.01, -0.20, 0.11, 0.34, 0.05, 0.06, 0.025, [0.86, 0.90, 0.96], 0.04, 0, 0.2)
  pushSlopedBox(out, -0.02, 0.01, 0.20, 0.11, 0.34, 0.05, 0.06, 0.025, [0.86, 0.90, 0.96], 0.04, 0, 0.2)
  return new Float32Array(out)
}

export function buildFloraNodeMesh() {
  const out = []
  pushCylinder(out, 0, 0.03, 0, 0.32, 0.32, 0.04, 8, [0.06, 0.48, 0.24], [0.12, 0.70, 0.38], 0.06, 5.0, 0.1)
  pushSphereBlob(out, 0, 0.22, 0, 0.14, 0.16, 0.14, 4, 7, [0.88, 0.28, 0.58], [1.0, 0.62, 0.84], 0.72, 5.0, 0.2)
  pushSphereBlob(out, 0, 0.38, 0, 0.07, 0.09, 0.07, 3, 6, [1.0, 0.86, 0.24], [1.0, 0.98, 0.70], 1.25, 4.0, 0.3)
  return new Float32Array(out)
}

export function buildBobberMesh() {
  const out = []
  pushSphereBlob(out, 0, 0.08, 0, 0.09, 0.09, 0.09, 4, 7, [1.0, 0.20, 0.28], [1.0, 0.98, 0.98], 0.55, 4.0, 0.1)
  pushCylinder(out, 0, 0.21, 0, 0.018, 0.014, 0.16, 5, [0.05, 0.92, 1.0], [0.05, 0.92, 1.0], 1.2, 4.0, 0.2)
  return new Float32Array(out)
}

export function buildRunnerPartMesh(part = 'body') {
  const out = []
  const coatDark = [0.09, 0.11, 0.17]
  const trimGlow = [0.04, 0.90, 1.0]
  if (part === 'leg') {
    pushCylinder(out, 0, -0.08, 0, 0.038, 0.032, 0.16, 6, [0.06, 0.07, 0.10], [0.10, 0.11, 0.15], 0, 0)
    pushSlopedBox(out, 0.012, -0.18, 0, 0.085, 0.065, 0.065, 0.055, 0.05, [0.05, 0.06, 0.08], 0, 6.0)
    return new Float32Array(out)
  }
  if (part === 'arm') {
    pushCylinder(out, 0, -0.075, 0, 0.030, 0.026, 0.15, 6, coatDark, [0.14, 0.17, 0.24], 0, 6.0)
    pushBox(out, 0, -0.14, 0, 0.045, 0.02, 0.045, trimGlow, 0.9, 4.0)
    return new Float32Array(out)
  }
  if (part === 'scarf') {
    // Flowing tapered cyber-scarf trailing behind collar (-X) with glowing cyan hem
    pushSlopedBox(out, -0.11, 0, 0, 0.24, 0.11, 0.14, 0.07, 0.035, [0.98, 0.16, 0.50], 0.18, 6.0)
    pushBox(out, -0.22, -0.015, 0, 0.08, 0.025, 0.085, [0.06, 0.92, 1.0], 0.85, 4.0)
    return new Float32Array(out)
  }
  if (part === 'blade') {
    // Sleek glowing Neon Katana pointing along +X
    pushCylinder(out, 0.04, 0, 0, 0.014, 0.014, 0.14, 6, [0.08, 0.09, 0.14], [0.12, 0.14, 0.20], 0, 6.0, 0.1, 'x')
    pushBox(out, 0.115, 0, 0, 0.022, 0.065, 0.065, [1.0, 0.78, 0.16], 0.85, 4.0)
    pushSlopedBox(out, 0.36, 0, 0, 0.46, 0.024, 0.40, 0.010, 0.036, [0.08, 0.95, 1.0], 1.35, 4.0)
    return new Float32Array(out)
  }
  // Articulated sleek techwear runner torso, shoulder armor, sculpted collar, lapel trim & visor
  pushSlopedBox(out, 0, 0.17, 0, 0.135, 0.18, 0.12, 0.16, 0.21, coatDark, 0.02, 6.0)
  pushBox(out, 0, 0.378, 0, 0.105, 0.020, 0.125, [0.11, 0.13, 0.20], 0, 6.0)
  pushBox(out, 0.064, 0.28, -0.044, 0.012, 0.15, 0.014, trimGlow, 1.0, 4.0)
  pushBox(out, 0.064, 0.28,  0.044, 0.012, 0.15, 0.014, trimGlow, 1.0, 4.0)
  pushSphereBlob(out, 0, 0.365, -0.092, 0.036, 0.024, 0.042, 3, 5, [0.14, 0.16, 0.24], [0.18, 0.21, 0.30], 0, 6.0)
  pushSphereBlob(out, 0, 0.365,  0.092, 0.036, 0.024, 0.042, 3, 5, [0.14, 0.16, 0.24], [0.18, 0.21, 0.30], 0, 6.0)
  pushBox(out, -0.066, 0.29, 0, 0.014, 0.13, 0.024, trimGlow, 1.15, 4.0)
  pushSphereBlob(out, 0, 0.448, 0, 0.058, 0.058, 0.058, 4, 7, [0.76, 0.64, 0.56], [0.88, 0.78, 0.70], 0, 0)
  pushSphereBlob(out, -0.01, 0.472, 0, 0.065, 0.044, 0.065, 3, 7, [0.06, 0.07, 0.11], [0.11, 0.13, 0.18], 0, 6.0)
  pushBox(out, 0.054, 0.445, 0, 0.024, 0.022, 0.094, trimGlow, 1.30, 4.0)
  return new Float32Array(out)
}

export function buildUmbrellaMesh() {
  const out = []
  pushCylinder(out, 0, 0.14, 0, 0.012, 0.010, 0.30, 5, [0.18, 0.20, 0.24], [0.24, 0.26, 0.30], 0, 6.0)
  pushCylinder(out, 0, 0.31, 0, 0.26, 0.04, 0.08, 8, [0.12, 0.68, 0.88], [0.92, 0.26, 0.62], 0.15, 6.0)
  return new Float32Array(out)
}

export function buildLightConeMesh() {
  const out = []
  const segs = 12
  const rTop = 0.12
  const rBot = 0.72
  const emit = (x, y, z, fade) => out.push(x, y, z, fade)
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const c0 = Math.cos(a0), s0 = Math.sin(a0)
    const c1 = Math.cos(a1), s1 = Math.sin(a1)
    const t0 = [c0 * rTop, 1.0, s0 * rTop, 0.85]
    const t1 = [c1 * rTop, 1.0, s1 * rTop, 0.85]
    const b0 = [c0 * rBot, 0.0, s0 * rBot, 0.0]
    const b1 = [c1 * rBot, 0.0, s1 * rBot, 0.0]
    emit(...b0); emit(...t0); emit(...t1)
    emit(...b0); emit(...t1); emit(...b1)
  }
  return new Float32Array(out)
}

export function buildBeaconPillarMesh() {
  const out = []
  const segs = 12
  const r = 0.36
  const h = 16.0
  const emit = (x, y, z, fade) => out.push(x, y, z, fade)
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const c0 = Math.cos(a0), s0 = Math.sin(a0)
    const c1 = Math.cos(a1), s1 = Math.sin(a1)
    const b0 = [c0 * r, 0.0, s0 * r, 0.95]
    const b1 = [c1 * r, 0.0, s1 * r, 0.95]
    const t0 = [c0 * r * 0.7, h, s0 * r * 0.7, 0.0]
    const t1 = [c1 * r * 0.7, h, s1 * r * 0.7, 0.0]
    emit(...b0); emit(...t0); emit(...t1)
    emit(...b0); emit(...t1); emit(...b1)
  }
  return new Float32Array(out)
}

export function buildSkyKoiMesh() {
  const out = []
  const bodyGold = [1.0, 0.72, 0.16]
  const bodyRose = [1.0, 0.24, 0.62]
  const finCyan  = [0.10, 0.94, 1.0]
  pushSphereBlob(out, 0, 0, 0, 0.76, 0.22, 0.26, 4, 8, bodyGold, bodyRose, 0.92, 4.0, 0.2)
  pushSlopedBox(out, -0.78, 0, 0, 0.56, 0.12, 0.28, 0.42, 0.08, finCyan, 1.05, 4.0, 0.3)
  pushSlopedBox(out, 0.12, 0.04,  0.34, 0.42, 0.32, 0.18, 0.08, 0.05, finCyan, 1.0, 4.0, 0.4)
  pushSlopedBox(out, 0.12, 0.04, -0.34, 0.42, 0.32, 0.18, 0.08, 0.05, finCyan, 1.0, 4.0, 0.4)
  pushSlopedBox(out, -0.05, 0.26, 0, 0.55, 0.04, 0.36, 0.02, 0.20, bodyRose, 0.95, 4.0, 0.5)
  return new Float32Array(out)
}

export function buildLootOrbMesh() {
  const out = []
  pushCylinder(out, 0, 0.11, 0, 0.11, 0.005, 0.12, 6, [0.9, 0.9, 0.9], [1.0, 1.0, 1.0], 1.2, 4.0)
  pushCylinder(out, 0, -0.01, 0, 0.005, 0.11, 0.12, 6, [1.0, 1.0, 1.0], [0.85, 0.85, 0.85], 1.2, 4.0)
  return new Float32Array(out)
}

export function buildScannerRingMesh() {
  const out = []
  const segs = 32
  const rIn = 0.84
  const rOut = 1.00
  const emit = (x, y, z, fade) => out.push(x, y, z, fade)
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const c0 = Math.cos(a0), s0 = Math.sin(a0)
    const c1 = Math.cos(a1), s1 = Math.sin(a1)
    const i0 = [c0 * rIn, 0.04, s0 * rIn, 0.10]
    const i1 = [c1 * rIn, 0.04, s1 * rIn, 0.10]
    const o0 = [c0 * rOut, 0.04, s0 * rOut, 0.95]
    const o1 = [c1 * rOut, 0.04, s1 * rOut, 0.95]
    emit(...i0); emit(...o0); emit(...o1)
    emit(...i0); emit(...o1); emit(...i1)
  }
  return new Float32Array(out)
}

export function buildSlashArcMesh() {
  const out = []
  const segs = 16
  const span = Math.PI * 0.82 // ~148 deg crescent ribbon along +X
  const rIn = 0.45
  const rOut = 1.00
  const emit = (x, y, z, fade) => out.push(x, y, z, fade)
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs
    const t1 = (i + 1) / segs
    const a0 = (t0 - 0.5) * span
    const a1 = (t1 - 0.5) * span
    const f0 = Math.sin(t0 * Math.PI) * 0.95
    const f1 = Math.sin(t1 * Math.PI) * 0.95
    const c0 = Math.cos(a0), s0 = Math.sin(a0)
    const c1 = Math.cos(a1), s1 = Math.sin(a1)
    const i0 = [c0 * rIn, 0.02, s0 * rIn, f0 * 0.18]
    const i1 = [c1 * rIn, 0.02, s1 * rIn, f1 * 0.18]
    const o0 = [c0 * rOut, 0.04, s0 * rOut, f0]
    const o1 = [c1 * rOut, 0.04, s1 * rOut, f1]
    emit(...i0); emit(...o0); emit(...o1)
    emit(...i0); emit(...o1); emit(...i1)
  }
  return new Float32Array(out)
}
