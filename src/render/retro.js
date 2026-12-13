// The look: render the world into a small buffer, then blow it up with
// NEAREST so every pixel is a hard square, and quantise the colour through an
// ordered dither the way a 1997 card would have.
//
// Colour management note: three renders into a render target in the *working*
// (linear) space, so the post pass does the linear->sRGB conversion itself.
// The pass deliberately omits <colorspace_fragment> so three does not convert
// a second time on the way to the canvas.

import * as THREE from 'three';
import { config, settings } from '../core/config.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform vec2  uResolution;   // size of the low-res buffer, in pixels
uniform float uTime;
uniform float uLevels;       // colour steps per channel (32 ~= 15-bit colour)
uniform float uNoise;        // static amount, 0..1
uniform float uDesat;

varying vec2 vUv;

// Classic 4x4 ordered (Bayer) matrix, returned in 0..1.
float bayer4(vec2 p) {
  const mat4 m = mat4(
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  // WebGL1-safe indexing: unrolled column pick, then row pick.
  vec4 col = x == 0 ? m[0] : (x == 1 ? m[1] : (x == 2 ? m[2] : m[3]));
  float v = y == 0 ? col.x : (y == 1 ? col.y : (y == 2 ? col.z : col.w));
  return v / 16.0;
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec3 linearToSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = linearToSRGB(c);

  // Period-correct screens were not neutral: pull a little saturation out and
  // let the shadows sit slightly warm rather than pure black.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, vec3(l), uDesat);
  c = mix(vec3(0.012, 0.010, 0.014), c, 0.985);

  vec2 px = floor(vUv * uResolution);

  if (uNoise > 0.0) {
    float n = hash(px + fract(uTime) * 91.7) - 0.5;
    c += n * uNoise;
  }

  // Ordered dither, then quantise. Doing both against the low-res pixel grid
  // keeps the pattern stable when the buffer is upscaled. Each channel samples
  // the Bayer matrix at a different offset, so a smooth dark gradient breaks up
  // instead of banding into coloured rings.
  float q = 1.0 / (uLevels - 1.0);   // not called step: that name is a GLSL builtin
  vec3 d = vec3(
    bayer4(px),
    bayer4(px + vec2(2.0, 1.0)),
    bayer4(px + vec2(1.0, 3.0))
  ) - 0.5;
  c = floor(clamp(c + d * q, 0.0, 1.0) * (uLevels - 1.0) + 0.5) * q;

  gl_FragColor = vec4(c, 1.0);
}
`;

export class RetroRenderer {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(1);          // the retro buffer is the resolution
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    // Reset once per frame instead of once per pass, so the stats overlay
    // reports the scene rather than just the fullscreen quad.
    this.renderer.info.autoReset = false;

    this.target = new THREE.WebGLRenderTarget(320, 240, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      generateMipmaps: false,
      type: THREE.UnsignedByteType,
    });

    this.uniforms = {
      tDiffuse: { value: this.target.texture },
      uResolution: { value: new THREE.Vector2(320, 240) },
      uTime: { value: 0 },
      uLevels: { value: 56 },
      uNoise: { value: 0.010 },
      uDesat: { value: 0.14 },
    };

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.Camera();
    this.postScene.add(new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        depthTest: false,
        depthWrite: false,
      }),
    ));

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Aspect ratio of the render buffer, for the camera. */
  get aspect() {
    return this.uniforms.uResolution.value.x / this.uniforms.uResolution.value.y;
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);

    // Square pixels: fix the buffer height, let its width follow the window.
    const ih = Math.max(120, Math.round(settings.internalHeight));
    const iw = Math.max(160, Math.round((ih * w) / h / 2) * 2);
    if (iw !== this.target.width || ih !== this.target.height) {
      this.target.setSize(iw, ih);
      this.uniforms.uResolution.value.set(iw, ih);
    }
    this.onResize?.(this.aspect);
  }

  /** Applies a changed internalHeight setting without a reload. */
  applySettings() {
    document.body.classList.toggle('crt-off', !settings.crt);
    this.resize();
  }

  render(scene, camera, elapsed) {
    this.renderer.info.reset();
    this.uniforms.uTime.value = elapsed;
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}

/** Loads a texture with the settings the retro look needs everywhere. */
export function loadTexture(url, { srgb = true, repeat = null } = {}) {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 1;                       // period hardware had none
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

export { config };
