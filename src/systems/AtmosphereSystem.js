// ─────────────────────────────────────────────
// AtmosphereSystem.js — Continuous 24h Day-Sunset-Night-Dawn
// Celestial Trajectory + 6-State Realistic Weather Simulation
// ─────────────────────────────────────────────

export const WEATHER_TYPES = [
  'Clear',
  'Partly Cloudy',
  'Overcast',
  'Light Rain',
  'Thunderstorm',
  'Morning Fog',
]

const WEATHER_PRESETS = {
  'Clear':         { cloudCover: 0.14, rainIntensity: 0.0,  fogDensity: 0.0075, windStrength: 0.22 },
  'Partly Cloudy': { cloudCover: 0.42, rainIntensity: 0.0,  fogDensity: 0.0090, windStrength: 0.35 },
  'Overcast':      { cloudCover: 0.78, rainIntensity: 0.0,  fogDensity: 0.0120, windStrength: 0.48 },
  'Light Rain':    { cloudCover: 0.88, rainIntensity: 0.45, fogDensity: 0.0145, windStrength: 0.62 },
  'Thunderstorm':  { cloudCover: 1.00, rainIntensity: 1.00, fogDensity: 0.0170, windStrength: 1.00 },
  'Morning Fog':   { cloudCover: 0.55, rainIntensity: 0.0,  fogDensity: 0.0240, windStrength: 0.18 },
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function lerp3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / len, v[1] / len, v[2] / len]
}

export default class AtmosphereSystem {
  constructor(options = {}) {
    this.timeOfDay = options.startHour ?? 17.45 // 17:27 Golden Hour launching into vivid sunset & neon night
    this.timeScale = options.timeScale ?? 0.11 // ~3.6 min full 24h cycle
    this.weatherIndex = options.weatherIndex ?? 1 // 'Partly Cloudy' default so clouds drift across sunlit sky
    this.weatherTimer = 45 + Math.random() * 25

    const preset = WEATHER_PRESETS[this.weatherName]
    this.cloudCover = preset.cloudCover
    this.rainIntensity = preset.rainIntensity
    this.fogDensity = preset.fogDensity
    this.windStrength = preset.windStrength
    this.wetness = preset.rainIntensity > 0 ? 0.8 : 0.0
    this.windOffset = [0, 0]

    this.lightningFlash = 0
    this._lightningCooldown = 3.5
    this._secondaryFlashDelay = -1
    this._thunderDelay = -1
    this._pendingThunder = false
  }

  get weatherName() {
    return WEATHER_TYPES[this.weatherIndex]
  }

  setWeather(name) {
    const idx = WEATHER_TYPES.indexOf(name)
    if (idx !== -1) {
      this.weatherIndex = idx
      this.weatherTimer = 50 + Math.random() * 25
    }
    return this.weatherName
  }

  cycleWeather() {
    this.weatherIndex = (this.weatherIndex + 1) % WEATHER_TYPES.length
    this.weatherTimer = 55 + Math.random() * 25
    if (this.weatherName === 'Thunderstorm') {
      this._lightningCooldown = 0.8
    }
    return this.weatherName
  }

  advanceTime(hours = 3) {
    this.timeOfDay = (this.timeOfDay + hours + 24) % 24
    return this.getClockLabel()
  }

  getClockLabel() {
    const h = Math.floor(this.timeOfDay) % 24
    const m = Math.floor((this.timeOfDay - Math.floor(this.timeOfDay)) * 60)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }

  getPhaseLabel() {
    const h = this.timeOfDay
    if (h >= 5.2 && h < 7.8) return 'Dawn'
    if (h >= 7.8 && h < 17.4) return 'Day'
    if (h >= 17.4 && h < 20.0) return 'Sunset'
    return 'Night'
  }

  update(dtSec = 0.016) {
    const dt = Math.max(0, Math.min(0.25, dtSec))
    this.timeOfDay = (this.timeOfDay + dt * this.timeScale) % 24

    // Natural weather progression every 45-75s
    this.weatherTimer -= dt
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 45 + Math.random() * 30
      const roll = Math.random()
      if (roll < 0.28) this.weatherIndex = 0
      else if (roll < 0.55) this.weatherIndex = 1
      else if (roll < 0.72) this.weatherIndex = 2
      else if (roll < 0.86) this.weatherIndex = 3
      else if (roll < 0.94) this.weatherIndex = 4
      else this.weatherIndex = 5
    }

    const target = WEATHER_PRESETS[this.weatherName]
    const k = 1 - Math.exp(-0.55 * dt)
    this.cloudCover = lerp(this.cloudCover, target.cloudCover, k)
    this.rainIntensity = lerp(this.rainIntensity, target.rainIntensity, k)
    this.fogDensity = lerp(this.fogDensity, target.fogDensity, k)
    this.windStrength = lerp(this.windStrength, target.windStrength, k)

    // Physical puddle accumulation & evaporation
    if (this.rainIntensity > 0.02) {
      this.wetness = clamp(this.wetness + this.rainIntensity * 0.25 * dt, 0, 1)
    } else {
      const dryRate = 0.04 * (1 + (1 - this.cloudCover))
      this.wetness = clamp(this.wetness - dryRate * dt, 0, 1)
    }

    // Drifting wind vector
    this.windOffset[0] += (0.045 + this.windStrength * 0.085) * dt
    this.windOffset[1] += (0.02 + this.windStrength * 0.04) * dt

