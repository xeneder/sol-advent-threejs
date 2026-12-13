// Assembled views for the model gallery.
//
// A prop can look right alone and wrong in company: a monitor that is a
// centimetre too tall only shows up next to the desk it stands on, and a facade
// module only proves itself where it meets the next one. These are the
// arrangements worth checking, not playable geometry — the real placements live
// in apartment.js and town.js.

import * as THREE from 'three';
import { PROP_BY_ID } from './index.js';
import { buildProp } from './build.js';

/** Places a prop by id. `pos` is centre X/Z and bottom Y, as everywhere else. */
function at(group, id, pos = [0, 0, 0], rot = 0) {
  const def = PROP_BY_ID.get(id);
  if (!def) return null;                    // a scene may run ahead of its props
  const g = buildProp(def);
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.y = rot;
  group.add(g);
  return g;
}

export const SCENES = [
  {
    id: 'scene:desk',
    build() {
      const g = new THREE.Group();
      at(g, 'desk', [0, 0, 0]);
      at(g, 'crt_monitor', [0.34, 0.74, -0.02], Math.PI);
      at(g, 'beige_pc', [-0.30, 0.74, -0.02], Math.PI);
      at(g, 'modem', [-0.30, 0.90, -0.02], Math.PI);
      at(g, 'keyboard', [0.20, 0.74, 0.20], Math.PI);
      at(g, 'mouse_pad', [0.60, 0.74, 0.20], Math.PI);
      at(g, 'desk_lamp', [-0.70, 0.74, -0.14], Math.PI * 0.8);
      at(g, 'chair', [0.25, 0, 0.72], Math.PI);
      return g;
    },
  },
  {
    id: 'scene:tv-corner',
    build() {
      const g = new THREE.Group();
      at(g, 'tv_stand', [0, 0, 0]);
      at(g, 'crt_tv', [0, 0.52, 0.02]);
      return g;
    },
  },
  {
    id: 'scene:bedside',
    build() {
      const g = new THREE.Group();
      at(g, 'bed', [-0.85, 0, 0.9]);
      at(g, 'nightstand', [0.05, 0, -0.35]);
      at(g, 'desk_phone', [0.05, 0.55, -0.35], 0.4);
      return g;
    },
  },
];
