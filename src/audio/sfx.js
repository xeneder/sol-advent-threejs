// The sound effects.
//
// Three shapes, because the game asks for three and they are wired up
// differently:
//
//   one-shots   `sfx.play('card_place')`. May overlap with themselves.
//   emitters    a loop at a point in the world, heard through a PannerNode.
//               The compressor is one with a long falloff — it is the whole
//               room's hum and it is merely loudest at the unit; the PC is one
//               with a very short falloff and is only there when you lean in.
//   zones       a loop whose level comes from *where the player is standing*
//               rather than from a distance to anything. The sea is loud on the
//               front, quiet in the streets and gone on the heath, and the firs
//               are the other way round — that is a map, not a falloff curve,
//               and writing it as boxes is what lets it be tuned by reading it.
//
// Beds belong to a world: `apartment.js` and `town.js` declare them with
// `w.sound(...)` and `setAmbience()` starts and stops them on the transition.
//
// Nothing here throws into a scene. A sound that will not load is silence.

import { audioContext, bus } from './context.js';
import { SOUNDS } from './sounds.js';

const DIR = '/assets/sfx';

/** How long a bed takes to come up or go down when a world opens or closes. */
const BED_FADE = 0.8;

/** How fast a zone's level chases the player. Per second, exponential. */
const ZONE_CHASE = 2.2;

/** A gain of exactly zero is a click on the way back up; this is silence. */
const SILENT = 0.0001;

/** What `voice()` hands back for a sound that does not exist. */
const DEAD = { seconds: 0, stop() {} };

class Sfx {
  constructor() {
    /** id -> Promise<AudioBuffer|null>. One request per sound per session. */
    this.buffers = new Map();
    /** Ids `warm()` has been asked for, set synchronously so `play()` can check. */
    this.requested = new Set();
    /** Ids whose decode has landed. */
    this.decoded = new Set();
    /** id -> seconds, so `play()` can say how long a sound will last. */
    this.lengths = new Map();
    /** The beds currently running, one per world declaration. */
    this.beds = [];
    /** What the last `setAmbience` was handed. */
    this.ambience = [];
  }

  // --- Loading -------------------------------------------------------------

  /** Fetches and decodes. Never awaited by a scene; never rejects. */
  warm(ids) {
    for (const id of ids) {
      this.requested.add(id);
      if (!this.buffers.has(id)) this.buffers.set(id, this.#load(id));
    }
    return Promise.all(ids.map((id) => this.buffers.get(id)));
  }

  async #load(id) {
    const ctx = audioContext();
    if (!ctx || !SOUNDS[id]) return null;
    try {
      const res = await fetch(`${DIR}/${id}.ogg`);
      if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      this.decoded.add(id);
      this.lengths.set(id, buffer.duration);
      return buffer;
    } catch (err) {
      console.warn('[sfx] could not load', id, err);
      return null;
    }
  }

  #buffer(id) {
    if (!this.buffers.has(id)) {
      this.requested.add(id);
      this.buffers.set(id, this.#load(id));
    }
    return this.buffers.get(id);
  }

