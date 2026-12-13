// Night sky with a controllable white band on the horizon.
//
// The band is the game's main visual clock: faint on Night 1, wrong by Night 2,
// lighting the sea from below on Night 3, and gone entirely in the DRAW ending.
//
// The painted sky sits behind it. The cube map is a *layer under* the
// band, never a replacement for it: the gradient still comes from the night's
// preset, the moon and cloud are added on top of that, and the band is added
// last of all, so nothing the art does can paint over the sunrise. `uSkyMix`
// is the dial, and the DRAW ending sets it to zero along with the band —
// the whole town goes out and the sky goes with it.

import * as THREE from 'three';

const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

/** One cube texture for the whole session; three worlds are built from it. */
let cube = null;
function skyCube() {
  if (!cube) {
    cube = new THREE.CubeTextureLoader()
      .setPath('/assets/sky/')
      .load(FACES.map((f) => `${f}.webp`));
    // Tagging it sRGB is what makes the sample arrive linear: three asks for an
    // sRGB internal format and the hardware converts, which is the same deal
    // the gradient's own colours get from Color.setHex.
    cube.colorSpace = THREE.SRGBColorSpace;
    // Linear, not the nearest filtering the props use. The faces are 128 px and
    // a cube face covers 90 degrees, so every one of them is magnified about
    // five times; nearest turns the moon into a staircase and the sky is the
    // one surface in the game that is always out of focus anyway.
    cube.magFilter = THREE.LinearFilter;
    cube.minFilter = THREE.LinearMipmapLinearFilter;
  }
  return cube;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;   // always at the far plane
}
`;

/**
 * The uniforms every surface that has to agree with the sky declares.
 *
 * The sea reflects the sky, so it has to compute exactly the same colour for a
 * given direction — and it has to keep doing so when `game.js` raises the band
 * mid-Night-2. Both materials therefore share these uniform *objects*, not
 * copies of their values, and both include the same two chunks below.
 */
export const SKY_UNIFORMS_GLSL = /* glsl */ `
uniform samplerCube uSky;
uniform vec3  uTop;
uniform vec3  uBottom;
uniform vec3  uBandColor;
uniform float uBand;        // 0..1 intensity of the horizon glow
uniform float uBandWidth;
uniform float uSkyMix;      // 0..1 how much of the painted sky shows
uniform float uSkyYaw;      // radians, turns the cube about the vertical
uniform float uTime;
`;

/** The sky's colour along a unit direction. The one definition of it. */
export const SKY_GLSL = /* glsl */ `
vec3 skyColour(vec3 d) {
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(uBottom, uTop, pow(h, 0.75));

  float s = sin(uSkyYaw), co = cos(uSkyYaw);
  vec3 r = vec3(d.x * co + d.z * s, d.y, -d.x * s + d.z * co);
  // The x flip is three's own cube-map convention (flipEnvMap = -1 for a
  // CubeTexture); without it the moon comes up mirrored and on the wrong side
  // of the street. Sampled whatever uSkyMix is, rather than behind a branch on
  // it: this function is also called from the sea, where the branch would vary
  // across a quad and leave the mip level undefined.
  vec3 art = textureCube(uSky, vec3(-r.x, r.y, r.z)).rgb;
  // Added rather than mixed. Mixing hands the preset's mood over to the
  // photograph — the DRAW ending's black sky would come out navy blue — where
  // adding keeps every night its own colour and only lays cloud on top of it.
  c += art * uSkyMix;

  // The band hugs y = 0. It goes on last, over the painted sky rather than
  // under it, so nothing the art does can paint out the sunrise.
  float band = exp(-pow(abs(d.y) / uBandWidth, 1.6));
  float breathe = 0.94 + 0.06 * sin(uTime * 0.21);
  c += uBandColor * band * uBand * breathe;
  return c;
}
`;

const FRAG = /* glsl */ `
precision highp float;
${SKY_UNIFORMS_GLSL}
${SKY_GLSL}
varying vec3 vDir;

void main() {
  vec3 c = skyColour(normalize(vDir));

  // The sky is the largest smooth gradient in the game and would band badly
  // once the post pass quantises it, so break it up here while it is still
  // high precision.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += grain * 0.004;

  gl_FragColor = vec4(c, 1.0);
}
`;

export class Sky {
  constructor() {
    this.uniforms = {
      uSky: { value: skyCube() },
      uTop: { value: new THREE.Color(0x05070c) },
      uBottom: { value: new THREE.Color(0x161a22) },
      uBandColor: { value: new THREE.Color(0xf6f2e6) },
      uBand: { value: 0.0 },
      uBandWidth: { value: 0.055 },
      uSkyMix: { value: 0.0 },
      uSkyYaw: { value: 0.0 },
      uTime: { value: 0 },
    };

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** Follows the camera so the dome never clips. */
  update(camera, elapsed) {
    this.mesh.position.copy(camera.position);
    this.uniforms.uTime.value = elapsed;
  }

  set(preset) {
    if (preset.top !== undefined) this.uniforms.uTop.value.setHex(preset.top);
    if (preset.bottom !== undefined) this.uniforms.uBottom.value.setHex(preset.bottom);
    if (preset.band !== undefined) this.uniforms.uBand.value = preset.band;
    if (preset.bandWidth !== undefined) this.uniforms.uBandWidth.value = preset.bandWidth;
    if (preset.sky !== undefined) this.uniforms.uSkyMix.value = preset.sky;
    if (preset.skyYaw !== undefined) this.uniforms.uSkyYaw.value = preset.skyYaw;
  }
}

/**
 * The three nights, plus the DRAW state that removes the band.
 *
 * `windowsLit` is the share of shuttered windows with something burning behind
 * them. It goes to zero for the DRAW, where the whole town goes out — not
 * just the street lighting.
 *
 * `sky` is how much of the painted cube map shows through. It falls across the
 * three nights rather than holding steady: the band is taking the horizon over
 * as the week goes on, and by Night 3 the moon has lost the argument. The DRAW
 * is the only state with no sky at all.
 */
export const NIGHT_PRESETS = {
  1: { top: 0x05070c, bottom: 0x1a1d24, band: 0.22, bandWidth: 0.05, sky: 0.62, sea: 0x0b0f16, fog: 0x0e1116, fogDensity: 0.026, lamps: true, ambient: 0.95, lampPower: 22, windowsLit: 0.07 },
  2: { top: 0x06080e, bottom: 0x222430, band: 0.48, bandWidth: 0.07, sky: 0.50, sea: 0x0c1119, fog: 0x121620, fogDensity: 0.022, lamps: true, ambient: 1.05, lampPower: 19, windowsLit: 0.07 },
  3: { top: 0x04050a, bottom: 0x191c28, band: 0.85, bandWidth: 0.10, sky: 0.34, sea: 0x080b12, fog: 0x0b0e15, fogDensity: 0.030, lamps: false, ambient: 0.70, lampPower: 0, windowsLit: 0.02 },
  draw: { top: 0x000000, bottom: 0x000000, band: 0.0, bandWidth: 0.05, sky: 0.0, sea: 0x000000, fog: 0x000000, fogDensity: 0.06, lamps: false, ambient: 0.10, lampPower: 0, windowsLit: 0 },
};
