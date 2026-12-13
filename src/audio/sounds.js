// The sound effects, and what each one is.
//
// The only place an sfx filename appears, the same way `tracks.js` is for the
// music. Each file ships in public/assets/sfx/ named after its **id**.
//
// `kind` is what the sound *is*, not where it is used, because that is what
// decides how it is wired up:
//
//   one   a one-shot. Fire and forget, may overlap with itself.
//   loop  a bed. Started when its world opens and stopped when it closes;
//         either positional (an emitter) or zoned, which the world says.
//
// The three ambient beds are the heavy ones and they are the only reason the
// sfx warm set is split by world at all — see WARM_SFX below.

/** id -> the basename of its source file, without the extension. */
export const SOUNDS = {
  air_conditioner_hum: { file: 'sfx_air_conditioner_hum', kind: 'loop' },
  box_drop: { file: 'sfx_box_drop', kind: 'one' },
  card_draw: { file: 'sfx_card_draw', kind: 'one' },
  card_place: { file: 'sfx_card_place', kind: 'one' },
  cards_deal: { file: 'sfx_cards_deal', kind: 'one' },
  dialup: { file: 'sfx_dialup', kind: 'one' },
  door_open: { file: 'sfx_door_open', kind: 'one' },
  knock: { file: 'sfx_knock', kind: 'one' },
  ocean_waves: { file: 'sfx_ocean_waves', kind: 'loop' },
  park_ambiance: { file: 'sfx_park_ambiance', kind: 'loop' },
  pc_hum: { file: 'sfx_pc_hum', kind: 'loop' },
  phase_dawn: { file: 'sfx_phase_dawn', kind: 'one' },
  phase_zenith: { file: 'sfx_phase_zenith', kind: 'one' },
  phase_dusk: { file: 'sfx_phase_dusk', kind: 'one' },
  step_1: { file: 'sfx_step_1', kind: 'one' },
  step_2: { file: 'sfx_step_2', kind: 'one' },
  tv_button: { file: 'sfx_tv_button', kind: 'one' },
  tv_glitch: { file: 'sfx_tv_glitch', kind: 'one' },
  tv_sun: { file: 'sfx_tv_sun', kind: 'one' },
};

/** The phase announcement, keyed the way `config.phases` names them. */
export const PHASE_SFX = { dawn: 'phase_dawn', zenith: 'phase_zenith', dusk: 'phase_dusk' };

/** The two footfalls, alternated. */
export const STEP_SFX = ['step_1', 'step_2'];

/**
 * What is warmed when.
 *
 * `always` is every one-shot in the game — 350 KB of audio, about 5 seconds
 * of audio, and there is no point being clever about a set that small. It is
 * warmed once, on the first segment, which is a silent day in the flat.
 *
 * The beds are the expensive half — 44 s of ocean and firs, 41 s of compressor,
 * fan and modem — so those are warmed per world by the world's own
 * declarations, and dropped when it closes.
 */
export const WARM_SFX = Object.entries(SOUNDS)
  .filter(([, s]) => s.kind === 'one')
  .map(([id]) => id);