  /**
   * Drops the decoded beds a closing world will not need.
   *
   * Only the beds: they are 44 s of ocean and firs against 41 s of compressor,
   * fan and modem, which is about 33 MB of decoded audio if both worlds are
   * held at once. The one-shots are five seconds in total and are kept for the
   * session — evicting those would buy nothing and cost a refetch at the seam.
   */
  #evictBeds(keep) {
    for (const id of [...this.buffers.keys()]) {
      if (SOUNDS[id]?.kind !== 'loop' || keep.includes(id)) continue;
      this.buffers.delete(id);
      this.requested.delete(id);
      this.decoded.delete(id);
      this.lengths.delete(id);
    }
  }

  /** The decoded length in seconds, or 0 if it has not been decoded yet. */
  duration(id) {
    return this.lengths.get(id) ?? 0;
  }

  // --- One-shots -----------------------------------------------------------

  /**
   * Fires a one-shot. Returns how long it will last in seconds, or 0 — which is
   * what lets the TV glitch hold its picture for exactly as long as its sound.
   *
   * A sound played without being warmed still plays, just late. That is a seam
   * wired to the wrong place, so it is a console error rather than a warning:
   * this is the only thing that can see it.
   */
  play(id, opts = {}) {
    return this.voice(id, opts).seconds;
  }

  /**
   * The same one-shot, with a handle on it.
   *
   * The modem handshake is thirteen and a half seconds and the player may skip
   * it, so somebody has to be able to stop it — but it is still a one-shot and
   * not a bed, because nothing about it belongs to a room. `play()` is this
   * with the handle thrown away.
   *
   * `seconds` is how long it will run for, which is what lets the TV glitch
   * hold its picture for exactly as long as its own sound.
   *
   * A sound played without being warmed still plays, just late. That is a seam
   * wired to the wrong place, so it is a console error rather than a warning:
   * this is the only thing that can see it.
   *
   * @returns {{seconds: number, stop: (fade?: number) => void}} `stop` is safe
   *   to call before the sound has started, and safe to call twice.
   */
  voice(id, opts = {}) {
    if (!SOUNDS[id]) { console.error('[sfx] no such sound:', id); return DEAD; }
    if (!this.requested.has(id)) console.error('[sfx] played without warming:', id);
    const handle = {
      seconds: Math.max(0, this.duration(id) - (opts.offset ?? 0)),
      stopped: false, source: null, gain: null,
      stop(fade = 0.25) {
        this.stopped = true;
        const ctx = audioContext();
        if (!ctx || !this.source) return;
        const now = ctx.currentTime;
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setValueAtTime(this.gain.gain.value, now);
        this.gain.gain.linearRampToValueAtTime(0, now + fade);
        try { this.source.stop(now + fade + 0.05); } catch { /* already stopped */ }
        this.source = null;
      },
    };
    this.#fire(id, opts, handle);
    return handle;
  }

  async #fire(id, { gain: level = 1, delay = 0, offset = 0 } = {}, handle) {
    const ctx = audioContext();
    if (!ctx) return;
    const buffer = await this.#buffer(id);
    if (!buffer || handle.stopped) return;
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(bus('sfx'));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => gain.disconnect();
    source.start(ctx.currentTime + delay, offset);
    handle.source = source;
    handle.gain = gain;
  }

  // --- Beds ----------------------------------------------------------------

  /**
   * Swaps the running beds for a world's own.
   *
   * Called from `enterWorld`, which is the one place that knows the player has
   * changed rooms. Passing nothing — a match, the model gallery, the title
   * screen — is how the world goes quiet.
   */
  setAmbience(list = []) {
    this.ambience = list;
    for (const bed of this.beds) this.#stopBed(bed);
    this.beds = [];
    const ids = list.map((spec) => spec.id);
    this.#evictBeds(ids);
    if (!ids.length) return;
    this.warm(ids);
    for (const spec of list) {
      const bed = { spec, source: null, gain: null, panner: null, level: 0, stopped: false };
      this.beds.push(bed);
      this.#openBed(bed);
    }
  }

  async #openBed(bed) {
    const ctx = audioContext();
    if (!ctx) return;
    const buffer = await this.#buffer(bed.spec.id);
    // The world may have closed again while this was decoding.
    if (!buffer || bed.stopped) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(SILENT, ctx.currentTime);
    // A zone opens wherever its first `update()` puts it, so it comes up from
    // silence under its own steam. An emitter's level is the panner's job, so
    // its gain carries only the world fade.
    gain.gain.linearRampToValueAtTime(bed.spec.zones ? SILENT : (bed.spec.gain ?? 1),
      ctx.currentTime + BED_FADE);

    if (bed.spec.pos) {
      const panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = bed.spec.refDistance ?? 1;
      panner.maxDistance = bed.spec.maxDistance ?? 40;
      panner.rolloffFactor = bed.spec.rolloff ?? 1;
      if (panner.positionX) {
        panner.positionX.value = bed.spec.pos[0];
        panner.positionY.value = bed.spec.pos[1];
        panner.positionZ.value = bed.spec.pos[2];
      } else {
        panner.setPosition(...bed.spec.pos);
      }
      gain.connect(panner);
      panner.connect(bus('sfx'));
      bed.panner = panner;
    } else {
      gain.connect(bus('sfx'));
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    bed.source = source;
    bed.gain = gain;
  }

  #stopBed(bed) {
    bed.stopped = true;
    const ctx = audioContext();
    if (!ctx || !bed.source) return;
    const now = ctx.currentTime;
    bed.gain.gain.cancelScheduledValues(now);
    bed.gain.gain.setValueAtTime(bed.gain.gain.value, now);
    bed.gain.gain.linearRampToValueAtTime(0, now + BED_FADE);
    bed.source.stop(now + BED_FADE + 0.05);
    const { gain, panner } = bed;
    bed.source.onended = () => { gain.disconnect(); panner?.disconnect(); };
  }

  /**
   * Rides every zoned bed's level towards the zone the player is standing in.
   *
   * Run every frame from the game loop. The level is *chased* rather than set,
   * because a zone boundary is a hard edge in the map and a hard edge in the
   * gain is a click — walking the front, in and out of a doorway, would
   * otherwise switch the sea on and off.
   */
  update(dt, position) {
    const ctx = audioContext();
    if (!ctx || !position) return;
    const k = 1 - Math.exp(-ZONE_CHASE * dt);
    for (const bed of this.beds) {
      if (!bed.gain || !bed.spec.zones) continue;
      bed.level += (zoneGain(bed.spec, position) - bed.level) * k;
      // setValueAtTime rather than a ramp: this is re-set every frame, and a
      // ramp scheduled sixty times a second fights its own predecessor.
      bed.gain.gain.setValueAtTime(Math.max(SILENT, bed.level), ctx.currentTime);
    }
  }
}

/**
 * The loudest zone the player is standing in, or the bed's floor if none.
 *
 * Boxes rather than radii, and the *maximum* rather than a sum, because zones
 * overlap on purpose: the square at the head of Harbour Street is both the last
 * of the town and the first of the heath, and what it should sound like is
 * whichever of those is louder there, not the two added together.
 */
export function zoneGain({ zones, floor = 0 }, { x, z }) {
  let best = floor;
  for (const zone of zones) {
    if (x < zone.x[0] || x > zone.x[1] || z < zone.z[0] || z > zone.z[1]) continue;
    if (zone.gain > best) best = zone.gain;
  }
  return best;
}

export const sfx = new Sfx();
