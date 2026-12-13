// The prop registry.
//
// Every hand-modelled object in the game is listed here exactly once, and this
// list is what the model gallery walks and what painted textures are matched
// against. A prop that is not in this list does not exist as far as either is
// concerned.

import { ELECTRONICS } from './electronics.js';
import { FURNITURE } from './furniture.js';
import { FACADE_KIT, STREET_KIT } from './facade.js';
import { STREET_PROPS, LANDMARKS } from './street.js';
import { NATURE_PROPS, STREET_EXTRAS } from './nature.js';
import { TABLE_SET } from './table.js';

export const PROPS = [
  ...ELECTRONICS,
  ...FURNITURE,
  ...FACADE_KIT,
  ...STREET_KIT,
  ...STREET_PROPS,
  ...STREET_EXTRAS,
  ...LANDMARKS,
  ...NATURE_PROPS,
  ...TABLE_SET,
];

export const PROP_BY_ID = new Map(PROPS.map((p) => [p.id, p]));

/** The sets the gallery groups by, in the order it shows them. */
export const SETS = ['apartment', 'facade', 'street', 'nature', 'landmark', 'table'];

export function propsInSet(set) {
  return PROPS.filter((p) => p.set === set);
}
