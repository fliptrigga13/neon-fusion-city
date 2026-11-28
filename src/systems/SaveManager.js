import Dexie from 'dexie'
import Creature from '../entities/Creature.js'

const SAVE_KEY = 'nfc_save_v2'
const META_KEY = 'nfc_save_meta'

const db = new Dexie('NeonFusionDB')

db.version(2).stores({
  gameState: 'id, playerX, playerY, currentZone, playtime, timestamp',
  creatures: '++id, slot, storage, speciesId, nickname, level, currentHp, xp',
  inventory: '++id, itemId, quantity',
})

function safeLocalGet(key) {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function safeLocalSet(key, val) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, JSON.stringify(val))
  } catch { /* ignore quota errors */ }
}

function safeLocalRemove(key) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(key)
  } catch { /* ignore */ }
}

export default {
  async saveGame(payload, legacyParty = [], legacyInv = []) {
    const data = payload.player
      ? payload
      : {
          player: payload,
          party: legacyParty,
          box: [],
          inventory: legacyInv,
          cyberdex: { seen: [], caught: [], fusionsCreated: 0 },
          badges: [],
          lootedChests: [],
          defeatedBosses: [],
        }

    const serializedParty = (data.party || []).map(c => (c.serialize ? c.serialize() : c))
    const serializedBox = (data.box || []).map(c => (c.serialize ? c.serialize() : c))
    const invArray = Array.isArray(data.inventory)
      ? data.inventory
      : Object.entries(data.inventory || {}).map(([id, quantity]) => ({ id: Number(id), quantity }))

    const snapshot = {
      version: 2,
      player: {
        x: data.player.x,
        y: data.player.y,
        zone: data.player.zone || 'Downtown Core',
        credits: data.player.credits ?? 200,
        playtime: data.player.playtime ?? 0,
        respawnX: data.player.respawnX ?? data.player.x,
        respawnY: data.player.respawnY ?? data.player.y,
        timeOfDay: data.player.timeOfDay ?? 16.2,
        weatherName: data.player.weatherName ?? 'Partly Cloudy',
      },
      party: serializedParty,
      box: serializedBox,
      inventory: invArray,
      cyberdex: data.cyberdex || { seen: [], caught: [], fusionsCreated: 0 },
      badges: data.badges || [],
      lootedChests: data.lootedChests || [],
      defeatedBosses: data.defeatedBosses || [],
      fishLog: data.fishLog || null,
      activities: data.activities || null,
      sideMissions: data.sideMissions || null,
      timestamp: Date.now(),
    }

    safeLocalSet(SAVE_KEY, snapshot)
    safeLocalSet(META_KEY, {
      credits: snapshot.player.credits,
      badgesCount: snapshot.badges.length,
      dexCount: snapshot.cyberdex.caught?.length || serializedParty.length,
      leadName: serializedParty[0]?.name || 'Voltix',
      leadLevel: serializedParty[0]?.level || 5,
      playtime: snapshot.player.playtime,
      timestamp: snapshot.timestamp,
    })

    try {
      await db.transaction('rw', db.gameState, db.creatures, db.inventory, async () => {
        await db.gameState.clear()
        await db.creatures.clear()
        await db.inventory.clear()

        await db.gameState.put({
          id: 1,
          playerX: snapshot.player.x,
          playerY: snapshot.player.y,
          currentZone: snapshot.player.zone,
          playtime: snapshot.player.playtime,
          timestamp: snapshot.timestamp,
          snapshot,
        })

        let slot = 0
        for (const c of serializedParty) {
          await db.creatures.put({ slot: slot++, storage: 'party', ...c })
        }
        slot = 0
        for (const c of serializedBox) {
          await db.creatures.put({ slot: slot++, storage: 'box', ...c })
        }
        for (const item of invArray) {
          await db.inventory.put({ itemId: item.id, quantity: item.quantity })
        }
      })
    } catch {
      // localStorage fallback already persisted
    }
    return true
  },

  async loadGame() {
    let snapshot = null
    try {
      const state = await db.gameState.get(1)
      if (state?.snapshot) {
        snapshot = state.snapshot
      }
    } catch {
      snapshot = null
    }

    if (!snapshot) {
      snapshot = safeLocalGet(SAVE_KEY)
    }
    if (!snapshot) return null

    return {
      ...snapshot,
      party: (snapshot.party || []).map(raw => Creature.deserialize(raw)).filter(Boolean),
      box: (snapshot.box || []).map(raw => Creature.deserialize(raw)).filter(Boolean),
    }
  },

  hasSaveSync() {
    return Boolean(safeLocalGet(META_KEY) || safeLocalGet(SAVE_KEY))
  },

  getSaveMetaSync() {
    return safeLocalGet(META_KEY)
  },

  async hasSave() {
    if (this.hasSaveSync()) return true
    try {
      const count = await db.gameState.count()
      return count > 0
    } catch {
      return false
    }
  },

  async deleteSave() {
    safeLocalRemove(SAVE_KEY)
    safeLocalRemove(META_KEY)
    try {
      await db.gameState.clear()
      await db.creatures.clear()
      await db.inventory.clear()
    } catch { /* ignore */ }
  },
}
