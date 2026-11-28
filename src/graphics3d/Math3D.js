// ─────────────────────────────────────────────
// Math3D.js — Fast Float32Array(16) Matrix Math,
// Screen Projection, and Real-Scale 360° Orbit Street Camera Rig
// ─────────────────────────────────────────────

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0)
  out[0] = 1
  out[5] = 1
  out[10] = 1
  out[15] = 1
  return out
}

export function mat4Perspective(fovyRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovyRad / 2)
  const nf = 1 / (near - far)
  out.fill(0)
  out[0] = f / Math.max(0.01, aspect)
  out[5] = f
  out[10] = (far + near) * nf
  out[11] = -1
  out[14] = 2 * far * near * nf
  return out
}

export function mat4Ortho(left, right, bottom, top, near, far, out = new Float32Array(16)) {
  const lr = 1 / (left - right)
  const bt = 1 / (bottom - top)
  const nf = 1 / (near - far)
  out.fill(0)
  out[0] = -2 * lr
  out[5] = -2 * bt
  out[10] = 2 * nf
  out[12] = (left + right) * lr
  out[13] = (top + bottom) * bt
  out[14] = (far + near) * nf
  out[15] = 1
  return out
}

export function mat4LookAt(eye, target, up = [0, 1, 0], out = new Float32Array(16)) {
  const ex = eye[0], ey = eye[1], ez = eye[2]
  let zx = ex - target[0]
  let zy = ey - target[1]
  let zz = ez - target[2]
  let len = Math.hypot(zx, zy, zz)
  if (len < 1e-6) { zz = 1; len = 1 }
  zx /= len; zy /= len; zz /= len

  let xx = up[1] * zz - up[2] * zy
  let xy = up[2] * zx - up[0] * zz
  let xz = up[0] * zy - up[1] * zx
  len = Math.hypot(xx, xy, xz)
  if (len < 1e-6) {
    xx = 1; xy = 0; xz = 0
  } else {
    xx /= len; xy /= len; xz /= len
  }

  const yx = zy * xz - zz * xy
  const yy = zz * xx - zx * xz
  const yz = zx * xy - zy * xx

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0
  out[4] = xy; out[5] = yy; out[6] = yz; out[7] = 0
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0
  out[12] = -(xx * ex + xy * ey + xz * ez)
  out[13] = -(yx * ex + yy * ey + yz * ez)
  out[14] = -(zx * ex + zy * ey + zz * ez)
  out[15] = 1
  return out
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  const res = out === a || out === b ? new Float32Array(16) : out
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3]
    res[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3
    res[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3
    res[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
    res[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
  }
  if (res !== out) out.set(res)
  return out
}

/**
 * Right-handed TRS matrix matching Phaser heading:
 * rotY = 0 -> local +X points East (+X) and local +Z points South (+Z).
 * rotY = +pi/2 -> local +X points South (+Z) and local +Z points West (-X).
 */
export function mat4TRS(tx, ty, tz, rotY = 0, sx = 1, sy = 1, sz = 1, pitchX = 0, rollZ = 0, out = new Float32Array(16)) {
  const cy = Math.cos(rotY), syr = Math.sin(rotY)
  const cx = Math.cos(pitchX), sxr = Math.sin(pitchX)
  const cz = Math.cos(rollZ), szr = Math.sin(rollZ)

  const r00 = cz
  const r10 = szr
  const r20 = 0

  const r01 = -cx * szr
  const r11 = cx * cz
  const r21 = sxr

  const r02 = sxr * szr
  const r12 = -sxr * cz
  const r22 = cx

  out[0] = (cy * r00 - syr * r20) * sx
  out[1] = r10 * sx
  out[2] = (syr * r00 + cy * r20) * sx
  out[3] = 0

  out[4] = (cy * r01 - syr * r21) * sy
  out[5] = r11 * sy
  out[6] = (syr * r01 + cy * r21) * sy
  out[7] = 0

  out[8]  = (cy * r02 - syr * r22) * sz
  out[9]  = r12 * sz
  out[10] = (syr * r02 + cy * r22) * sz
  out[11] = 0

  out[12] = tx
  out[13] = ty
  out[14] = tz
  out[15] = 1
  return out
}

export function projectToScreen(viewProj, x, y, z, width = 960, height = 640) {
  const cx = viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12]
  const cy = viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13]
  const cz = viewProj[2] * x + viewProj[6] * y + viewProj[10] * z + viewProj[14]
  const cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15]

  if (cw <= 0.05) {
    return { x: -9999, y: -9999, visible: false, depth: cw }
  }
  const ndcX = cx / cw
  const ndcY = cy / cw
  const ndcZ = cz / cw

  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    visible: ndcZ >= -1 && ndcZ <= 1.05 && ndcX >= -1.25 && ndcX <= 1.25 && ndcY >= -1.25 && ndcY <= 1.25,
    depth: cw,
  }
}

export const CAMERA_MODES = ['STREET 3D', 'DRONE 3D', 'AERIAL 3D']

export class CameraRig3D {
  constructor() {
    this.modeIndex = 0
    this.yaw = 0 // 0 = looking North (-Z), +pi/2 = East (+X)
    this.zoomScale = 1.0
    this.eye = new Float32Array([16, 2.2, 20])
    this.target = new Float32Array([16, 1.2, 10])
    this.fovDeg = 58
    this.view = new Float32Array(16)
    this.proj = new Float32Array(16)
    this.viewProj = new Float32Array(16)
    this.shakeTime = 0
    this.shakeAmp = 0
    this._initialized = false
  }

  get modeName() {
    return CAMERA_MODES[this.modeIndex]
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length
    return this.modeName
  }

  adjustYaw(deltaRad) {
    this.yaw += deltaRad
  }

