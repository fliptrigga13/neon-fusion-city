import Creature from '../entities/Creature.js'
import creaturesData from '../data/creatures.json' with { type: 'json' }
import movesData from '../data/moves.json' with { type: 'json' }

const SYNERGY_RULES = [
  { types: ['electric', 'water'], moveId: 23 }, // Plasma Tsunami
  { types: ['fire', 'shadow'],    moveId: 24 }, // Hellfire Glitch
  { types: ['electric', 'fire'],  moveId: 25 }, // Solar Arc
  { types: ['nature', 'cyber'],   moveId: 26 }, // Bio-Mech Barrage
  { types: ['cyber', 'shadow'],   moveId: 27 }, // Singularity Beam
]

function pickSynergyMove(typeA, typeB) {
  if (typeA === typeB) return null
  const exact = SYNERGY_RULES.find(
    r => (r.types.includes(typeA) && r.types.includes(typeB))
  )
  if (exact) return movesData.find(m => m.id === exact.moveId)

  // Secondary themed matches
  if (typeA === 'nature' || typeB === 'nature') return movesData.find(m => m.id === 26)
  if (typeA === 'water' || typeB === 'water') return movesData.find(m => m.id === 23)
  if (typeA === 'fire' || typeB === 'fire') return movesData.find(m => m.id === 24)
  return movesData.find(m => m.id === 27)
}

function buildFusedName(parentA, parentB) {
  const speciesA = creaturesData.find(c => c.id === (parentA.headId || parentA.speciesId))
  const speciesB = creaturesData.find(c => c.id === (parentB.bodyId || parentB.speciesId))
  const prefix = parentA.prefix || speciesA?.prefix || parentA.name.slice(0, 4)
  const suffix = parentB.suffix || speciesB?.suffix || parentB.name.slice(-3)

  let raw = `${prefix}${suffix.toLowerCase()}`
  if (parentA.speciesId === parentB.speciesId && !parentA.isFusion && !parentB.isFusion) {
    raw = `Hyper${speciesB?.suffix || suffix}`
  }
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

/**
 * Preview fusion outcome without consuming parents.
 * @param {Creature} parentA Head Donor
 * @param {Creature} parentB Body Donor
 */
export function previewFusion(parentA, parentB) {
  const headId = parentA.headId || parentA.speciesId
  const bodyId = parentB.bodyId || parentB.speciesId
  const speciesA = creaturesData.find(c => c.id === headId) || parentA._baseStats
  const speciesB = creaturesData.find(c => c.id === bodyId) || parentB._baseStats

  const typeA = parentA.types?.[0] || parentA.type
  const typeB = parentB.types?.[0] || parentB.type
  const types = typeA === typeB ? [typeA] : [typeA, typeB]

  const baseHp  = Math.round((parentA._baseStats.baseHp * 0.35 + parentB._baseStats.baseHp * 0.65) * 1.15)
  const baseAtk = Math.round((parentA._baseStats.baseAtk * 0.60 + parentB._baseStats.baseAtk * 0.40) * 1.15)
  const baseDef = Math.round((parentA._baseStats.baseDef * 0.35 + parentB._baseStats.baseDef * 0.65) * 1.15)
  const baseSpd = Math.round((parentA._baseStats.baseSpd * 0.50 + parentB._baseStats.baseSpd * 0.50) * 1.15)

  const level = Math.max(parentA.level, parentB.level)
  const name = buildFusedName(parentA, parentB)

  const primaryTrait = parentA.trait || speciesA.trait || { id: 'overclock', name: 'Overclocked', desc: '+15% Speed.' }
  const trait = {
    id: primaryTrait.id,
    name: primaryTrait.name,
    desc: parentB.trait?.name
      ? `${primaryTrait.desc} (DNA Resonance: ${parentB.trait.name})`
      : primaryTrait.desc,
  }

  // Pick up to 3 strongest distinct moves from both donors + 1 Fusion Synergy Move if cross-type
  const pool = [...(parentA.moves || []), ...(parentB.moves || [])]
  const uniqueMap = new Map()
  for (const m of pool) {
    if (m && !uniqueMap.has(m.id)) uniqueMap.set(m.id, m)
  }
  const sortedMoves = [...uniqueMap.values()].sort((a, b) => (b.power || 30) - (a.power || 30))

  const synergyMove = pickSynergyMove(typeA, typeB)
  const finalMoves = sortedMoves.filter(m => !synergyMove || m.id !== synergyMove.id).slice(0, synergyMove ? 3 : 4)
  if (synergyMove) {
    finalMoves.push(synergyMove)
  }

  const spriteKey = `fusion_${headId}_${bodyId}`
  const fusedSpecies = {
    id: headId * 100 + bodyId,
    name,
    prefix: parentA.prefix || speciesA.prefix,
    suffix: parentB.suffix || speciesB.suffix,
    type: types[0],
    types,
    color: parentA.color,
    secondaryColor: parentB.color,
    headStyle: speciesA.headStyle || parentA.headStyle || 'visor',
    bodyStyle: speciesB.bodyStyle || parentB.bodyStyle || 'biped',
    baseHp,
    baseAtk,
    baseDef,
    baseSpd,
    trait,
    tier: Math.max(parentA.tier || 1, parentB.tier || 1) + 1,
    description: `DNA-fused hybrid combining ${parentA.name}'s neural core with ${parentB.name}'s cyber-chassis.`,
  }

  const previewCreature = new Creature(fusedSpecies, level, {
    name,
    types,
    moves: finalMoves,
    isFusion: true,
    headId,
    bodyId,
    spriteKey,
    trait,
  })

  return {
    creature: previewCreature,
    synergyMove,
    spriteKey,
    headId,
    bodyId,
  }
}

/**
 * Instantiate the fused Creature from two donors.
 * @param {Creature} parentA Head Donor
 * @param {Creature} parentB Body Donor
 * @returns {Creature}
 */
export function fuseCreatures(parentA, parentB) {
  return previewFusion(parentA, parentB).creature
}

export default {
  previewFusion,
  fuseCreatures,
}
