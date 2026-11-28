import { TILE_SIZE } from '../config.js'

export const RACE_CHECKPOINTS = [
  { tx: 24, ty: 22, label: 'Downtown Grand Gate' },
  { tx: 42, ty: 22, label: 'Neon Park South' },
  { tx: 60, ty: 22, label: 'Skyspire Curve' },
  { tx: 78, ty: 22, label: 'Harbor North Chicane' },
  { tx: 78, ty: 36, label: 'Waterfront Straight' },
  { tx: 60, ty: 36, label: 'Midtown Cross' },
  { tx: 42, ty: 36, label: 'Koi Park Return' },
  { tx: 24, ty: 36, label: 'Downtown Final Stretch' },
]

export const FLORA_NODES = [
  { id: 'flora_sakura_1', name: 'Sakura Prism Blossom', tx: 11, ty: 15, color: '#ff5cad', item: 'Sakura Essence', credits: 140 },
  { id: 'flora_lotus_1', name: 'Bioluminescent Lotus', tx: 16, ty: 18, color: '#22d3ee', item: 'Lotus Gel', credits: 160 },
  { id: 'flora_sakura_2', name: 'Grove Petals Cluster', tx: 22, ty: 12, color: '#ff70b8', item: 'Sakura Essence', credits: 140 },
  { id: 'flora_willow_1', name: 'Jade Willow Sporophyte', tx: 48, ty: 13, color: '#10e888', item: 'Jade Extract', credits: 175 },
  { id: 'flora_lotus_2', name: 'Park Pond Crimson Reed', tx: 52, ty: 18, color: '#ff4d9e', item: 'Lotus Gel', credits: 160 },
  { id: 'flora_willow_2', name: 'Park Canopy Orchid', tx: 57, ty: 12, color: '#38bdf8', item: 'Sky Orchid', credits: 190 },
  { id: 'flora_palm_1', name: 'Harbor Salt-Palm Frond', tx: 81, ty: 19, color: '#34d399', item: 'Tidal Sap', credits: 180 },
  { id: 'flora_palm_2', name: 'Triton Reef Anemone', tx: 81, ty: 40, color: '#a855f7', item: 'Reef Catalyst', credits: 220 },
  { id: 'flora_jungle_1', name: 'Canopy Heart Orchid', tx: 8, ty: 79, color: '#a3e635', item: 'Jungle Nectar', credits: 210 },
  { id: 'flora_jungle_2', name: 'Riverlight Fern', tx: 22, ty: 84, color: '#34d399', item: 'Jungle Nectar', credits: 195 },
  { id: 'flora_beach_1', name: 'Sunpetal Bloom', tx: 55, ty: 90, color: '#fbbf24', item: 'Sunpetal', credits: 180 },
  { id: 'flora_isle_1', name: 'Tide Pearl Kelp', tx: 62, ty: 101, color: '#7dd3fc', item: 'Tide Pearl', credits: 240 }
]

const CONTRACT_TEMPLATES = [
  {
    id: 'angler_master',
    title: 'Master Angler',
    description: 'Catch 3 cyber-fish or sunken relics at Koi Ponds or Harbor Piers.',
    target: 3,
    rewardCredits: 900,
    rewardText: '+₩900 & 2 Ultra Orbs',
  },
  {
    id: 'street_racer',
    title: 'Neon Apex Circuit',
    description: 'Drive/sprint through all 8 Downtown-Harbor Street Race gates.',
    target: 1,
    rewardCredits: 1100,
    rewardText: '+₩1100 & Rare Essence',
  },
  {
    id: 'botanist',
    title: 'Bio-Bloom Collector',
    description: 'Forage 3 glowing Sakura, Lotus, or Willow nodes in the city.',
    target: 3,
    rewardCredits: 700,
    rewardText: '+₩700 & 3 Hyper-Tonics',
  },
  {
    id: 'night_scanner',
    title: 'Kiroshi City Recon',
    description: 'Use [X] Cyber-Scanner to tag 4 city targets (flora, docks, beasts, or rides).',
    target: 4,
    rewardCredits: 800,
    rewardText: '+₩800 & +120 Fusion Essence',
  },
]

const DEFAULT_RIVALS = [
  { name: 'Kaelen V', time: 41.8 },
  { name: 'Vesper-7', time: 47.5 },
  { name: 'Sora_Drift', time: 54.2 },
]

export class ActivitySystem {
  constructor(saved = null) {
    const prevProgress = saved?.contracts || {}
    this.contracts = CONTRACT_TEMPLATES.map((t) => {
      const p = prevProgress[t.id] || {}
      return {
        ...t,
        progress: Math.min(t.target, p.progress || 0),
        completed: !!p.completed,
      }
    })
    this.activeContractId = saved?.activeContractId || 'angler_master'
    this.bestRaceTime = saved?.bestRaceTime || null
    this.racesCompleted = saved?.racesCompleted || 0
    this.forageTotal = saved?.forageTotal || 0
    this.scanTotal = saved?.scanTotal || 0
    this.scannedKeys = new Set(saved?.scannedKeys || [])
    this.floraCooldowns = {}

    // Active Street Race runtime state
    this.raceActive = false
    this.raceCheckpointIdx = 0
    this.raceElapsed = 0
    this.lastRaceResult = null

    // Active scanner pulse state
    this.scannerTimer = 0
    this.lastScanLabel = ''
  }

  startRace() {
    this.raceActive = true
    this.raceCheckpointIdx = 1 // checkpoint 0 is start arch
    this.raceElapsed = 0
    this.lastRaceResult = null
    return {
      event: 'race_start',
      checkpoint: RACE_CHECKPOINTS[this.raceCheckpointIdx],
    }
  }

  cancelRace() {
    this.raceActive = false
    this.raceCheckpointIdx = 0
    this.raceElapsed = 0
  }

