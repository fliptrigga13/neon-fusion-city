// ─────────────────────────────────────────────
// TextureAtlas3D.js — Procedural 1024x1024 Cyberpunk Billboard Atlas
// (4x2 tiles of glowing Kanji + Futuristic Signage) & World Billboard Mesh
// Stride 7: [x, y, z, u, v, glow, phase]
// ─────────────────────────────────────────────

export const BILLBOARD_STRIDE = 7

const SIGN_DEFS = [
  { top: '#ff4d2e', bot: '#991b1b', accent: '#fde047', jp: 'ラーメン 24H', en: 'NEO RAMEN', icon: 'bowl' },
  { top: '#06b6d4', bot: '#1e1b4b', accent: '#f472b6', jp: '遺伝子融合', en: 'FUSION LAB', icon: 'dna' },
  { top: '#10b981', bot: '#064e3b', accent: '#facc15', jp: '電脳市場', en: 'CYBERMART', icon: 'cart' },
  { top: '#ec4899', bot: '#4a044e', accent: '#38bdf8', jp: '湾岸レース', en: 'APEX DRIFT', icon: 'chevrons' },
  { top: '#f472b6', bot: '#500724', accent: '#fde047', jp: '錦鯉茶屋', en: 'SHOGUN KOI', icon: 'lotus' },
  { top: '#3b82f6', bot: '#0f172a', accent: '#67e8f9', jp: '新東京タワー', en: 'ARCOLOGY', icon: 'grid' },
  { top: '#8b5cf6', bot: '#2e1065', accent: '#22d3ee', jp: '音楽クラブ', en: 'SYNTH CLUB', icon: 'bars' },
  { top: '#22c55e', bot: '#052e16', accent: '#ffffff', jp: '救急医療', en: 'MEDI-BAY', icon: 'cross' },
]

export function createBillboardAtlasCanvas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = '#050814'
  ctx.fillRect(0, 0, 1024, 1024)

  SIGN_DEFS.forEach((s, idx) => {
    const col = idx % 4
    const row = Math.floor(idx / 4)
    const x0 = col * 256
    const y0 = row * 512
    const pad = 8

    // Metallic housing border + rich gradient backing + Tokyo LED shadow glow
    const g = ctx.createLinearGradient(x0, y0, x0, y0 + 512)
    g.addColorStop(0, s.bot)
    g.addColorStop(0.52, '#070a1c')
    g.addColorStop(1, s.bot)
    ctx.fillStyle = g
    ctx.fillRect(x0 + pad, y0 + pad, 256 - pad * 2, 512 - pad * 2)

    ctx.save()
    ctx.shadowColor = s.top
    ctx.shadowBlur = 14
    ctx.strokeStyle = s.top
    ctx.lineWidth = 6
    ctx.strokeRect(x0 + pad + 4, y0 + pad + 4, 256 - pad * 2 - 8, 512 - pad * 2 - 8)
    ctx.restore()

    ctx.strokeStyle = s.accent
    ctx.lineWidth = 2
    ctx.strokeRect(x0 + pad + 14, y0 + pad + 14, 256 - pad * 2 - 28, 512 - pad * 2 - 28)

    // Subtle scan bars
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    for (let y = y0 + 24; y < y0 + 490; y += 16) {
      ctx.fillRect(x0 + 18, y, 220, 2)
    }

    // Center emblem
    const cx = x0 + 128
    const cy = y0 + 168
    ctx.save()
    ctx.shadowColor = s.accent
    ctx.shadowBlur = 14
    ctx.strokeStyle = s.accent
    ctx.fillStyle = s.top
    ctx.lineWidth = 5
    if (s.icon === 'cross') {
      ctx.fillRect(cx - 14, cy - 42, 28, 84)
      ctx.fillRect(cx - 42, cy - 14, 84, 28)
    } else if (s.icon === 'dna') {
      for (let i = -3; i <= 3; i++) {
        const y = cy + i * 16
        const dx = Math.sin(i * 0.8) * 32
        ctx.fillStyle = i % 2 === 0 ? s.accent : s.top
        ctx.fillRect(cx - Math.abs(dx), y - 3, Math.abs(dx) * 2, 5)
        ctx.beginPath(); ctx.arc(cx + dx, y, 6, 0, Math.PI * 2); ctx.fill()
      }
    } else if (s.icon === 'bars') {
      for (let i = -2; i <= 2; i++) {
        const bh = (3 - Math.abs(i)) * 28 + 14
        ctx.fillStyle = i % 2 === 0 ? s.top : s.accent
        ctx.fillRect(cx + i * 24 - 8, cy + 40 - bh, 16, bh)
      }
    } else {
      ctx.beginPath()
      ctx.arc(cx, cy, 44, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillRect(cx - 24, cy - 24, 48, 48)
    }
    ctx.restore()

    // Glowing English + Japanese Typography
    ctx.save()
    ctx.textAlign = 'center'
    ctx.shadowColor = s.top
    ctx.shadowBlur = 14
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(s.en, cx, y0 + 305)

    ctx.shadowColor = s.accent
    ctx.fillStyle = s.accent
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(s.jp, cx, y0 + 365)
    ctx.restore()

    ctx.fillStyle = s.top
    ctx.fillRect(x0 + 38, y0 + 402, 180, 14)
    ctx.fillStyle = '#e2e8f0'
    ctx.font = 'bold 14px monospace'
    ctx.fillText('NEO-VERIDIA · SECTOR 0' + (idx + 1), cx, y0 + 455)
  })

  return canvas
}

