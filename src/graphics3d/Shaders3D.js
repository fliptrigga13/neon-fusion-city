// ─────────────────────────────────────────────
// Shaders3D.js — WebGL2 (#version 300 es) GLSL Shaders:
// Dynamic 24h Rayleigh Sky + FBM Drifting Clouds + Sun/Moon/Stars,
// HDR World + Day/Night Glass + Wet Puddle Reflections + Lightning,
// Wind-Reactive Grass, Slanted 3D Rain Streaks & ACES HDR Composite
// ─────────────────────────────────────────────

export const SHADOW_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 4) in float aMatType;
layout(location = 5) in float aSeed;

uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform float uTime;
uniform float uWindStrength;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (aMatType > 4.5 && aMatType < 5.5) {
    float swayAmp = (0.015 + uWindStrength * 0.045) * max(0.0, wp.y - 0.55);
    wp.x += sin(uTime * 1.9 + wp.z * 0.8 + aSeed * 12.0) * swayAmp;
    wp.z += cos(uTime * 1.5 + wp.x * 0.7 + aSeed * 9.0) * swayAmp * 0.7;
  }
  gl_Position = uLightViewProj * wp;
}
`

export const SHADOW_FRAG = `#version 300 es
precision highp float;
void main() {}
`

export const QUAD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;

uniform float uTime;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uAspect;
uniform float uTanHalfFov;

uniform vec3 uZenithCol;
uniform vec3 uMidCol;
uniform vec3 uHorizonCol;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uMoonDir;
uniform float uNightFactor;
uniform float uCloudCover;
uniform float uLightning;
uniform vec2 uWindOffset;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.04 + vec2(13.7, 29.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 ray = normalize(uCamForward + uCamRight * (ndc.x * uAspect * uTanHalfFov) + uCamUp * (ndc.y * uTanHalfFov));
  float upH = clamp(ray.y, 0.0, 1.0);

  // Atmospheric gradient: horizon -> mid -> zenith + cyberpunk megacity horizon dome glow
  vec3 col = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.28, upH));
  col = mix(col, uZenithCol, smoothstep(0.22, 0.88, upH));
  float cityBand = exp(-max(ray.y, 0.0) * 6.0) * smoothstep(0.08, 0.85, uNightFactor);
  float azMix = 0.5 + 0.5 * sin(atan(ray.z, ray.x) * 2.0 + 0.8);
  vec3 cityGlow = mix(vec3(0.68, 0.14, 0.58), vec3(0.08, 0.48, 0.78), azMix);
  col += cityGlow * cityBand * 0.55;

  // Solar Mie scattering + soft crepuscular sunbeams + crisp Sun Disc
  float sunVis = smoothstep(-0.08, 0.12, uSunDir.y) * (1.0 - uCloudCover * 0.72);
  if (sunVis > 0.01) {
    float sDot = max(dot(ray, normalize(uSunDir)), 0.0);
    float mie = pow(max(sDot, 0.0001), 10.0) * 0.42 + pow(max(sDot, 0.0001), 96.0) * 0.75;
    float rayAng = atan(ray.y - uSunDir.y, ray.x - uSunDir.x);
    float rays = 0.55 + 0.45 * sin(rayAng * 10.0 + uTime * 0.25);
    col += uSunCol * pow(max(sDot, 0.0001), 4.0) * rays * 0.24 * sunVis;
    col += uSunCol * mie * sunVis;
    float disc = smoothstep(0.9982, 0.9994, sDot);
    col = mix(col, uSunCol * 2.1, disc * sunVis);
  }

  // Nighttime Starfield (fades out behind clouds or daylight)
  float starVis = smoothstep(0.25, 0.85, uNightFactor) * (1.0 - uCloudCover * 0.85);
  if (ray.y > 0.03 && starVis > 0.01) {
    vec2 starUv = vec2(atan(ray.z, ray.x) * 46.0, ray.y * 68.0);
    vec2 cell = floor(starUv);
    vec2 f = fract(starUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.962) {
      float twinkle = 0.55 + 0.45 * sin(uTime * 2.8 + rnd * 40.0);
      float star = smoothstep(0.22, 0.02, length(f)) * twinkle * starVis;
      col += vec3(0.82, 0.90, 1.0) * star;
    }
  }

  // Silver Moon Disc + Lunar Halo
  float moonVis = smoothstep(-0.04, 0.18, uMoonDir.y) * uNightFactor * (1.0 - uCloudCover * 0.75);
  if (moonVis > 0.01) {
    float mDot = max(dot(ray, normalize(uMoonDir)), 0.0);
    col += vec3(0.32, 0.42, 0.65) * pow(max(mDot, 0.0001), 32.0) * 0.4 * moonVis;
    if (mDot > 0.9972) {
      float rim = smoothstep(0.9972, 0.9984, mDot);
      float crater = 0.82 + 0.25 * vnoise(ray.xy * 110.0);
      col = mix(col, vec3(0.88, 0.93, 1.0) * crater, rim * moonVis);
    }
  }

  // Procedural 5-Octave FBM Cumulus + High Cirrus Cloud Deck
  if (ray.y > 0.012) {
    vec2 cloudUv = (ray.xz / max(0.08, ray.y + 0.14)) * 0.48 + uWindOffset;
    float n = fbm(cloudUv) * 0.78 + vnoise(cloudUv * 3.8 + uWindOffset * 1.4) * 0.22;
    float cirrus = vnoise(cloudUv * vec2(1.4, 3.6) - uWindOffset * 0.6);
    float thresh = mix(0.66, 0.24, uCloudCover);
    float density = smoothstep(thresh, thresh + 0.28, n) * smoothstep(0.012, 0.18, ray.y);
    float cirrusD = smoothstep(0.58, 0.90, cirrus) * (0.18 + 0.15 * uCloudCover) * smoothstep(0.04, 0.25, ray.y);

    float sAlign = clamp(dot(ray, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
    float silver = pow(max(dot(ray, normalize(uSunDir)), 0.0001), 6.0) * (1.0 - density * 0.45);
    vec3 cloudDay = mix(vec3(0.76, 0.84, 0.95), vec3(1.0, 0.97, 0.92), sAlign) + uSunCol * silver * 0.48;
    vec3 cloudSunset = mix(vec3(0.62, 0.30, 0.54), vec3(1.0, 0.62, 0.36) * 1.18, sAlign);
    vec3 cloudNight = mix(vec3(0.10, 0.07, 0.22), vec3(0.28, 0.14, 0.36), sAlign);
    vec3 cloudCol = mix(cloudDay, cloudNight, uNightFactor);
    float sunsetAmt = smoothstep(0.28, 0.0, abs(uSunDir.y)) * (1.0 - uCloudCover * 0.4);
    cloudCol = mix(cloudCol, cloudSunset, sunsetAmt * 0.80);
    cloudCol *= mix(1.0, 0.68, smoothstep(0.55, 1.0, uCloudCover));
    cloudCol += vec3(0.70, 0.82, 1.0) * uLightning * 1.15;

    float totalDensity = clamp(density * (0.48 + 0.48 * uCloudCover) + cirrusD, 0.0, 0.96);
    col = mix(col, cloudCol, totalDensity);
  }

  // Horizon atmospheric lightning flash
  col += vec3(0.45, 0.58, 0.85) * uLightning * 0.35;

  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  fragColor = vec4(col, 1.0);
  brightColor = vec4(col * smoothstep(0.92, 1.85, lum), 1.0);
}
`

