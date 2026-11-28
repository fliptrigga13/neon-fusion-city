// ─────────────────────────────────────────────
// SolidCollision.js — Physical Building & Landmark AABB Collision Solver
// Prevents players, vehicles, and combat entities from passing through walls,
// water, skyscrapers, Medi-Bays, CyberMarts, Fusion Labs, Kiosks, Pillars, or Trees.
// ─────────────────────────────────────────────
import { TILE_SIZE, TILES } from '../config.js'

export function buildStaticBuildingColliders(tileSize = TILE_SIZE) {
  const boxes = []
  const addTileBox = (id, txCenter, tyCenter, hwTiles, hhTiles) => {
    boxes.push({
      id,
      cx: txCenter * tileSize,
      cy: tyCenter * tileSize,
      hw: hwTiles * tileSize,
      hh: hhTiles * tileSize,
    })
  }

  // 3 Medi-Bay Cylindrical Glass Pavilions
  addTileBox('medibay_1', 12.5, 14.5, 1.05, 1.05)
  addTileBox('medibay_2', 47.5, 15.5, 1.05, 1.05)
  addTileBox('medibay_3', 72.5, 26.5, 1.05, 1.05)

  // 2 CyberMart Storefronts
  addTileBox('shop_1', 20.5, 14.5, 1.08, 0.88)
  addTileBox('shop_2', 35.5, 24.5, 1.08, 0.88)

  // 2 Fusion Lab Containment Towers
  addTileBox('fusion_1', 21.5, 18.5, 1.12, 1.12)
  addTileBox('fusion_2', 54.5, 15.5, 1.12, 1.12)

  // Pay 'n' Spray Side Garage Walls (center drive-through stays open!)
  addTileBox('paynspray_l', 26.5 - 1.05, 20.5, 0.22, 0.96)
  addTileBox('paynspray_r', 26.5 + 1.05, 20.5, 0.22, 0.96)

  // 3 Street Ramen Kiosks
  addTileBox('ramen_1', 13.2, 12.1, 0.72, 0.44)
  addTileBox('ramen_2', 18.6, 12.1, 0.72, 0.44)
  addTileBox('ramen_3', 50.8, 14.0, 0.72, 0.44)

  // 4 Cyber-Torii Pillars (span 2.8 -> pillars at x ± 1.4; center archway open!)
  addTileBox('torii_1_l', 14.6, 12.6, 0.22, 0.22)
  addTileBox('torii_1_r', 17.4, 12.6, 0.22, 0.22)
  addTileBox('torii_2_l', 51.1, 14.2, 0.22, 0.22)
  addTileBox('torii_2_r', 53.9, 14.2, 0.22, 0.22)

  // 6 Downtown Plaza Sakura Trunks
  for (const [idx, sx, sz] of [
    [1, 11.4, 13.5], [2, 11.4, 15.6], [3, 16.5, 11.6],
    [4, 19.2, 11.6], [5, 22.2, 12.4], [6, 22.3, 16.5],
  ]) {
    addTileBox(`sakura_${idx}`, sx, sz, 0.25, 0.25)
  }

  return boxes
}

function pushCircleOutOfBox(px, py, radius, cx, cy, hw, hh) {
  const closestX = Math.max(cx - hw, Math.min(px, cx + hw))
  const closestY = Math.max(cy - hh, Math.min(py, cy + hh))
  const dx = px - closestX
  const dy = py - closestY
  const distSq = dx * dx + dy * dy

  if (distSq >= radius * radius) {
    return { x: px, y: py, hit: false }
  }

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq)
    const overlap = radius - dist
    return {
      x: px + (dx / dist) * overlap,
      y: py + (dy / dist) * overlap,
      hit: true,
    }
  }

  // Center is deep inside AABB: push along shallowest exit axis
  const penLeft = Math.abs(px - (cx - hw))
  const penRight = Math.abs((cx + hw) - px)
  const penTop = Math.abs(py - (cy - hh))
  const penBot = Math.abs((cy + hh) - py)
  const minPen = Math.min(penLeft, penRight, penTop, penBot)

  if (minPen === penLeft) return { x: cx - hw - radius, y: py, hit: true }
  if (minPen === penRight) return { x: cx + hw + radius, y: py, hit: true }
  if (minPen === penTop) return { x: px, y: cy - hh - radius, hit: true }
  return { x: px, y: cy + hh + radius, hit: true }
}

function circleIntersectsBox(px, py, radius, cx, cy, hw, hh) {
  const closestX = Math.max(cx - hw, Math.min(px, cx + hw))
  const closestY = Math.max(cy - hh, Math.min(py, cy + hh))
  const dx = px - closestX
  const dy = py - closestY
  return dx * dx + dy * dy < radius * radius
}