  adjustZoom(delta) {
    this.zoomScale = Math.max(0.65, Math.min(1.8, this.zoomScale + delta))
  }

  addShake(amp = 0.22, duration = 0.24) {
    this.shakeAmp = Math.max(this.shakeAmp, amp)
    this.shakeTime = Math.max(this.shakeTime, duration)
  }

  _damp(dt, smooth = 8) {
    return 1 - Math.exp(-smooth * Math.min(0.1, Math.max(0.001, dt)))
  }

  _finalize(aspect) {
    let shakeX = 0, shakeY = 0
    if (this.shakeTime > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeAmp
      shakeY = (Math.random() - 0.5) * this.shakeAmp
    }
    const eyeShaken = [this.eye[0] + shakeX, this.eye[1] + shakeY, this.eye[2]]
    mat4LookAt(eyeShaken, this.target, [0, 1, 0], this.view)
    mat4Perspective((this.fovDeg * Math.PI) / 180, aspect, 0.2, 360, this.proj)
    mat4Multiply(this.proj, this.view, this.viewProj)
  }

  updateWorld(dt, px, pz, heading = 0, speedNorm = 0, isDriving = false, nitro = false, aspect = 1.5) {
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt)

    // While driving in STREET 3D, auto-align yaw smoothly behind vehicle heading
    if (isDriving && this.modeIndex === 0 && speedNorm > 0.08) {
      const goalYaw = heading + Math.PI / 2
      const diff = Math.atan2(Math.sin(goalYaw - this.yaw), Math.cos(goalYaw - this.yaw))
      this.yaw += diff * this._damp(dt, 3.6)
    }

    const fwdX = Math.sin(this.yaw)
    const fwdZ = -Math.cos(this.yaw)
    const zScale = this.zoomScale

    let dist, height, lookAhead, lookY, goalFov

    if (this.modeIndex === 0) {
      // STREET 3D: Real-world human/vehicle 3rd-person street-level perspective
      if (isDriving) {
        dist = (4.1 + speedNorm * 0.65) * zScale
        height = 1.55 * zScale
        lookAhead = 7.5
        lookY = 1.0
        goalFov = 60 + (nitro ? 12 : speedNorm * 4)
      } else {
        dist = 3.35 * zScale
        height = 1.48 * zScale
        lookAhead = 5.8
        lookY = 1.05
        goalFov = 58
      }
    } else if (this.modeIndex === 1) {
      // DRONE 3D: Elevated architectural perspective (rotatable 360)
      dist = 9.5 * zScale
      height = 7.8 * zScale
      lookAhead = 2.0
      lookY = 0.8
      goalFov = 48 + (nitro ? 7 : 0)
    } else {
      // AERIAL 3D: High GTA-2 rooftop perspective
      dist = (5.8 + (isDriving ? 1.5 : 0)) * zScale
      height = (19.5 + (isDriving ? 2.5 : 0)) * zScale
      lookAhead = 0.4
      lookY = 0.3
      goalFov = 42
    }

    const goalEyeX = px - fwdX * dist
    const goalEyeY = height
    const goalEyeZ = pz - fwdZ * dist
    const goalTgtX = px + fwdX * lookAhead
    const goalTgtY = lookY
    const goalTgtZ = pz + fwdZ * lookAhead

    if (!this._initialized) {
      this.eye[0] = goalEyeX; this.eye[1] = goalEyeY; this.eye[2] = goalEyeZ
      this.target[0] = goalTgtX; this.target[1] = goalTgtY; this.target[2] = goalTgtZ
      this.fovDeg = goalFov
      this._initialized = true
    } else {
      const k = this._damp(dt, isDriving ? 8.5 : 11)
      this.eye[0] += (goalEyeX - this.eye[0]) * k
      this.eye[1] += (goalEyeY - this.eye[1]) * k
      this.eye[2] += (goalEyeZ - this.eye[2]) * k
      this.target[0] += (goalTgtX - this.target[0]) * k
      this.target[1] += (goalTgtY - this.target[1]) * k
      this.target[2] += (goalTgtZ - this.target[2]) * k
      this.fovDeg += (goalFov - this.fovDeg) * k
    }

    this._finalize(aspect)
  }

  updateMenu(timeSec, aspect = 1.5) {
    this._initialized = false
    const cx = 46 + Math.sin(timeSec * 0.14) * 20
    const cz = 32 + Math.cos(timeSec * 0.11) * 18
    this.eye[0] = cx
    this.eye[1] = 10.5 + Math.sin(timeSec * 0.26) * 4.5
    this.eye[2] = cz
    this.target[0] = 48 + Math.cos(timeSec * 0.18) * 12
    this.target[1] = 5.5
    this.target[2] = 24 + Math.sin(timeSec * 0.15) * 12
    this.fovDeg = 58
    this._finalize(aspect)
  }

  updateBattle(timeSec, overdriveZoom = 0, aspect = 1.5) {
    this._initialized = false
    const sway = Math.sin(timeSec * 0.42) * 1.35
    const zoom = overdriveZoom * 2.5
    this.eye[0] = -4.6 + sway
    this.eye[1] = 4.2 - zoom * 0.35
    this.eye[2] = 9.8 - zoom
    this.target[0] = 0.6
    this.target[1] = 1.65
    this.target[2] = -0.5
    this.fovDeg = 50 - overdriveZoom * 4
    this._finalize(aspect)
  }

  updateFusion(timeSec, aspect = 1.5) {
    this._initialized = false
    this.eye[0] = 0
    this.eye[1] = 2.0 + Math.sin(timeSec * 0.9) * 0.15
    this.eye[2] = 6.2
    this.target[0] = -0.82
    this.target[1] = 1.45
    this.target[2] = 0
    this.fovDeg = 42
    this._finalize(aspect)
  }
}
