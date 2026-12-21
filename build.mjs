// Regenerate both single-file demos from the project source, without package installs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const load = path => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
// Reuse the original site's embedded font and marks in the standalone studio.
const original = load('src/dark.html.in');
const font = original.match(/@font-face\s*\{\s*font-family: 'DM Sans';[^}]*\}/)?.[0];
const mark = original.match(/<img src="(data:image\/webp;base64,[^"]+)" alt="" width="48" height="48">/)?.[1];
const favicon = original.match(/<link rel="icon" href="(data:image\/png;base64,[^"]+)"/)?.[1];
if (!font || !mark || !favicon) throw new Error('Missing original CrystalSteed assets.');
const css = `${font}\n${load('src/studio.css')}\n${load('src/motion.css')}`.replace('{{CS_MARK}}', () => mark);
const js = ['src/motion.js', 'src/studio.js'].map(load).join('\n');
const data = JSON.stringify(JSON.parse(load('src/studio.json'))).replaceAll('<', '\\u003c');
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Unsafe inline closing tag.');
const placeholders = {
  '{{CS_ICON}}': favicon,
  '/* CS_STYLES */': css,
  '<!--CS_DATA-->': data,
  '/* CS_RUNTIME */': `(() => {\n'use strict';\n${js}\n})();`
};
let studio = load('src/studio.html.in');
for (const [marker, value] of Object.entries(placeholders)) {
  if (!studio.includes(marker)) throw new Error(`Missing ${marker} in studio template.`);
  studio = studio.replace(marker, () => value);
}
// Embed the public portfolio thumbnails so a downloaded copy works offline too.
studio = studio.replace(/src="art\/work\/([a-z-]+)\.webp"/g, (_, slug) => {
  const bytes = readFileSync(join(root, 'art', 'work', `${slug}.webp`));
  return `src="data:image/webp;base64,${bytes.toString('base64')}"`;
});
writeFileSync(join(root, 'index.html'), studio);
console.log(join(root, 'index.html'));

// The alternate mascot demo retains the original rendering and animation stack.
const playback = load('src/playback.js').trim();
const styles = [load('src/director.css'),load('src/duet.css')].join('\n').trim();
const runtime = [load('src/director.js'),load('src/duet.js')].join('\n').trim();
const layer = name => readFileSync(join(root, 'art', name+'.webp')).toString('base64');
const duo = load('src/duet.html.in')
  .replace('{{CRYSTAL}}', () => layer('crystal'))
  .replace('{{STEED}}', () => layer('steed'));
const engines = load('vendor/engines.js').trim();
if (/<\/script/i.test(playback + runtime + engines) || /<\/style/i.test(styles)) {
  throw new Error('Inline closing tag in script or stylesheet. Escape it first.');
}
const variants = [
  ['blue', 'bright.html']
];
for (const [mode, filename] of variants) {
  const template = load(`src/${mode}.html.in`);
  if (!template.includes('<!--CS_PLAYBACK-->') || !template.includes('<!--CS_STYLES-->') || !template.includes('<!--CS_SCRIPTS-->')) {
    throw new Error(`Missing injection point in ${mode}.`);
  }
  const html = template.replace('<!--DUET-->', () => duo)
    .replace('<!--CS_PLAYBACK-->', () => `<script id="cs-playback">\n${playback}\n</script>`)
    .replace('<!--CS_STYLES-->', () => `<style id="cs-motion-css">\n${styles}\n</style>`)
    .replace('<!--CS_SCRIPTS-->', () => `<script id="cs-engines">\n${engines}\n</script>\n<script id="cs-director">\n${runtime}\n</script>`);
  const output = join(root, filename);
  writeFileSync(output, html.replace(/\n/g, '\r\n'));
  console.log(output);
}
