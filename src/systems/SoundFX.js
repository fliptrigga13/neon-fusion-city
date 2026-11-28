// ─────────────────────────────────────────────
// SoundFX.js — Procedural WebAudio Synthwave Engine & SFX
// Zero external audio assets needed; lazy AudioContext unlock.
// ─────────────────────────────────────────────

const TRACKS = {
  menu: {
    bpm: 108,
    bass: [55, 0, 55, 65.41, 73.42, 0, 65.41, 49, 55, 0, 55, 65.41, 82.41, 73.42, 65.41, 49],
    lead: [220, 0, 261.63, 329.63, 293.66, 0, 261.63, 220, 220, 261.63, 329.63, 392, 329.63, 0, 293.66, 261.63],
  },
  world: {
    bpm: 118,
    bass: [65.41, 65.41, 0, 77.78, 87.31, 0, 73.42, 65.41, 58.27, 58.27, 0, 65.41, 73.42, 0, 87.31, 77.78],
    lead: [261.63, 0, 311.13, 392, 349.23, 0, 311.13, 0, 233.08, 0, 293.66, 349.23, 392, 0, 466.16, 392],
  },
  battle: {
    bpm: 142,
    bass: [82.41, 82.41, 164.81, 82.41, 98, 98, 196, 98, 110, 110, 220, 110, 92.5, 98, 110, 123.47],
    lead: [329.63, 392, 493.88, 659.25, 587.33, 493.88, 392, 440, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88],
  },
  boss: {
    bpm: 152,
    bass: [73.42, 73.42, 146.83, 73.42, 87.31, 87.31, 174.61, 87.31, 98, 98, 196, 98, 110, 116.54, 130.81, 146.83],
    lead: [293.66, 440, 523.25, 587.33, 698.46, 587.33, 523.25, 440, 392, 493.88, 587.33, 783.99, 880, 783.99, 698.46, 587.33],
  },
}