    // Thunderstorm double-flicker lightning + delayed thunderclap
    this._pendingThunder = false
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2)
    }
    if (this._secondaryFlashDelay > 0) {
      this._secondaryFlashDelay -= dt
      if (this._secondaryFlashDelay <= 0) {
        this.lightningFlash = 0.72
      }
    }
    if (this._thunderDelay > 0) {
      this._thunderDelay -= dt
      if (this._thunderDelay <= 0) {
        this._pendingThunder = true
      }
    }

    if (this.weatherName === 'Thunderstorm') {
      this._lightningCooldown -= dt
      if (this._lightningCooldown <= 0) {
        this.lightningFlash = 1.0
        this._secondaryFlashDelay = 0.14
        this._thunderDelay = 0.4 + Math.random() * 0.9
        this._lightningCooldown = 4.5 + Math.random() * 6.5
      }
    } else {
      this._lightningCooldown = 2.0
    }

    return this.getState()
  }

  getState() {
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2
    const sunDir = normalize3([Math.cos(sunAngle), Math.sin(sunAngle), -0.35])
    const moonDir = normalize3([-sunDir[0], -sunDir[1], 0.35])
    const sunElev = sunDir[1]

    // Smooth transitions: 0 = full bright day, 1 = deep night
    const nightFactor = smoothstep(0.18, -0.14, sunElev)
    const sunsetFactor = Math.exp(-Math.pow((sunElev - 0.04) / 0.16, 2))
    const stormFade = clamp((this.cloudCover - 0.44) * 1.18, 0, 0.72)

    // Base Sky Gradients (Shinkai Sapphire Day -> Crimson/Gold Sunset -> Cyberpunk Violet/Indigo Night)
    const dayZenith = [0.06, 0.34, 0.90]
    const dayMid    = [0.24, 0.66, 1.00]
    const dayHoriz  = [0.66, 0.88, 1.00]

    const sunZenith = [0.20, 0.14, 0.54]
    const sunMid    = [0.94, 0.30, 0.44]
    const sunHoriz  = [1.00, 0.58, 0.18]

    const nightZenith = [0.018, 0.024, 0.105]
    const nightMid    = [0.065, 0.045, 0.215]
    const nightHoriz  = [0.16, 0.08, 0.30]

    let zenithCol = lerp3(dayZenith, nightZenith, nightFactor)
    let midCol = lerp3(dayMid, nightMid, nightFactor)
    let horizonCol = lerp3(dayHoriz, nightHoriz, nightFactor)

    // Blend golden hour Sunset / Dawn glow
    const sunBlend = sunsetFactor * 0.88 * (1 - stormFade * 0.65)
    zenithCol = lerp3(zenithCol, sunZenith, sunBlend * 0.68)
    midCol = lerp3(midCol, sunMid, sunBlend * 0.88)
    horizonCol = lerp3(horizonCol, sunHoriz, sunBlend)

    // Mood-shift during Overcast / Storm (cinematic indigo-teal instead of flat grey)
    const stormSky = lerp3([0.24, 0.34, 0.50], [0.06, 0.07, 0.18], nightFactor)
    zenithCol = lerp3(zenithCol, stormSky, stormFade * 0.70)
    midCol = lerp3(midCol, stormSky, stormFade * 0.76)
    horizonCol = lerp3(horizonCol, lerp3(stormSky, [0.40, 0.48, 0.62], 1 - nightFactor), stormFade * 0.68)

    // Directional Sun/Moon Light (crisp warm daylight vs cool indigo moonlight)
    const dayLight = lerp3([1.30, 1.18, 1.00], [1.32, 0.68, 0.32], sunsetFactor)
    const moonLight = [0.42, 0.52, 0.88]
    let lightColor = lerp3(dayLight, moonLight, nightFactor)
    lightColor = lerp3(lightColor, [0.44, 0.50, 0.64], stormFade * 0.58)

    const useSun = nightFactor < 0.7
    const rawLight = useSun ? sunDir : moonDir
    const lightDir = normalize3([rawLight[0], Math.max(0.22, rawLight[1]), rawLight[2]])

    let hemiSky = lerp3([0.42, 0.62, 0.92], [0.13, 0.14, 0.34], nightFactor)
    hemiSky = lerp3(hemiSky, [0.58, 0.34, 0.60], sunsetFactor * 0.45)
    hemiSky = lerp3(hemiSky, lerp3([0.34, 0.42, 0.54], [0.09, 0.11, 0.22], nightFactor), stormFade * 0.52)
    const hemiGround = lerp3([0.22, 0.18, 0.17], [0.11, 0.06, 0.16], nightFactor)
    const exposure = lerp(1.04, 1.24, nightFactor)

    // Fog blends smoothly toward horizon color
    const fogColor = lerp3(horizonCol, [0.11, 0.06, 0.22], nightFactor * 0.48)

    return {
      timeOfDay: this.timeOfDay,
      clockLabel: this.getClockLabel(),
      phaseLabel: this.getPhaseLabel(),
      weatherName: this.weatherName,
      sunDir,
      moonDir,
      lightDir,
      lightColor,
      hemiSky,
      hemiGround,
      zenithCol,
      midCol,
      horizonCol,
      fogColor,
      fogDensity: this.fogDensity,
      nightFactor,
      sunsetFactor,
      cloudCover: this.cloudCover,
      rainIntensity: this.rainIntensity,
      wetness: this.wetness,
      windStrength: this.windStrength,
      windOffset: [...this.windOffset],
      lightningFlash: this.lightningFlash,
      triggerThunder: this._pendingThunder,
      exposure,
    }
  }
}
