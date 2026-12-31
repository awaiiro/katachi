// node build.mjs : src/ -> index.html, one file that loads nothing from outside.   node build.mjs --film : also film.html, which tools/film.cjs photographs
import { readFileSync, writeFileSync } from 'node:fs';
const d = new URL('.', import.meta.url).pathname, src = f => readFileSync(`${d}src/${f}`, 'utf8'), code = ['geo.js', 'wind.js', 'ground.js', 'render.js', 'lite.js', 'scene1.js', 'open.js', 'app.js', 'music.js'].map(src).join('\n');
const make = (name, js, open) => writeFileSync(d + name, src('page.html').replace('<!--OPEN-->', () => open).replace('/*CODE*/', () => js));
make('index.html', `requestAnimationFrame(() => setTimeout(() => {\n${code}\n}));`, src('open.html').trim()); // the script waits for one painted picture, so the lines of the opening stand before it begins
if (process.argv.includes('--film')) make('film.html', code + '\n' + src('film.js'), '');