function pushBillboardQuad(out, cx, cy, cz, w, h, rotY, tileIdx, glow = 1.15, phase = 0) {
  const col = tileIdx % 4
  const row = Math.floor(tileIdx / 4)
  const u0 = col * 0.25 + 0.008
  const u1 = (col + 1) * 0.25 - 0.008
  const v0 = row * 0.5 + 0.006
  const v1 = (row + 1) * 0.5 - 0.006

  const hw = w * 0.5
  const hh = h * 0.5
  const cos = Math.cos(rotY)
  const sin = Math.sin(rotY)
  const tx = (lx) => cx + cos * lx
  const tz = (lx) => cz - sin * lx

  const p0 = [tx(-hw), cy - hh, tz(-hw), u0, v1]
  const p1 = [tx(hw),  cy - hh, tz(hw),  u1, v1]
  const p2 = [tx(hw),  cy + hh, tz(hw),  u1, v0]
  const p3 = [tx(-hw), cy + hh, tz(-hw), u0, v0]

  const emit = (p) => out.push(p[0], p[1], p[2], p[3], p[4], glow, phase)
  emit(p0); emit(p1); emit(p2)
  emit(p0); emit(p2); emit(p3)
  // Double-sided (back face reverse order so signs read cleanly from either boulevard direction)
  emit(p0); emit(p2); emit(p1)
  emit(p0); emit(p3); emit(p2)
}

export function buildBillboardsGeometry() {
  const out = []
  const placements = [
    // Downtown Core & Ramen Boulevard Hero Billboards
    [13.2, 2.25, 11.4, 1.5, 2.2, 0, 0, 1.25],
    [18.6, 2.25, 11.4, 1.5, 2.2, 0, 4, 1.20],
    [11.2, 3.8, 7.6, 2.4, 3.4, Math.PI * 0.5, 1, 1.25],
    [22.4, 4.4, 7.6, 2.6, 3.8, -Math.PI * 0.5, 2, 1.25],
    [25.2, 5.2, 15.5, 2.2, 3.6, Math.PI, 3, 1.30],
    [7.4,  4.8, 17.5, 2.2, 3.4, 0, 6, 1.25],
    [20.2, 3.1, 19.6, 1.8, 2.6, Math.PI, 1, 1.20],
    [12.2, 3.0, 13.8, 1.6, 2.4, Math.PI * 0.5, 7, 1.20],
    // Central Boulevard & Intersection Towers
    [31.0, 6.2, 7.6, 2.8, 4.2, 0, 5, 1.30],
    [38.5, 5.8, 13.0, 2.4, 3.8, -Math.PI * 0.5, 6, 1.25],
    [26.5, 5.4, 21.8, 2.8, 2.4, 0, 3, 1.25],
    [40.5, 6.8, 25.4, 2.6, 4.0, Math.PI, 5, 1.25],
    // Neon Park & Northgate Shops
    [50.8, 2.3, 13.2, 1.5, 2.2, 0, 0, 1.20],
    [45.6, 4.6, 7.6, 2.6, 3.6, 0, 4, 1.25],
    [59.5, 5.2, 12.0, 2.4, 3.8, -Math.PI * 0.5, 1, 1.25],
    [62.5, 6.0, 21.6, 2.6, 3.6, 0, 2, 1.25],
    // Industrial, Sunset Strip & Waterfront Towers
    [14.0, 5.2, 35.4, 2.6, 3.6, 0, 6, 1.25],
    [29.0, 6.4, 35.4, 2.8, 4.2, Math.PI, 3, 1.25],
    [46.0, 5.6, 35.4, 2.6, 3.8, 0, 7, 1.20],
    [66.0, 6.2, 35.4, 2.8, 4.0, Math.PI, 5, 1.25],
    [80.8, 5.0, 22.0, 2.2, 3.4, -Math.PI * 0.5, 4, 1.30],
    [80.8, 5.4, 36.0, 2.4, 3.8, -Math.PI * 0.5, 3, 1.30],
    [76.0, 4.8, 51.4, 2.6, 3.6, Math.PI, 2, 1.25],
    [42.0, 5.8, 51.4, 2.6, 3.8, 0, 1, 1.25],
  ]

  for (let i = 0; i < placements.length; i++) {
    const [cx, cy, cz, w, h, rotY, tileIdx, glow] = placements[i]
    pushBillboardQuad(out, cx, cy, cz, w, h, rotY, tileIdx, glow, i * 0.65)
  }
  return new Float32Array(out)
}
