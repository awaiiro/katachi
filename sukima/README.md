# sukima (隙間)

Flowers in the gaps of an iron drain grate. Part of [katachi](../).

Live: https://awaiiro.github.io/katachi/sukima/

One HTML file, no library, no picture, no 3D model: petals, iron, soil, wind and light are all code, drawn with WebGL2 while you look.
Drag to turn, pinch or wheel to come closer, double click to go in and out, right or shift drag to move. `?wind=0` stops the wind.
The small note at the lower right plays a slow loop, made by Web Audio in the page; it is silent until it is tapped.

## What it needs

- A browser with WebGL2 and `EXT_color_buffer_float`, and a graphics card of some strength. Measured: 60 frames a second at 2560x1440
  on an NVIDIA RTX 30-series card. It takes about 1.5 GB of graphics memory there, by estimate. Slower cards get fewer pixels by themselves.
- Phones draw the same scene with less: 0.27 million triangles a picture instead of 3.9, two small shadow maps instead of three, about 270 MB.
  They aim at a steady 30 frames a second and take more pixels only while no picture comes late. Measured on a phone from 2020 that was
  saving power: 30 frames a second at the smallest of seven sizes.
- `?debug` shows how fast it runs, `?bench` what each part costs on the device it is opened on.
- Without WebGL2, or when the card gives up, the page shows a still (`still.jpg`) and says so.

## How it works

Each frame is the mean of one to four small exposures. Every exposure takes another point of the lens, of the sun and of the sky, as film would
gather them; what has not moved is kept from the frames before, so a calm picture becomes finer the longer the air is still.
The wind is one slow signal that every stem follows with its own weight.

## Files

- `src/`: `geo` shapes, `scene1` the plants, `ground` iron and soil, `wind`, `render`, `lite` what a phone draws, `app` the view and the fingers,
  `open` the lines that stand where the gaps will be while the scene is made, and the light that comes up after them, `music` the loop, `page.html`.
- `node build.mjs` puts them into `index.html`.
- The film: `src/film.js` is its clock and its moves. `node build.mjs --film`, then `node tools/film.cjs film` (needs `playwright-core`, a Chromium and `ffmpeg`).
- Its music: `python tools/music.py music`, notes and instruments in code, no samples (needs `numpy`, `scipy` and `ffmpeg`).

## Credits

- The composition comes from this video: https://www.instagram.com/p/DcVlTLZMUth/. Nothing of it is used here, neither picture nor film.
- Made with Claude Opus 5.6. MIT, like the rest of the repository.
