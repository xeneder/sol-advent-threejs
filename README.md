# Sol Advent

A short first-person narrative horror game with a card-game mechanic, made for
the [Gaminator 29](https://gamin.me/compos/gaminator/29) game jam.

Custom engine on **Three.js**: a low-resolution retro render pass with ordered
dithering and a CRT overlay, procedurally modelled props with a UV atlas packer,
a first-person controller, a visual-novel dialogue layer, a card match on a 3D
table, positional audio, and RU/EN localisation. Packaged as a desktop app with
**Tauri**.

## Run

```sh
npm install
npm run dev          # http://localhost:5173
npm run build        # production bundle in dist/
npm run tauri:build  # Windows desktop build (needs Rust)
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | move |
| Mouse | look |
| Shift / Ctrl | run / crouch |
| E | interact |
| C / B | card collection / deck builder |
| Esc | pause menu |
| F3 | frame and input diagnostics |

Fonts: Cinzel and EB Garamond, SIL Open Font License (`public/licenses/`).