export const WORLD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aEmissive;
layout(location = 4) in float aMatType;
layout(location = 5) in float aSeed;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform mat4 uLightViewProj;
uniform float uTime;
uniform float uWindStrength;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vEmissive;
out float vMatType;
out float vSeed;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (aMatType > 4.5 && aMatType < 5.5) {
    float swayAmp = (0.015 + uWindStrength * 0.045) * max(0.0, wp.y - 0.55);
    wp.x += sin(uTime * 1.9 + wp.z * 0.8 + aSeed * 12.0) * swayAmp;
    wp.z += cos(uTime * 1.5 + wp.x * 0.7 + aSeed * 9.0) * swayAmp * 0.7;
  }
  vWorldPos = wp.xyz;
  vNormal = normalize(uNormalMat * aNormal);
  vColor = aColor;
  vEmissive = aEmissive;
  vMatType = aMatType;
  vSeed = aSeed;
  vShadowCoord = uLightViewProj * wp;
  gl_Position = uViewProj * wp;
}
`

export const WORLD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vEmissive;
in float vMatType;
in float vSeed;
in vec4 vShadowCoord;

uniform vec3 uCamPos;
uniform vec3 uPlayerPos;
uniform float uOcclusionCutout;
uniform float uTime;
uniform float uNightFactor;
uniform float uWetness;
uniform float uRainIntensity;
uniform float uLightning;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform vec3 uZenithCol;
uniform vec3 uMidCol;
uniform vec3 uHorizonCol;
uniform vec3 uColorTint;
uniform float uHitFlash;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform sampler2D uShadowMap;
uniform float uShadowEnabled;
uniform int uLightCount;
uniform vec4 uLightPosRadius[16];
uniform vec4 uLightColorIntensity[16];

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

vec3 sampleSkyReflection(vec3 R) {
  float h = clamp(R.y, 0.0, 1.0);
  vec3 sky = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.28, h));
  sky = mix(sky, uZenithCol, smoothstep(0.22, 0.85, h));
  float sDot = max(dot(normalize(R), normalize(uSunDir)), 0.0);
  sky += uSunColor * pow(max(sDot, 0.0001), 24.0) * 0.55;
  return sky;
}

float calcShadow(vec4 sc, vec3 N, vec3 L) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 proj = sc.xyz / max(0.0001, sc.w);
  proj = proj * 0.5 + 0.5;
  if (proj.z >= 1.0 || proj.z <= 0.0) return 1.0;
  float edge = smoothstep(0.0, 0.07, proj.x) * smoothstep(1.0, 0.93, proj.x)
             * smoothstep(0.0, 0.07, proj.y) * smoothstep(1.0, 0.93, proj.y);
  if (edge < 0.01) return 1.0;

  float bias = max(0.0018 * (1.0 - max(dot(N, L), 0.0)), 0.0005);
  float texel = 1.0 / 1024.0;
  float lit = 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2(-0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2( 0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2(-0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2( 0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  lit *= 0.25;
  return mix(1.0, lit, edge);
}

float bayer4x4(vec2 fragCoord) {
  int x = int(mod(fragCoord.x, 4.0));
  int y = int(mod(fragCoord.y, 4.0));
  int idx = y * 4 + x;
  float m[16] = float[16](
    0.0, 8.0, 2.0, 10.0,
    12.0, 4.0, 14.0, 6.0,
    3.0, 11.0, 1.0, 9.0,
    15.0, 7.0, 13.0, 5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);

  if (uOcclusionCutout > 0.25 && vMatType > 0.5 && vMatType < 2.5 && vWorldPos.y > 1.85) {
    vec3 seg = uPlayerPos + vec3(0.0, 0.45, 0.0) - uCamPos;
    float segLenSq = max(0.001, dot(seg, seg));
    float t = clamp(dot(vWorldPos - uCamPos, seg) / segLenSq, 0.0, 1.0);
    float cutRadius = mix(1.05, 1.9, clamp(uOcclusionCutout, 0.0, 1.0));
    if (t > 0.05 && t < 0.94) {
      vec3 closest = uCamPos + seg * t;
      float d = length(vWorldPos - closest);
      if (d < cutRadius) {
        float thresh = smoothstep(0.30, cutRadius, d);
        if (bayer4x4(gl_FragCoord.xy) > thresh * 0.25) {
          discard;
        }
      }
    }
  }

  vec3 baseCol = vColor * uColorTint;
  float emissiveOut = vEmissive;
  float specPower = 24.0;
  float specStrength = 0.20;
  float fresnelClearcoat = 0.0;

  // Material 0: Warm Architectural Stone Pavers, Concrete, Timber & Tree Bark
  if (vMatType < 0.5) {
    float grain = valueNoise(vWorldPos.xz * 8.0 + vWorldPos.y * 5.0);
    if (abs(N.y) > 0.72) {
      vec2 tileUv = vWorldPos.xz * 2.0;
      vec2 f = fract(tileUv);
      vec2 cell = floor(tileUv);
      float seam = step(0.045, f.x) * step(f.x, 0.955) * step(0.045, f.y) * step(f.y, 0.955);
      float tv = hash21(cell);
      vec3 stoneTint = mix(vec3(0.98, 0.95, 0.90), vec3(0.88, 0.91, 0.98), tv);
      float tileVar = 0.92 + 0.14 * tv;
      baseCol *= stoneTint * mix(0.76, tileVar, seam) * (0.93 + grain * 0.14);
      float micro = (grain - 0.5) * 0.07;
      N = normalize(N + vec3(micro, 0.0, -micro));
      float wetSidewalk = uWetness * (1.0 - 0.25 * uNightFactor);
      baseCol *= (1.0 - 0.12 * wetSidewalk);
      vec3 wetBounce = mix(vec3(0.08, 0.68, 0.92), vec3(0.92, 0.22, 0.62), valueNoise(vWorldPos.xz * 0.5)) * uNightFactor * wetSidewalk * 0.22;
      baseCol += wetBounce;
      specPower = mix(24.0, 92.0, wetSidewalk);
      specStrength = mix(0.14, 0.72, wetSidewalk);
    } else {
      float wallForm = valueNoise(vec2((vWorldPos.x + vWorldPos.z) * 4.5, vWorldPos.y * 2.2));
      float rib = valueNoise(vec2((vWorldPos.x + vWorldPos.z) * 14.0, vWorldPos.y * 1.4));
      baseCol *= (0.85 + wallForm * 0.18 + rib * 0.10);
      specPower = 24.0;
      specStrength = 0.16;
    }
  }
  // Material 1: 4-Style Architectural Curtain-Wall Glass + High-Rise Window Grids + Sky Reflections
  else if (vMatType > 0.5 && vMatType < 1.5) {
    if (abs(N.y) < 0.65) {
      float bSeed = floor(vSeed * 100.0 + 0.5) * 0.01;
      float archStyle = floor(mod(bSeed * 100.0, 4.0));
      vec2 wCoord = abs(N.x) > 0.5 ? vWorldPos.zy : vWorldPos.xy;
      vec2 gridScale = archStyle < 0.5 ? vec2(3.1, 3.6)
        : archStyle < 1.5 ? vec2(4.2, 3.2)
        : archStyle < 2.5 ? vec2(3.6, 3.8)
        : vec2(2.7, 2.8);
      vec2 parallax = vec2(abs(N.x) > 0.5 ? V.z : V.x, V.y) * (0.16 / max(0.35, abs(dot(N, V))));
      vec2 grid = wCoord * gridScale;
      vec2 roomGrid = grid + parallax * 0.35;
      vec2 cell = floor(roomGrid);
      vec2 f = fract(grid);
      vec2 rf = fract(roomGrid);

      float padX = archStyle < 0.5 ? 0.07 : archStyle < 1.5 ? 0.15 : 0.11;
      float padY = archStyle < 0.5 ? 0.18 : archStyle < 2.5 ? 0.14 : 0.11;
      float inWindow = step(padX, f.x) * step(f.x, 1.0 - padX) * step(padY, f.y) * step(f.y, 1.0 - padY);
      float lit = step(archStyle < 2.5 && archStyle >= 1.5 ? 0.44 : 0.52, hash21(cell + vec2(bSeed * 31.0, bSeed * 17.0)));
      float warmAlt = hash21(cell * 1.7 + bSeed);
      float roomGrad = 0.62 + 0.48 * (1.0 - rf.y);
      vec3 winCol = warmAlt < 0.34 ? vec3(1.0, 0.76, 0.36)
        : warmAlt < 0.58 ? vec3(1.0, 0.42, 0.54)
        : warmAlt < 0.80 ? vec3(0.18, 0.88, 1.0)
        : vec3(1.0, 0.90, 0.72);

      vec3 R = reflect(-V, N);
      vec3 envRef = sampleSkyReflection(R);
      float fres = 0.16 + 0.84 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.0);

      vec3 mullionBase = archStyle < 1.5 ? vec3(0.12, 0.15, 0.22) : archStyle < 2.5 ? vec3(0.20, 0.18, 0.22) : vec3(0.08, 0.10, 0.16);
      vec3 mullionCol = mix(mullionBase, vec3(0.04, 0.05, 0.10), uNightFactor);
      float floorBand = smoothstep(0.90, 0.98, fract(vWorldPos.y * 0.65));
      mullionCol = mix(mullionCol, vec3(0.32, 0.36, 0.46), floorBand * 0.45 * (1.0 - uNightFactor * 0.65));
      vec3 baseRoom = mix(vec3(0.06, 0.11, 0.20), vec3(0.025, 0.035, 0.09), uNightFactor) * (0.72 + 0.52 * warmAlt);
      vec3 roomTint = mix(baseRoom, vColor * 0.24, 0.35);
      vec3 glassDay = mix(roomTint, envRef * 1.32, fres);
      vec3 glassCol = mix(mullionCol, glassDay, inWindow);

      float winOn = inWindow * lit * mix(0.04, 1.0, uNightFactor);
      baseCol = mix(glassCol, winCol * roomGrad, winOn);
      emissiveOut = winOn * 0.58 * roomGrad;
      specPower = 112.0;
      specStrength = mix(1.35, 0.88, uNightFactor) * inWindow;

      float band = step(3.2, vWorldPos.y) * step(vWorldPos.y, 4.0) * step(0.55, bSeed);
      if (band > 0.5) {
        float scan = 0.55 + 0.45 * sin((wCoord.x * 3.5) - uTime * 2.8 + bSeed * 12.0);
        baseCol = mix(baseCol, vColor * (0.95 + 0.42 * scan), 0.82);
        emissiveOut = max(emissiveOut, 0.84 * scan * mix(0.45, 1.0, uNightFactor));
      }
    } else {
      baseCol = mix(vec3(0.22, 0.24, 0.32), vec3(0.06, 0.07, 0.13), uNightFactor);
      emissiveOut = 0.01;
    }
  }
  // Material 2: Deep Charcoal-Indigo Tarmac Asphalt & Vivid Wet Neon Puddle Reflections
  else if (vMatType > 1.5 && vMatType < 2.5) {
    float grain = (valueNoise(vWorldPos.xz * 14.0) - 0.5) * 0.042;
    float agg = valueNoise(vWorldPos.xz * 3.8) * 0.022;
    float puddle = smoothstep(0.36, 0.64, valueNoise(vWorldPos.xz * 0.58));
    float wet = uWetness * (0.34 + 0.66 * puddle);
    baseCol = mix(vec3(0.092, 0.102, 0.132), vec3(0.032, 0.038, 0.072), uNightFactor) + grain + agg;
    baseCol *= (1.0 - 0.40 * puddle * uWetness);
    specPower = mix(16.0, 136.0, wet);
    specStrength = mix(0.12, 1.95, wet);

    vec2 pNorm = vec2(
      (valueNoise(vWorldPos.xz * 4.2 + uTime * 0.45) - 0.5) * 0.04,
      (valueNoise(vWorldPos.xz * 4.2 - uTime * 0.35) - 0.5) * 0.04
    );
    if (uRainIntensity > 0.06 && puddle > 0.25) {
      vec2 rCell = floor(vWorldPos.xz * 2.8);
      vec2 rUv = fract(vWorldPos.xz * 2.8) - 0.5;
      float rSeed = hash21(rCell);
      float phase = fract(uTime * 1.45 + rSeed);
      float distR = length(rUv);
      float ring = sin((distR - phase * 0.46) * 44.0) * smoothstep(0.46, 0.05, abs(distR - phase * 0.46)) * (1.0 - phase);
      pNorm += normalize(rUv + vec2(0.0001)) * ring * 0.09 * uRainIntensity;
    }
    N = normalize(N + vec3(pNorm.x * wet, 0.0, pNorm.y * wet));
    vec3 R = reflect(-V, N);
    float fres = 0.05 + 0.95 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 4.0);
    vec3 envRef = sampleSkyReflection(R);
    float neonPatch = valueNoise(vWorldPos.xz * 0.42);
    vec3 streetNeon = neonPatch < 0.28 ? vec3(0.04, 0.92, 1.0)
      : neonPatch < 0.56 ? vec3(1.0, 0.14, 0.62)
      : neonPatch < 0.78 ? vec3(1.0, 0.68, 0.14)
      : vec3(0.64, 0.26, 1.0);
    vec3 wetTint = mix(envRef * 0.90, envRef * 0.76 + streetNeon * 0.62, max(0.25, uNightFactor) * (0.38 + 0.62 * puddle));
    baseCol = mix(baseCol, wetTint, fres * wet * 0.90);
    emissiveOut = max(emissiveOut, dot(streetNeon, vec3(0.2, 0.2, 0.2)) * 0.12 + puddle * wet * uNightFactor * 0.24);
  }
  // Material 3: Crystal Turquoise-Emerald Caustic Water with Sky Reflection
  else if (vMatType > 2.5 && vMatType < 3.5) {
    float t1 = uTime * 1.65;
    float w1 = sin(vWorldPos.x * 3.1 + t1) * cos(vWorldPos.z * 2.7 - t1 * 0.8);
    float w2 = sin((vWorldPos.x * 0.7 - vWorldPos.z * 0.9) * 5.2 + t1 * 1.3);
    float w3 = valueNoise(vWorldPos.xz * 3.6 + vec2(t1 * 0.4, -t1 * 0.3)) - 0.5;
    float caustic = pow(max(0.5 + 0.5 * sin(vWorldPos.x * 5.6 + w2 * 1.9) * cos(vWorldPos.z * 5.4 - t1 * 1.5), 0.0001), 3.0);
    N = normalize(vec3((w1 + w2) * 0.09 + w3 * 0.07, 1.0, (w1 - w2) * 0.09 - w3 * 0.07));
    float fresnel = 0.06 + 0.94 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.5);
    vec3 R = reflect(-V, N);
    vec3 skyRef = sampleSkyReflection(R);
    vec3 deepWater = mix(vec3(0.02, 0.28, 0.46), vec3(0.015, 0.09, 0.25), uNightFactor);
    vec3 shallowCaustic = mix(vec3(0.12, 0.86, 0.88), vec3(0.06, 0.62, 0.84), uNightFactor);
    vec3 waterBody = mix(deepWater, shallowCaustic, caustic * 0.54);
    baseCol = mix(waterBody, skyRef * 0.95, clamp(fresnel * 0.82, 0.0, 0.90));
    emissiveOut = (caustic * 0.14 + fresnel * 0.18) * mix(0.28, 0.98, uNightFactor);
    specPower = 148.0;
    specStrength = 2.05;
  }
  // Material 4: Saturated Neon Glass & Glowing Lanterns
  else if (vMatType > 3.5 && vMatType < 4.5) {
    float facing = max(dot(N, V), 0.0);
    float whiteCore = smoothstep(0.55, 0.98, facing) * smoothstep(0.70, 1.50, vEmissive);
    baseCol = mix(baseCol * 1.18, vec3(1.0, 0.99, 0.97), whiteCore * 0.12 * mix(0.45, 1.0, uNightFactor));
    emissiveOut = vEmissive * mix(0.65, 1.32, uNightFactor);
    specPower = 54.0;
    specStrength = 0.60;
  }
  // Material 5: Backlit Subsurface-Scattering Sakura Blossoms & Leaf Foliage
  else if (vMatType > 4.5 && vMatType < 5.5) {
    float leafMacro = valueNoise(vWorldPos.xz * 4.5 + vWorldPos.y * 3.0);
    float leafMid = valueNoise(vWorldPos.xz * 12.5 - vWorldPos.y * 7.5);
    float leafMicro = valueNoise(vWorldPos.xz * 28.0 + vWorldPos.y * 14.0);
    N = normalize(N + vec3((leafMicro - 0.5) * 0.48, (leafMid - 0.5) * 0.26, (leafMid - 0.5) * 0.48));
    float dapple = smoothstep(0.22, 0.84, leafMacro * 0.45 + leafMid * 0.35 + leafMicro * 0.20);
    baseCol *= (0.80 + dapple * 0.38);
    emissiveOut = max(vEmissive * mix(0.14, 0.52, uNightFactor), 0.10 * uNightFactor);
    specPower = 24.0;
    specStrength = 0.12;
  }
  // Material 6: Clearcoat Automotive Lacquer & Brushed Metal
  else {
    vec3 R = reflect(-V, N);
    vec3 envRef = sampleSkyReflection(R);
    float fres = 0.08 + 0.92 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 4.0);
    baseCol = mix(baseCol, envRef * 1.08, fres * 0.44);
    specPower = 120.0;
    specStrength = 1.45;
    fresnelClearcoat = fres;
  }

  // Sun/Moon Directional Lighting + 3x3 PCF Real-Time Shadow Map
  vec3 lDir = normalize(uSunDir);
  float rawNdl = dot(N, lDir);
  float ndl = (vMatType > 4.5 && vMatType < 5.5) ? max(rawNdl * 0.7 + 0.3, 0.0) : max(rawNdl, 0.0);
  float shadowFactor = calcShadow(vShadowCoord, N, lDir);
  vec3 hemi = mix(uHemiGround, uHemiSky, N.y * 0.5 + 0.5);
  vec3 litColor = baseCol * (hemi + uSunColor * ndl * shadowFactor * 1.05);

  if (vMatType > 4.5 && vMatType < 5.5) {
    float backScatter = pow(max(dot(V, -lDir), 0.0001), 2.8) * (0.42 + 0.58 * shadowFactor);
    litColor += baseCol * uSunColor * backScatter * 0.52;
  } else if (vMatType < 0.5) {
    float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.6);
    litColor += uHemiSky * rim * 0.18;
  } else if (fresnelClearcoat > 0.0) {
    litColor += sampleSkyReflection(reflect(-V, N)) * fresnelClearcoat * 0.25;
  }

  // Sun/Moon Specular Glint (masked in cast shadows)
  vec3 Hsun = normalize(lDir + V);
  float sunSpec = pow(max(dot(N, Hsun), 0.0001), specPower) * specStrength * shadowFactor;
  litColor += uSunColor * sunSpec * 0.72;

  // Dynamic Point Lights
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uLightPosRadius[i].xyz;
    float radius = max(0.1, uLightPosRadius[i].w);
    vec3 lCol = uLightColorIntensity[i].rgb * uLightColorIntensity[i].w;

    vec3 toLight = lPos - vWorldPos;
    float dist = length(toLight);
    if (dist < radius) {
      vec3 L = toLight / max(0.001, dist);
      float att = pow(max(1.0 - dist / radius, 0.0001), 1.8);
      float diff = max(dot(N, L), 0.0);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0001), specPower) * specStrength;
      litColor += (baseCol * diff * 0.92 + vec3(spec)) * lCol * att;
    }
  }

  // Ground-Contact Crevice AO
  float groundAO = abs(N.y) < 0.55 ? mix(0.44, 1.0, smoothstep(0.0, 0.85, vWorldPos.y)) : 1.0;

  // Emissive HDR + Lightning Flash + Hit Flash
  vec3 totalCol = litColor * groundAO + baseCol * emissiveOut * 1.28;
  totalCol += baseCol * uLightning * vec3(0.75, 0.85, 1.0) * 0.70;
  totalCol = mix(totalCol, vec3(1.85, 1.92, 2.0), uHitFlash);

  // Aerial Perspective Fog with Subtle Solar Mie Inscatter
  vec3 viewDir = normalize(vWorldPos - uCamPos);
  float viewDist = length(uCamPos - vWorldPos);
  float heightMist = exp(-max(0.0, vWorldPos.y) * 0.14);
  float fogFactor = 1.0 - exp(-pow(max(viewDist * uFogDensity * (0.75 + 0.40 * heightMist), 0.0001), 1.45));
  float inscatter = pow(max(dot(viewDir, lDir), 0.0001), 6.0) * (1.0 - uNightFactor);
  vec3 finalFog = uFogColor + uSunColor * inscatter * 0.22;
  totalCol = mix(totalCol, finalFog, clamp(fogFactor, 0.0, 0.90));

  float lum = dot(totalCol, vec3(0.2126, 0.7152, 0.0722));
  fragColor = vec4(totalCol, 1.0);
  brightColor = vec4(totalCol * smoothstep(0.95, 1.85, lum + emissiveOut * 0.52), 1.0);
}
`