class SoundFXManager {
  constructor() {
    this.ctx = null
    this.master = null
    this.muted = false
    this.currentTrack = null
    this.step = 0
    this.timer = null
    this.isDriving = false
    this.wantedStars = 0
    this.rainNode = null
    this.rainGain = null
    this.noiseBuffer = null

    try {
      if (typeof localStorage !== 'undefined') {
        this.muted = localStorage.getItem('nfc_muted') === '1'
      }
    } catch {
      this.muted = false
    }
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.16
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  unlock() {
    this._ensureCtx()
  }

  toggleMute() {
    this.muted = !this.muted
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('nfc_muted', this.muted ? '1' : '0')
      }
    } catch { /* ignore */ }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.16, this.ctx.currentTime, 0.03)
    }
    return this.muted
  }

  setDrivingIntensity(isDriving, wantedStars = 0) {
    this.isDriving = Boolean(isDriving)
    this.wantedStars = wantedStars || 0
  }

  playMusic(trackName) {
    if (typeof window === 'undefined') return
    if (this.currentTrack === trackName && this.timer) return
    this.stopMusic()
    const track = TRACKS[trackName]
    if (!track) return
    this.currentTrack = trackName
    this.step = 0

    const stepMs = (60 / track.bpm / 2) * 1000
    this.timer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return
      this._playSeqStep(track)
    }, stepMs)
  }

  stopMusic() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.currentTrack = null
  }

  _playSeqStep(track) {
    const ctx = this.ctx
    if (!ctx || !this.master) return
    const now = ctx.currentTime
    const idx = this.step % 16

    // Bass pulse
    const bassFreq = track.bass[idx]
    if (bassFreq > 0) {
      const osc = ctx.createOscillator()
      const filt = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(bassFreq, now)
      filt.type = 'lowpass'
      filt.frequency.setValueAtTime(this.isDriving ? 680 : 420, now)
      gain.gain.setValueAtTime(0.22, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      osc.connect(filt)
      filt.connect(gain)
      gain.connect(this.master)
      osc.start(now)
      osc.stop(now + 0.19)
    }

    // Synth arpeggio lead
    const leadFreq = track.lead[idx]
    if (leadFreq > 0 && (idx % 2 === 0 || this.currentTrack === 'battle' || this.currentTrack === 'boss')) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(leadFreq, now)
      gain.gain.setValueAtTime(this.isDriving ? 0.14 : 0.10, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
      osc.connect(gain)
      gain.connect(this.master)
      osc.start(now)
      osc.stop(now + 0.17)
    }

    // Kick on quarter beats
    if (idx % 4 === 0) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(120, now)
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11)
      gain.gain.setValueAtTime(0.32, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
      osc.connect(gain)
      gain.connect(this.master)
      osc.start(now)
      osc.stop(now + 0.13)
    }

    // Optional police siren chirp during wanted chase
    if (this.wantedStars > 0 && idx % 8 === 0) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(idx === 0 ? 780 : 620, now)
      gain.gain.setValueAtTime(0.05, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
      osc.connect(gain)
      gain.connect(this.master)
      osc.start(now)
      osc.stop(now + 0.16)
    }

    this.step++
  }

  _tone(freq, duration = 0.12, type = 'square', vol = 0.25, slideTo = null) {
    const ctx = this._ensureCtx()
    if (!ctx || !this.master || this.muted) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration)
    gain.gain.setValueAtTime(vol, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(now)
    osc.stop(now + duration + 0.01)
  }

  playSfx(name) {
    if (typeof window === 'undefined' || this.muted) return
    this._ensureCtx()
    switch (name) {
      case 'ui_move':
        this._tone(520, 0.04, 'triangle', 0.15)
        break
      case 'ui_select':
        this._tone(660, 0.06, 'square', 0.18, 880)
        break
      case 'ui_back':
        this._tone(420, 0.07, 'triangle', 0.15, 280)
        break
      case 'hit':
        this._tone(180, 0.14, 'sawtooth', 0.35, 65)
        break
      case 'hit_super':
        this._tone(320, 0.10, 'sawtooth', 0.38, 90)
        setTimeout(() => this._tone(640, 0.14, 'square', 0.28, 220), 60)
        break
      case 'laser':
        this._tone(960, 0.18, 'sawtooth', 0.24, 240)
        break
      case 'capture_throw':
        this._tone(320, 0.18, 'sine', 0.22, 860)
        break
      case 'capture_shake':
        this._tone(240, 0.08, 'triangle', 0.2, 310)
        break
      case 'capture_win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.18, 'square', 0.22), i * 95)
        })
        break
      case 'level_up':
        [440, 554.37, 659.25, 880].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.15, 'triangle', 0.25), i * 80)
        })
        break
      case 'heal':
        [523.25, 659.25, 783.99].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.16, 'sine', 0.24), i * 70)
        })
        break
      case 'fusion':
        [261.63, 329.63, 392, 523.25, 659.25, 1046.5].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.24, 'sawtooth', 0.24, f * 1.15), i * 85)
        })
        break
      case 'horn':
        this._tone(370, 0.16, 'sawtooth', 0.22)
        this._tone(466, 0.16, 'sawtooth', 0.18)
        break
      case 'nitro':
        this._tone(140, 0.26, 'sawtooth', 0.28, 520)
        break
      case 'siren':
        this._tone(740, 0.14, 'sine', 0.18, 920)
        break
      case 'cash':
        this._tone(880, 0.08, 'square', 0.18)
        setTimeout(() => this._tone(1318, 0.14, 'square', 0.2), 65)
        break
      case 'splash':
        this._tone(240, 0.12, 'sine', 0.2, 110)
        setTimeout(() => this._tone(520, 0.08, 'triangle', 0.12, 220), 40)
        break
      case 'bite':
        this._tone(780, 0.07, 'square', 0.22, 980)
        setTimeout(() => this._tone(1120, 0.09, 'square', 0.24, 1340), 75)
        break
      case 'reel':
        this._tone(420, 0.04, 'triangle', 0.12, 540)
        break
      case 'catch':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.16, 'triangle', 0.22), i * 70)
        })
        break
      case 'dash':
        this._tone(340, 0.14, 'sawtooth', 0.22, 920)
        break
      case 'drift_boost':
        this._tone(210, 0.24, 'sawtooth', 0.28, 760)
        setTimeout(() => this._tone(560, 0.16, 'triangle', 0.22, 980), 80)
        break
      case 'scan':
        this._tone(640, 0.08, 'sine', 0.16, 1280)
        setTimeout(() => this._tone(1280, 0.1, 'sine', 0.14, 1680), 65)
        break
      case 'checkpoint':
        this._tone(660, 0.09, 'triangle', 0.2, 880)
        setTimeout(() => this._tone(990, 0.12, 'triangle', 0.2, 1180), 65)
        break
      case 'forage':
        [587.33, 739.99, 880].forEach((f, i) => {
          setTimeout(() => this._tone(f, 0.12, 'sine', 0.18), i * 55)
        })
        break
      case 'thunder':
        this._playThunder()
        break
      default:
        break
    }
  }

  _ensureNoiseBuffer() {
    const ctx = this._ensureCtx()
    if (!ctx) return null
    if (this.noiseBuffer) return this.noiseBuffer
    const len = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1
    }
    this.noiseBuffer = buf
    return buf
  }

  _playThunder() {
    try {
      const ctx = this._ensureCtx()
      const buf = this._ensureNoiseBuffer()
      if (!ctx || !buf || !this.master || this.muted) return
      const now = ctx.currentTime
      const src = ctx.createBufferSource()
      src.buffer = buf
      const filt = ctx.createBiquadFilter()
      filt.type = 'lowpass'
      filt.frequency.setValueAtTime(190, now)
      filt.frequency.exponentialRampToValueAtTime(48, now + 1.6)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.01, now)
      gain.gain.linearRampToValueAtTime(0.55, now + 0.08)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.75)
      src.connect(filt)
      filt.connect(gain)
      gain.connect(this.master)
      src.start(now)
      src.stop(now + 1.8)
      this._tone(48, 0.85, 'sine', 0.35, 28)
    } catch { /* safe ignore */ }
  }

  setRainAmbience(intensity = 0) {
    try {
      if (typeof window === 'undefined') return
      if (intensity <= 0.02 || this.muted) {
        if (this.rainGain && this.ctx) {
          this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15)
        }
        return
      }
      if (!this.ctx) return
      if (!this.rainNode) {
        const buf = this._ensureNoiseBuffer()
        if (!buf) return
        const src = this.ctx.createBufferSource()
        src.buffer = buf
        src.loop = true
        const bp = this.ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 950
        bp.Q.value = 0.65
        const gain = this.ctx.createGain()
        gain.gain.value = 0
        src.connect(bp)
        bp.connect(gain)
        gain.connect(this.master)
        src.start()
        this.rainNode = src
        this.rainGain = gain
      }
      const targetGain = Math.min(0.18, intensity * 0.16)
      this.rainGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.25)
    } catch { /* safe ignore */ }
  }
}

const SoundFX = new SoundFXManager()
export default SoundFX
