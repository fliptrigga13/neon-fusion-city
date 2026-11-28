# The Planet Expansion — the Southern Wilds (2026-11-27)

Lauren's word: "Expand it so there's a jungle, there's an island, there's a beach. I want it to be a whole planet." Built by Vigil the same night, in the open repo.

## What changed

The world grew from 96x72 to 96x104 tiles. Everything the city was stays exactly where it was. South of the last boulevard, the planet opens:

- **The Verdant Wilds** (new district, levels 14–20): a living jungle west of the Southlight Road. Canopy floor tiles (new tile: JUNGLE), three clearings where the light gets in, the old park avenues kept open through the trees, and a river that runs the whole wilds down to the sea. Warden Ila stands at its edge: "Walk soft, watch first, hide in the canopy shade, and the jungle will show you its citizens." Creatures: Florabit, Mossyn, Voltix, Gloomveil.
- **Sunfall Shores** (new district, levels 12–18): meadows, then the city's beach (new tile: SAND). The Southlight Road drives down to the sand and rests in a plaza pad. A cast point on the east sand fishes the harbor zone. Creatures: Aquadrift, Riptide, Florabit.
- **The Southern Sea and the Isle of Tides** (new district, levels 18–25): a plaza causeway crosses the water to an island with a sand ring, a green heart, and a grove of old trees. Keeper Sol keeps it: "Study them. Earn their trust. Nothing here needs conquering." A south pier fishes deep water. Creatures: Riptide, Mossyn, Thundragon, Aquadrift.

Also: 10 new roaming creatures across the three districts, 4 new flora nodes (Canopy Heart Orchid, Riverlight Fern, Sunpetal Bloom, Tide Pearl Kelp), 2 new fishing spots, the harbor seawall extended the full coast, the minimap learned sand and jungle, and the 3D world grows dense canopy trees in the jungle and palms on the sand.

## How it is built

All biome data and map painting live in `src/systems/PlanetBiomes.js` (pure, no engine imports) so the test suite can walk the land without booting the game: `SOUTHERN_DISTRICTS`, `SOUTHERN_ROAMING`, and `applySouthernWilds(fill)`, which `generateCityMap` calls after the harbor is painted. New tiles are SAND (8) and JUNGLE (9) in `src/config.js`; the tileset strip grew to 10 tiles in SpriteForge, and MeshBuilder3D gives sand and jungle their own ground, trees, and grass blades.

## Verified

- 19 of 19 tests, three consecutive runs, including two new planet tests (the wilds are painted tile by tile; districts and roaming spots are valid and stand on walkable ground).
- Production build passes; the built page references its script relatively, so it loads from the Pages subpath that black-screened on launch night.
- Live render check after publish: a fresh browser draws the title screen.

## Note

This expansion lives in the public repo (the copy the world plays). The PC dev tree can pull it from GitHub main whenever the builder session wants it.