export const GRASS_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aBladePos;
layout(location = 1) in vec4 aInstData;

uniform mat4 uViewProj;
uniform float uTime;
uniform float uWindStrength;
uniform vec3 uPlayerPos;

out float vTip;
out float vSeed;
out float vDist;

void main() {
  float h = aInstData.z;
  float t = aBladePos.y;
  vec3 wp = vec3(aInstData.x + aBladePos.x, 0.05 + t * h, aInstData.y + aBladePos.z);

  float amp = 0.05 + uWindStrength * 0.18;
  float freq = 2.0 + uWindStrength * 2.6;
  float sway = sin(uTime * freq + aInstData.x * 1.3 + aInstData.y * 0.9) * amp * t;
  wp.x += sway;
  wp.z += cos(uTime * (freq * 0.8) + aInstData.y * 1.1) * amp * 0.55 * t;

  vec2 delta = wp.xz - uPlayerPos.xz;
  float d = length(delta);
  if (d < 1.35 && d > 0.01) {
    float push = (1.0 - d / 1.35) * 0.42 * t;
    vec2 dir = delta / d;
    wp.x += dir.x * push;
    wp.z += dir.y * push;
    wp.y -= push * 0.35;
  }

  vTip = t;
  vSeed = aInstData.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
  vDist = gl_Position.w;
}
`

export const GRASS_FRAG = `#version 300 es
precision highp float;