  getActiveCheckpointWorld() {
    const idx = this.raceActive ? this.raceCheckpointIdx : 0
    const cp = RACE_CHECKPOINTS[idx % RACE_CHECKPOINTS.length]
    return {
      index: idx,
      total: RACE_CHECKPOINTS.length,
      label: cp.label,
      tx: cp.tx,
      ty: cp.ty,
      x: (cp.tx + 0.5) * TILE_SIZE,
      y: (cp.ty + 0.5) * TILE_SIZE,
    }
  }

  update(dt, px, py) {
    if (this.scannerTimer > 0) {
      this.scannerTimer = Math.max(0, this.scannerTimer - dt)
    }

    for (const id of Object.keys(this.floraCooldowns)) {
      this.floraCooldowns[id] -= dt
      if (this.floraCooldowns[id] <= 0) {
        delete this.floraCooldowns[id]
      }
    }

    if (!this.raceActive) return null
    this.raceElapsed += dt

    const cp = RACE_CHECKPOINTS[this.raceCheckpointIdx]
    const cx = (cp.tx + 0.5) * TILE_SIZE
    const cy = (cp.ty + 0.5) * TILE_SIZE
    const dist = Math.hypot(px - cx, py - cy)
    if (dist <= 3.6 * TILE_SIZE) {
      this.raceCheckpointIdx += 1
      if (this.raceCheckpointIdx >= RACE_CHECKPOINTS.length) {
        const finalTime = Number(this.raceElapsed.toFixed(2))
        this.raceActive = false
        this.raceCheckpointIdx = 0
        this.racesCompleted += 1
        const isRecord = this.bestRaceTime === null || finalTime < this.bestRaceTime
        if (isRecord) this.bestRaceTime = finalTime
        const tier = finalTime <= 38 ? 'GOLD' : finalTime <= 52 ? 'SILVER' : 'BRONZE'
        const credits = tier === 'GOLD' ? 1200 : tier === 'SILVER' ? 750 : 450
        const completedContract = this.advanceContract('street_racer', 1)
        this.lastRaceResult = { time: finalTime, tier, credits, isRecord }
        return {
          event: 'race_finish',
          time: finalTime,
          tier,
          credits,
          isRecord,
          completedContract,
        }
      }
      return {
        event: 'checkpoint',
        index: this.raceCheckpointIdx,
        total: RACE_CHECKPOINTS.length,
        next: RACE_CHECKPOINTS[this.raceCheckpointIdx],
      }
    }
    return null
  }

  getAvailableFlora() {
    return FLORA_NODES.map((node) => ({
      ...node,
      x: (node.tx + 0.5) * TILE_SIZE,
      y: (node.ty + 0.5) * TILE_SIZE,
      ready: !this.floraCooldowns[node.id],
      cooldown: Math.ceil(this.floraCooldowns[node.id] || 0),
    }))
  }

  forageNear(px, py, maxDistTiles = 2.8) {
    const maxDist = maxDistTiles * TILE_SIZE
    let best = null
    let bestD = Infinity
    for (const node of FLORA_NODES) {
      if (this.floraCooldowns[node.id]) continue
      const nx = (node.tx + 0.5) * TILE_SIZE
      const ny = (node.ty + 0.5) * TILE_SIZE
      const d = Math.hypot(px - nx, py - ny)
      if (d <= maxDist && d < bestD) {
        best = { ...node, x: nx, y: ny }
        bestD = d
      }
    }
    if (!best) return null
    this.floraCooldowns[best.id] = 45
    this.forageTotal += 1
    const completedContract = this.advanceContract('botanist', 1)
    return { node: best, completedContract }
  }

  recordFishCatch() {
    return this.advanceContract('angler_master', 1)
  }

  triggerScan(targetKey, targetLabel) {
    this.scannerTimer = 3.2
    this.lastScanLabel = targetLabel || 'District Telemetry Sweep'
    let completedContract = null
    if (targetKey && !this.scannedKeys.has(targetKey)) {
      this.scannedKeys.add(targetKey)
      this.scanTotal += 1
      completedContract = this.advanceContract('night_scanner', 1)
    }
    return {
      isNewScan: !!targetKey,
      label: this.lastScanLabel,
      scanTotal: this.scanTotal,
      completedContract,
    }
  }

  advanceContract(id, amount = 1) {
    const c = this.contracts.find((item) => item.id === id)
    if (!c || c.completed) return null
    c.progress = Math.min(c.target, c.progress + amount)
    if (c.progress >= c.target) {
      c.completed = true
      return { ...c }
    }
    return null
  }

  selectContract(id) {
    if (this.contracts.some((c) => c.id === id)) {
      this.activeContractId = id
    }
  }

  getActiveContract() {
    return (
      this.contracts.find((c) => c.id === this.activeContractId) ||
      this.contracts.find((c) => !c.completed) ||
      this.contracts[0]
    )
  }

  getContracts() {
    return this.contracts.map((c) => ({ ...c }))
  }

  getLeaderboard() {
    const rows = [...DEFAULT_RIVALS]
    if (this.bestRaceTime !== null) {
      rows.push({ name: 'YOU (Apex)', time: this.bestRaceTime, isPlayer: true })
    }
    return rows.sort((a, b) => a.time - b.time)
  }

  exportState() {
    const contracts = {}
    for (const c of this.contracts) {
      contracts[c.id] = { progress: c.progress, completed: c.completed }
    }
    return {
      activeContractId: this.activeContractId,
      contracts,
      bestRaceTime: this.bestRaceTime,
      racesCompleted: this.racesCompleted,
      forageTotal: this.forageTotal,
      scanTotal: this.scanTotal,
      scannedKeys: Array.from(this.scannedKeys),
    }
  }
}
