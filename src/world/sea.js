// The water south of the seawall, and the horizon line the sky does not
// have.
//
// The painted sky is a cube map of cloud and a moon; it stops at the edge of
// the world with nothing to say about where the sea ends and it begins. That
// line has to be drawn by the water, and the only way it lands in the right
// place at every viewing angle is for the water to *reflect the sky* rather
// than to be tinted an approximation of it. `skyColour()` in `sky.js` is the
// one definition of what the sky looks like along a direction, and this shader
// includes the same chunk and shares the same uniform objects — so when
// `game.js` raises the band after the Apostate, the sea's horizon comes up with
// it, in step, with no second copy of the numbers to keep aligned.
//
// The swell is real vertex displacement, and only near the shore. Wave crests
// a hundred metres out are under a pixel tall and cost a grid fine enough to
// carry them, so the rows are spaced geometrically — under a metre at the
// parapet, twenty-five metres at the far edge — and the amplitude is faded to
// zero long before the spacing goes coarse. Nothing is being drawn out there
// that anyone could see.

import * as THREE from 'three';
import { SKY_UNIFORMS_GLSL, SKY_GLSL } from './sky.js';
import { loadTexture } from '../render/retro.js';

// The water surface, and the box it covers. The far edge stops well inside the
// camera's 220 m far plane: from anywhere on the seawall the furthest corner is
// about 218 m away, so the sheet is never clipped mid-ocean, and by then it has
// long since faded into the sky and there is nothing left to clip.
const LEVEL = -1.6;
const NEAR_Z = 6.5;          // tucked behind the seawall's own face at z = 8.6
const FAR_Z = 150;
const X0 = -120, X1 = 170;

const COLS = 58;             // 5 m across at the shore, which the swell can carry
const ROWS = 28;
const ROW_RATIO = 1.206;     // 0.8 m at the parapet to 26 m at the horizon

// Where the swell lives. Past FADE_FAR the surface is dead flat, which is both
// what the eye expects and what lets the grid go coarse out there.
const FADE_NEAR = 26;
const FADE_FAR = 95;

/**
 * The grid. X is uniform; Z is geometric, so the rows crowd the shore.
 *
 * Positions are baked in world space and the mesh sits at the origin, which
 * means the vertex shader can treat `position` as the world point and the swell
 * stays put while the player walks along the seawall.
 */
function seaGeometry() {
  const zs = [];
  {
    // Solve the first step from the ratio so the run lands exactly on FAR_Z.
    const span = FAR_Z - NEAR_Z;
    const step0 = span * (ROW_RATIO - 1) / (Math.pow(ROW_RATIO, ROWS) - 1);
    let z = NEAR_Z, step = step0;
    zs.push(z);
    for (let i = 0; i < ROWS; i++) { z += step; step *= ROW_RATIO; zs.push(z); }
  }

  const nx = COLS + 1, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3;
      pos[k] = X0 + (X1 - X0) * (i / COLS);
      pos[k + 1] = LEVEL;
      pos[k + 2] = zs[j];
    }
  }

  const index = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  // The sheet is 290 m wide and always in front of the player; culling it on a
  // bounding sphere only ever costs a test.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(25, LEVEL, 78), 260);
  return geo;
}

// Three trains, slow. Real swell at these wavelengths would cross the bay in
// seconds; at that speed the bay reads as a swimming pool, and the look
// wanted is oily rather than choppy.
const VERT = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uFadeNear;
uniform float uFadeFar;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;

// Written out rather than looped over an array: a ShaderMaterial compiles as
// GLSL ES 1.00 even on a WebGL2 context, and array constructors are a 3.00
// feature that fails there with nothing but a shader log to say so.
void train(vec2 p, float t, vec2 dir, float len, float amp, float spd,
           inout float h, inout vec2 slope) {
  float k = 6.2831853 / len;
  float phase = k * dot(dir, p) - k * spd * t;
  h += amp * sin(phase);
  slope += amp * k * dir * cos(phase);
}

