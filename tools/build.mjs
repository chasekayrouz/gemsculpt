// Bundles the game into a single self-contained dist/index.html (no external
// JS), so it can be hosted anywhere or sent as one file.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const out = await build({
  entryPoints: [new URL('src/main.js', root).pathname],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  write: false,
  legalComments: 'none',
});
const js = out.outputFiles[0].text;
const css = await readFile(new URL('src/style.css', root), 'utf8');
let html = await readFile(new URL('index.html', root), 'utf8');
html = html
  .replace('<link rel="stylesheet" href="src/style.css" />', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="build/app.js"></script>', () => `<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}</script>`);
await mkdir(new URL('dist', root), { recursive: true });
await writeFile(new URL('dist/index.html', root), html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