function collectSolidsNear(x, y, radius, mapData, solidBoxes, tileSize) {
  const solids = []
  const H = mapData?.length || 0
  const W = mapData?.[0]?.length || 0
  if (H > 0 && W > 0) {
    const tx0 = Math.max(0, Math.floor((x - radius) / tileSize))
    const tx1 = Math.min(W - 1, Math.floor((x + radius) / tileSize))
    const ty0 = Math.max(0, Math.floor((y - radius) / tileSize))
    const ty1 = Math.min(H - 1, Math.floor((y + radius) / tileSize))
    const half = tileSize / 2
    for (let ty = ty0; ty <= ty1; ty++) {
      const row = mapData[ty]
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = row[tx]
        if (t === TILES.WALL || t === TILES.WATER) {
          solids.push({ cx: tx * tileSize + half, cy: ty * tileSize + half, hw: half, hh: half })
        }
      }
    }
  }
  for (let i = 0; i < (solidBoxes || []).length; i++) {
    const b = solidBoxes[i]
    if (Math.abs(x - b.cx) > b.hw + radius + 4 || Math.abs(y - b.cy) > b.hh + radius + 4) continue
    solids.push(b)
  }
  return solids
}

// Axis-separated movement with collision: move X, clamp at the first fresh
// contact, then move Y from the resolved X. Because the blocked axis clamps
// instead of cancelling the whole move, the free axis keeps its full motion —
// the entity slides along walls instead of sticking to them. Solids are the
// game's own footprints: WALL / WATER tiles from mapData plus the landmark
// boxes from buildStaticBuildingColliders. Only solids near the mover are
// tested, so the cost stays flat regardless of map size.
export function moveWithCollision(x, y, dx, dy, radius, mapData, solidBoxes = [], tileSize = TILE_SIZE) {
  let nx = x
  let ny = y
  let collidedX = false
  let collidedY = false

  if (dx !== 0) {
    nx = x + dx
    const solids = collectSolidsNear(nx, y, radius, mapData, solidBoxes, tileSize)
    for (const s of solids) {
      if (!circleIntersectsBox(nx, y, radius, s.cx, s.cy, s.hw, s.hh)) continue
      if (circleIntersectsBox(x, y, radius, s.cx, s.cy, s.hw, s.hh)) continue // already touching before this move; safety resolve below owns it
      if (dx > 0) nx = Math.min(nx, s.cx - s.hw - radius)
      else nx = Math.max(nx, s.cx + s.hw + radius)
      collidedX = true
    }
  }

  if (dy !== 0) {
    ny = y + dy
    const solids = collectSolidsNear(nx, ny, radius, mapData, solidBoxes, tileSize)
    for (const s of solids) {
      if (!circleIntersectsBox(nx, ny, radius, s.cx, s.cy, s.hw, s.hh)) continue
      if (circleIntersectsBox(nx, y, radius, s.cx, s.cy, s.hw, s.hh)) continue
      if (dy > 0) ny = Math.min(ny, s.cy - s.hh - radius)
      else ny = Math.max(ny, s.cy + s.hh + radius)
      collidedY = true
    }
  }

  // Safety net: never end a move inside geometry (teleports, corner squeezes).
  const safe = resolveEntityCollisions(nx, ny, radius, mapData, solidBoxes, tileSize)
  nx = safe.x
  ny = safe.y

  return { x: nx, y: ny, collidedX, collidedY, collided: collidedX || collidedY || safe.collided }
}

export function resolveEntityCollisions(x, y, radius, mapData, solidBoxes = [], tileSize = TILE_SIZE) {
  let cx = x
  let cy = y
  let collided = false

  const H = mapData?.length || 0
  const W = mapData?.[0]?.length || 0
  const halfTile = tileSize * 0.5

  for (let pass = 0; pass < 2; pass++) {
    // 1. Physical architectural buildings, kiosks, pillars & trees
    for (let i = 0; i < solidBoxes.length; i++) {
      const b = solidBoxes[i]
      if (Math.abs(cx - b.cx) > b.hw + radius + 4 || Math.abs(cy - b.cy) > b.hh + radius + 4) continue
      const res = pushCircleOutOfBox(cx, cy, radius, b.cx, b.cy, b.hw, b.hh)
      if (res.hit) {
        cx = res.x
        cy = res.y
        collided = true
      }
    }

    // 2. Surrounding Solid Map Tiles (Skyscraper WALL & Deep WATER)
    if (H > 0 && W > 0) {
      const tx = Math.floor(cx / tileSize)
      const ty = Math.floor(cy / tileSize)
      for (let oy = -1; oy <= 1; oy++) {
        const ny = ty + oy
        if (ny < 0 || ny >= H) continue
        const row = mapData[ny]
        for (let ox = -1; ox <= 1; ox++) {
          const nx = tx + ox
          if (nx < 0 || nx >= W) continue
          const t = row[nx]
          if (t === TILES.WALL || t === TILES.WATER) {
            const tileCx = nx * tileSize + halfTile
            const tileCy = ny * tileSize + halfTile
            const res = pushCircleOutOfBox(cx, cy, radius, tileCx, tileCy, halfTile, halfTile)
            if (res.hit) {
              cx = res.x
              cy = res.y
              collided = true
            }
          }
        }
      }

      const minB = tileSize + radius
      const maxX = (W - 1) * tileSize - radius
      const maxY = (H - 1) * tileSize - radius
      if (cx < minB) { cx = minB; collided = true }
      if (cx > maxX) { cx = maxX; collided = true }
      if (cy < minB) { cy = minB; collided = true }
      if (cy > maxY) { cy = maxY; collided = true }
    }
  }

  return { x: cx, y: cy, collided }
}