void main() {
  vec3 p = position;
  vDist = length(cameraPosition.xz - p.xz);
  float fade = 1.0 - smoothstep(uFadeNear, uFadeFar, vDist);

  float h = 0.0;
  vec2 slope = vec2(0.0);
  train(p.xz, uTime, vec2( 0.00, 1.00), 9.0, 0.130, 1.10, h, slope);
  train(p.xz, uTime, vec2( 0.78, 0.62), 5.2, 0.072, 0.85, h, slope);
  train(p.xz, uTime, vec2(-0.55, 0.83), 2.6, 0.034, 0.60, h, slope);
  h *= fade;
  slope *= fade;

  p.y += h;
  vWorld = p;
  vNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
${SKY_UNIFORMS_GLSL}
${SKY_GLSL}
uniform sampler2D uRipple;
uniform vec3  uDeep;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);

  // Fine chop, near the shore only. The master is a daylit turquoise photograph
  // and its colour has no business on a night sea, so only its luminance is
  // used — as a wrinkle in the normal, which is where water detail actually
  // lives. Two samples at different scales and drifts, because one 64-pixel
  // tile at this size reads as wallpaper; and both are taken unconditionally,
  // because a texture read behind a branch that varies across the quad leaves
  // the mip level undefined.
  float near = 1.0 - smoothstep(6.0, 42.0, vDist);
  vec2 a = vWorld.xz / 2.2 + vec2(uTime * 0.013, uTime * 0.021);
  vec2 b = vWorld.xz / 6.7 - vec2(uTime * 0.009, uTime * 0.004);
  float ha = dot(texture2D(uRipple, a).rgb, vec3(0.33));
  float hb = dot(texture2D(uRipple, b).rgb, vec3(0.33));
  // Central differences would cost four more samples; the gradient of two
  // offset lookups is enough of a wrinkle at this scale.
  float wrinkle = (ha - hb) * 0.55 * near;
  n = normalize(n + vec3(wrinkle, 0.0, -wrinkle));

  // Water is a mirror at a glancing angle and a dark hole straight down, and
  // that single fact is what draws the horizon: out at the far edge the surface
  // is seen edge-on, fresnel goes to one, and the sea returns the sky's own
  // colour. The line reads because the reflection is never quite the whole of
  // it — the sea keeps a little of its own darkness even at the horizon.
  vec3 r = reflect(-v, n);
  r.y = max(r.y, 0.004);           // a crest must never sample below the horizon
  vec3 mirror = skyColour(normalize(r));

  float fres = 0.035 + 0.965 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 c = mix(uDeep, mirror, fres * 0.88);

  // The horizon fill light the town gets from the band, on the water: by
  // Night 3 it lights the sea from below.
  c += uBandColor * uBand * 0.09 * pow(max(dot(n, vec3(0.0, 0.06, 0.998)), 0.0), 1.5);

  gl_FragColor = vec4(c, 1.0);
}
`;

/**
 * @param {import('./sky.js').Sky} sky  whose uniforms this shares — not copies
 * @param {object} preset               a NIGHT_PRESETS entry
 */
export function buildSea(sky, preset) {
  const ripple = loadTexture('/assets/surfaces/ocean_waves_upscale.webp', { repeat: [1, 1] });
  ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
  // Linear, unlike everything else in the game: this map is sampled as a height
  // field and differenced, and nearest turns that difference into a grid of
  // hard steps marching across the bay.
  ripple.magFilter = THREE.LinearFilter;

  const uniforms = {
    ...sky.uniforms,
    uRipple: { value: ripple },
    uDeep: { value: new THREE.Color(preset.sea ?? 0x0b0f16) },
    uFadeNear: { value: FADE_NEAR },
    uFadeFar: { value: FADE_FAR },
  };

  const mesh = new THREE.Mesh(seaGeometry(), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    // Its own distance blend into the sky is the horizon; scene fog on top of
    // that would flatten the far water to the fog colour and take the line with
    // it, which is what the flat sea plate used to do.
    fog: false,
  }));
  mesh.name = 'sea';
  mesh.renderOrder = -0.5;
  return mesh;
}