in float vTip;
in float vSeed;
in float vDist;

uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform float uNightFactor;
uniform vec3 uFogColor;
uniform float uFogDensity;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

void main() {
  vec3 rootCol = vec3(0.03, 0.22, 0.10);
  vec3 lushTip = mix(vec3(0.16, 0.74, 0.30), vec3(0.28, 0.86, 0.38), step(0.55, vSeed));
  vec3 flowerTip = vSeed > 0.96 ? vec3(0.22, 0.90, 1.0)
    : vSeed > 0.91 ? vec3(1.0, 0.84, 0.18)
    : vec3(1.0, 0.38, 0.72);
  vec3 tipDay = mix(lushTip, flowerTip, step(0.85, vSeed));
  vec3 tipNight = mix(vec3(0.10, 0.86, 0.58), flowerTip * 1.18, step(0.85, vSeed));
  vec3 tipCol = mix(tipDay, tipNight, uNightFactor);
  vec3 col = mix(rootCol, tipCol, vTip);
  col *= (uHemiSky * 0.72 + uSunColor * 0.62);

  float glow = smoothstep(0.48, 1.0, vTip) * (0.45 + step(0.85, vSeed) * 0.48) * uNightFactor;
  col += tipNight * glow;

  float fogFactor = 1.0 - exp(-pow(max(vDist * uFogDensity, 0.0001), 1.45));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));

  fragColor = vec4(col, 1.0);
  brightColor = vec4(col * smoothstep(0.65, 1.15, glow + 0.15), 1.0);
}
`

export const RAIN_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in float aAlpha;

uniform mat4 uViewProj;
out float vAlpha;

void main() {
  vAlpha = aAlpha;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`

