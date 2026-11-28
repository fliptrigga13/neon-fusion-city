// ─────────────────────────────────────────────
// PlanetBiomes.js — The Southern Wilds expansion
// One city was never the whole planet. South of the
// boulevards the land opens: a jungle that breathes,
// a shore that glows at low sun, and an island that
// keeps the oldest creatures. Pure data + map fills,
// kept separate so tests can walk the land without
// booting the engine.
// ─────────────────────────────────────────────
import { TILES } from '../config.js'

/** Districts of the southern wilds, appended to the city's DISTRICTS. */
export const SOUTHERN_DISTRICTS = [
  { name: 'The Verdant Wilds', x: 0,  y: 72, w: 41, h: 24, pool: [4, 10, 1, 3],   minLv: 14, maxLv: 20 },
  { name: 'Sunfall Shores',    x: 41, y: 72, w: 43, h: 24, pool: [5, 11, 4],      minLv: 12, maxLv: 18 },
  { name: 'Isle of Tides',     x: 56, y: 96, w: 24, h: 8,  pool: [11, 10, 13, 5], minLv: 18, maxLv: 25 },
]

/** Roaming wild creature spots in the south: [tileX, tileY, speciesId]. */
export const SOUTHERN_ROAMING = [
  [6, 78, 4], [30, 85, 10], [14, 92, 3], [34, 76, 1],
  [50, 92, 5], [72, 91, 11], [58, 94, 4],
  [63, 100, 11], [70, 99, 13], [74, 101, 10],
]

/**
 * Paint the southern wilds onto the city map.
 * @param {(x:number, y:number, w:number, h:number, tile:number) => void} fill
 *        The clamped fill helper from generateCityMap.
 */
export function applySouthernWilds(fill) {
  // The Verdant Wilds: a living jungle west of the Southlight Road
  fill(0, 72, 41, 24, TILES.JUNGLE)
  // Clearings where the light gets in
  fill(4, 76, 8, 5, TILES.GRASS)
  fill(26, 84, 9, 6, TILES.GRASS)
  fill(12, 90, 7, 4, TILES.GRASS)
  // The park avenues stay open through the wilds
  fill(8, 72, 3, 24, TILES.ROAD)
  fill(24, 72, 3, 24, TILES.ROAD)
  // A river runs through it, down to the sea
  fill(18, 72, 3, 24, TILES.WATER)

  // Sunfall meadows east of the road
  fill(45, 72, 39, 17, TILES.GRASS)

  // The Shore Road, east to west, with a plaza bridge over the river
  fill(0, 86, 84, 3, TILES.ROAD)
  fill(18, 86, 3, 3, TILES.PLAZA)

  // The wilds end in their own wild beach
  fill(0, 94, 41, 2, TILES.SAND)
  fill(18, 94, 3, 2, TILES.WATER) // the river's mouth stays open

  // Sunfall Shores: the city's beach
  fill(41, 89, 43, 7, TILES.SAND)
  // The Southlight Road comes down to the sand and rests in a plaza pad
  fill(42, 89, 3, 4, TILES.ROAD)
  fill(41, 93, 5, 3, TILES.PLAZA)

  // The Southern Sea
  fill(0, 96, 96, 8, TILES.WATER)

  // The Isle of Tides: a sand ring, a green heart, a grove of old trees
  fill(58, 97, 20, 6, TILES.SAND)
  fill(61, 98, 14, 4, TILES.GRASS)
  fill(64, 99, 6, 2, TILES.JUNGLE)

  // A causeway of plaza stone joins the island to the shore
  fill(66, 94, 3, 4, TILES.PLAZA)
}
