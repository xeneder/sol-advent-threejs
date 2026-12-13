// HUD drawn over the 3D card table: who is playing, the current phase, the
// running phase-win count, and the banner that announces each result.

import { PHASE_ICON_SRC } from '../cards/faces.js';

const root = document.getElementById('match-hud');
const opponentSide = root.querySelector('.mh-opponent');
const playerSide = root.querySelector('.mh-player');
const phaseName = root.querySelector('.mh-phase-name');
const phaseIcon = root.querySelector('.mh-phase-icon');
const phaseDots = root.querySelector('.mh-phase-dots');
const flashEl = root.querySelector('.mh-flash');
const flashIcon = root.querySelector('.mh-flash-icon');
const bannerEl = root.querySelector('.mh-banner');
const hintEl = root.querySelector('.mh-hint');

const DOT = { pending: '·', win: '●', lose: '○', tie: '–' };

/** Renders the three phase pips; `active` marks the phase being played. */
function drawDots(dots, active = -1) {
  phaseDots.textContent = dots
    .map((d, i) => (i === active && d === 'pending' ? '◆' : DOT[d]))
    .join(' ');
}

export const matchHud = {
  dots: ['pending', 'pending', 'pending'],

  show({ opponent, player }) {
    opponentSide.querySelector('.mh-name').textContent = opponent;
    playerSide.querySelector('.mh-name').textContent = player;
    opponentSide.querySelector('.mh-wins').textContent = '0';
    playerSide.querySelector('.mh-wins').textContent = '0';
    this.dots = ['pending', 'pending', 'pending'];
    drawDots(this.dots);
    bannerEl.className = 'mh-banner';
    bannerEl.textContent = '';
    hintEl.textContent = '';
    flashEl.classList.remove('on');
    root.hidden = false;
  },

  hide() {
    flashEl.classList.remove('on');
    root.hidden = true;
  },

  /**
   * @param {number} index  0..2
   * @param {string} label  localised phase name
   * @param {string} phase  'dawn' | 'zenith' | 'dusk'
   */
  setPhase(index, label, phase) {
    phaseName.textContent = label;
    drawDots(this.dots, index);
    if (!phase) return;

    const glyph = `url("${PHASE_ICON_SRC[phase]}")`;
    phaseIcon.style.setProperty('--glyph', glyph);
    flashIcon.style.setProperty('--glyph', glyph);

    // Restarting a CSS animation needs the class dropped and the layout
    // flushed before it goes back on, or the browser coalesces the two.
    flashEl.classList.remove('on');
    void flashEl.offsetWidth;
    flashEl.classList.add('on');
  },

  phaseDot(index, outcome) {
    this.dots[index] = outcome;
    drawDots(this.dots);
  },

  setScores(phases) {
    const wins = phases.filter((p) => p.outcome === 'win').length;
    const losses = phases.filter((p) => p.outcome === 'lose').length;
    playerSide.querySelector('.mh-wins').textContent = String(wins);
    opponentSide.querySelector('.mh-wins').textContent = String(losses);
  },

  banner(text, tone = '') {
    bannerEl.textContent = text;
    bannerEl.className = 'mh-banner' + (tone ? ' ' + tone : '') + (text ? ' on' : '');
  },

  setHint(text) {
    hintEl.textContent = text;
    hintEl.classList.toggle('on', !!text);
  },
};