export const RAIN_FRAG = `#version 300 es
precision highp float;

in float vAlpha;
uniform vec3 uRainColor;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

void main() {
  vec3 col = uRainColor;
  fragColor = vec4(col, vAlpha);
  brightColor = vec4(col * 0.25, vAlpha * 0.25);
}
`

export const PARTICLE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in float aSize;

uniform mat4 uViewProj;
uniform float uPointScale;

out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
  gl_PointSize = clamp((aSize * uPointScale) / max(0.5, gl_Position.w), 2.0, 42.0);
}
`

export const PARTICLE_FRAG = `#version 300 es
precision highp float;

in vec4 vColor;
layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float soft = pow(max(1.0 - r2, 0.0001), 3.0);
  vec3 col = vColor.rgb * (1.15 + soft * 0.65);
  float a = vColor.a * soft;
  fragColor = vec4(col * a, a);
  brightColor = vec4(col * a, a);
}
`

export const BLOOM_BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDirection;
out vec4 fragColor;

void main() {
  vec2 texel = 1.0 / vec2(textureSize(uTex, 0));
  float weights[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 result = texture(uTex, vUv).rgb * weights[0];
  for (int i = 1; i < 5; i++) {
    vec2 off = uDirection * texel * float(i) * 1.45;
    result += texture(uTex, vUv + off).rgb * weights[i];
    result += texture(uTex, vUv - off).rgb * weights[i];
  }
  fragColor = vec4(result, 1.0);
}
`

