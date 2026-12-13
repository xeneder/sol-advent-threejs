// The whole rule set. No mana, no draw pile, no card effects.
// Kept pure so it can be reasoned about without a renderer.

import { CARDS } from '../core/state.js';

export const PHASES = ['dawn', 'zenith', 'dusk'];

export const PHASE_UI = { dawn: 'U016', zenith: 'U017', dusk: 'U018' };

export const AFFINITY_BONUS = 2;

/** Power, plus +2 when the card's sign matches the phase being played. */
export function score(cardId, phase) {
  const card = CARDS[cardId];
  if (!card) throw new Error('unknown card: ' + cardId);
  return card.power + (card.affinity === phase ? AFFINITY_BONUS : 0);
}

/** 'win' | 'lose' | 'tie', from the player's point of view. */
export function phaseOutcome(playerScore, opponentScore) {
  if (playerScore > opponentScore) return 'win';
  if (playerScore < opponentScore) return 'lose';
  return 'tie';
}

/**
 * The match verdict: more phase wins takes it, an equal count is a DRAW.
 * A tied phase counts for neither side, which is what makes 5/5/6 vs 5/5/6
 * resolve to DRAW rather than to a win.
 */
export function matchOutcome(outcomes) {
  const wins = outcomes.filter((o) => o === 'win').length;
  const losses = outcomes.filter((o) => o === 'lose').length;
  if (wins > losses) return 'victory';
  if (wins < losses) return 'defeat';
  return 'draw';
}

/** Plays a full match without presentation — used by debug tools. */
export function simulate(playerCards, opponentCards) {
  const phases = PHASES.map((phase, i) => {
    const ps = score(playerCards[i], phase);
    const os = score(opponentCards[i], phase);
    return { phase, player: playerCards[i], opponent: opponentCards[i], playerScore: ps, opponentScore: os, outcome: phaseOutcome(ps, os) };
  });
  return { phases, result: matchOutcome(phases.map((p) => p.outcome)) };
}

/** UI string ID for a match result. */
export const RESULT_UI = { victory: 'U025', defeat: 'U026', draw: 'U027' };
