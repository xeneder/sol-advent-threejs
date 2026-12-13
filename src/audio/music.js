// The music layer.
//
// Web Audio rather than <audio>, for three reasons that all matter at this
// length:
//
//   - the tracks are 16–40 s and run for minutes, so every one of them loops
//     many times. An <audio loop> re-seeks between passes and the seam is
//     audible; an AudioBufferSourceNode with `loop = true` is sample-exact.
//   - a crossfade wants a ramp, and a GainNode ramp runs on the audio thread.
//     `loadWorld()` blocks the main thread for up to 480 ms compiling the new
//     scene's programs (see ui.js), which is exactly when the crossfade is
//     happening — a fade driven by setInterval would stop dead in the middle
//     of it and land as a step.
//   - decoding is off-thread, so warming a segment's tracks costs no frames.
//
// Nothing here ever rejects or throws into a scene. A track that will not load
// is silence, not a broken playthrough — the same rule the portraits follow.
//
// The device, the buses and the unlock all live in `context.js`, because the
// sound effects need exactly the same three and two AudioContexts would be two
// output devices and a gesture that unlocks half the game.

import { audioContext, bus } from './context.js';
import { TRACKS } from './tracks.js';

const DIR = '/assets/music';

/** Seconds. Long enough to read as a change of scene rather than a cut. */
const FADE = 1.2;

class Music {
  constructor() {
    /** The id the game last asked for — the intent, whatever the browser is doing. */
    this.current = null;
    /** id -> Promise<AudioBuffer|null>. One request per track per session. */
    this.buffers = new Map();
    /** Ids `warm()` has been asked for, set synchronously so `play()` can check. */
    this.requested = new Set();
    /** Ids whose decode has actually landed. */
    this.decoded = new Set();
    this.voice = null;      // { id, source, gain }
    this.token = 0;         // guards a decode that finished after a later play()
  }

  /**
   * The id of the voice the game is holding — null from the moment a fade-out
   * is scheduled, not from the moment it finishes. That is the useful reading:
   * it is what the game means to be playing, and a fade that has been asked for
   * is over as far as the next scene is concerned.
   */
  get active() {
    return this.voice?.id ?? null;
  }

  /**
   * Fetches and decodes a segment's tracks, and drops the ones it does not
   * name.
   *
   * Decoded audio is large — 48 kHz stereo float is 384 KB a second, so the
   * five tracks Night 3 holds are about 49 MB — which is why this evicts. The
   * compressed fetch is never repeated: eviction drops the decoded buffer, and
   * a track that comes back is decoded again from the response the browser's
   * own HTTP cache still has.
   *
   * Never awaited by a scene. Like the portraits, the point is that the work
   * happens during a fade rather than on the frame the music has to start.
   */
  warm(ids) {
    for (const id of ids) {
      this.requested.add(id);
      if (!this.buffers.has(id)) this.buffers.set(id, this.#load(id));
    }
    for (const id of [...this.buffers.keys()]) {
      if (!ids.includes(id) && id !== this.voice?.id) {
        this.buffers.delete(id);
        this.requested.delete(id);
        this.decoded.delete(id);
      }
    }
    return Promise.all(ids.map((id) => this.buffers.get(id)));
  }

  async #load(id) {
    const ctx = audioContext();
    if (!ctx || !TRACKS[id]) return null;
    try {
      const res = await fetch(`${DIR}/${id}.ogg`);
      if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      this.decoded.add(id);
      return buffer;
    } catch (err) {
      console.warn('[music] could not load', id, err);
      return null;
    }
  }

  /**
   * Crossfades to `id`. Asking for the track that is already playing does
   * nothing, which is what lets a day's theme carry across the walk outside.
   */
  play(id, { fade = FADE } = {}) {
    if (!TRACKS[id]) { console.error('[music] no such track:', id); return; }
    if (this.current === id) return;
    // A track that is played without having been warmed still plays — it is
    // just late, and the fade opens on silence. That is a seam wired to the
    // wrong segment, so it is an error rather than a warning: this is the only
    // thing that can see it.
    if (!this.requested.has(id)) console.error('[music] played without warming:', id);
    this.current = id;
    this.#start(id, fade);
  }

  /** Fades everything out. The title screen is silent. */
  stop({ fade = FADE } = {}) {
    this.current = null;
    this.#start(null, fade);
  }

  async #start(id, fade) {
    const mine = ++this.token;
    const ctx = audioContext();
    if (!ctx) return;

    const buffer = id ? await this.#buffer(id) : null;
    if (mine !== this.token) return;        // a later play() got there first

    const now = ctx.currentTime;
    const old = this.voice;
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      old.source.stop(now + fade + 0.05);
      // Its gain would otherwise stay wired to the master for the rest of the
      // session — eight of them over a playthrough, all of them at zero.
      old.source.onended = () => old.gain.disconnect();
      this.voice = null;
    }
    if (!buffer) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + fade);
    gain.connect(bus('music'));

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start(now);
    this.voice = { id, source, gain };
  }

  #buffer(id) {
    if (!this.buffers.has(id)) {
      this.requested.add(id);
      this.buffers.set(id, this.#load(id));
    }
    return this.buffers.get(id);
  }

}

export const music = new Music();