export const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uBloomStrength;
uniform float uChroma;
uniform float uExposure;
out vec4 fragColor;

vec3 acesCurve(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 chromaFilmicTonemap(vec3 hdr) {
  vec3 val = max(hdr, vec3(0.0));
  vec3 aces = acesCurve(val);
  float peak = max(val.r, max(val.g, val.b));
  vec3 chromaKeep = val / (1.0 + peak * 0.65);
  vec3 mapped = mix(aces, clamp(chromaKeep, 0.0, 1.0), 0.28);

  // Selective Vibrance: keep rich saturated neons & crisp midtone color separation
  float maxC = max(mapped.r, max(mapped.g, mapped.b));
  float minC = min(mapped.r, min(mapped.g, mapped.b));
  float sat = maxC - minC;
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = clamp(mix(vec3(luma), mapped, 1.22 + (1.0 - sat) * 0.22), 0.0, 1.0);

  // Subtle Cinematic Split-Toning: sapphire-violet shadows + warm pearl-gold highlights
  float hiWeight = smoothstep(0.42, 0.95, luma);
  float shWeight = smoothstep(0.40, 0.04, luma);
  mapped += vec3(0.012, 0.008, 0.036) * shWeight;
  mapped = mix(mapped, mapped * vec3(1.04, 1.00, 0.96), hiWeight * 0.35);
  return clamp(mapped, 0.0, 1.0);
}

void main() {
  vec2 texel = 1.0 / vec2(textureSize(uSceneTex, 0));
  vec2 dir = (vUv - 0.5) * uChroma;
  float r = texture(uSceneTex, vUv + dir).r;
  float g = texture(uSceneTex, vUv).g;
  float b = texture(uSceneTex, vUv - dir).b;
  vec3 c = vec3(r, g, b);

  // Light 4-tap Contrast Adaptive Sharpening (CAS) for crisp architecture & leaves
  vec3 n = texture(uSceneTex, vUv + vec2(0.0, texel.y)).rgb;
  vec3 s = texture(uSceneTex, vUv - vec2(0.0, texel.y)).rgb;
  vec3 e = texture(uSceneTex, vUv + vec2(texel.x, 0.0)).rgb;
  vec3 w = texture(uSceneTex, vUv - vec2(texel.x, 0.0)).rgb;
  vec3 blur4 = (n + s + e + w) * 0.25;
  vec3 sharp = c + clamp(c - blur4, vec3(-0.08), vec3(0.08)) * 0.55;

  vec3 bloom = texture(uBloomTex, vUv).rgb;
  float expVal = max(0.5, uExposure);
  vec3 hdr = sharp + bloom * uBloomStrength;
  vec3 mapped = chromaFilmicTonemap(hdr * expVal);

  float dist = length(vUv - 0.5);
  mapped *= smoothstep(1.12, 0.44, dist * 0.70);

  fragColor = vec4(mapped, 1.0);
}
`

export const BILLBOARD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in float aGlow;
layout(location = 3) in float aPhase;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec2 vUv;
out float vGlow;
out float vPhase;

void main() {
  vWorldPos = aPos;
  vUv = aUv;
  vGlow = aGlow;
  vPhase = aPhase;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`

export const BILLBOARD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;
in float vGlow;
in float vPhase;

uniform sampler2D uAtlas;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uNightFactor;
uniform vec3 uFogColor;
uniform float uFogDensity;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

void main() {
  vec4 tex = texture(uAtlas, vUv);
  float scan = 0.90 + 0.10 * sin(vUv.y * 240.0 - uTime * 7.0 + vPhase);
  float flicker = 0.95 + 0.05 * sin(uTime * 11.0 + vPhase * 3.0);
  float boost = vGlow * mix(0.85, 1.48, uNightFactor) * scan * flicker;
  vec3 col = tex.rgb * boost;

  float viewDist = length(uCamPos - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(max(viewDist * uFogDensity * 0.8, 0.0001), 1.45));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.88));

  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  fragColor = vec4(col, 1.0);
  brightColor = vec4(col * smoothstep(0.55, 1.35, lum), 1.0);
}
`

export const BEAM_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in float aFade;

uniform mat4 uViewProj;
uniform mat4 uModel;

out float vFade;

void main() {
  vFade = aFade;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}
`

export const BEAM_FRAG = `#version 300 es
precision highp float;

in float vFade;

uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 brightColor;

void main() {
  float shimmer = 0.90 + 0.10 * sin(uTime * 3.5 + vFade * 6.0);
  float a = clamp(vFade * uAlpha * shimmer, 0.0, 0.85);
  vec3 col = uColor * a * 1.15;
  fragColor = vec4(col, a);
  brightColor = vec4(col * 0.85, a);
}
`
