// Regenerate both single-file demos from the project source, without package installs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { founderCards, marketingProof, officeAddresses, planPublication } from './src/publishing.mjs';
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
const content = JSON.parse(load('src/studio.json'));
const config = JSON.parse(load('src/publishing.json'));
const publication = planPublication(config, content);
const proof = marketingProof(content.marketingShowcase);
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });
// Withdraw previously generated files if an editor unpublishes a resource.
for (const page of config.resources.filter(page => page.published !== true)) {
  rmSync(join(dist, `${page.slug}.html`), { force: true });
}
function imageData(relative) {
  if (!/^art\/(?:[a-z\d_-]+\/)*[a-z\d_-]+\.(webp|png|jpe?g)$/i.test(relative)) throw new Error('Expected a local image under art/.');
  const mime = relative.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${mime};base64,${readFileSync(join(root, relative)).toString('base64')}`;
}
// Ship only content that is actually rendered; pending collections stay build-time only.
const runtimeContent = {
  tracks: content.tracks, logos: content.logos, strategy: content.strategy,
  pageMeta: publication.pageMeta, publishedPages: publication.publishedPages,
  commands: [...content.commands, ...proof.commands, ...publication.resources.map(page => ({
    action: page.id, title: page.label, description: 'CrystalSteed publications', keyword: 'READ'
  }))]
};
const data = JSON.stringify(runtimeContent).replaceAll('<', '\\u003c');
// Six fixed slots share one browser animation. They enter the same 120-degree
// window that previously needed four mutable SVG carriers and per-lap swaps.
const degreesPerSecond = 3.2;
const span = 180;
const entry = 106;

const text = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const orbit = ids => ids.map((key, i) => {
  const brand = content.logos[key];
  const distance = (entry - (5 + i * span / ids.length) + span) % span;
  const rest = entry - distance;
  const style = `--rest:${rest}deg; --lead:${-distance / degreesPerSecond}s; --period:${span / degreesPerSecond}s; --brand:${brand.color}`;
  return `<div class="orbit-node" data-logo="${key}" style="${style}"${rest < -14 ? ' data-rest-hidden' : ''}>
              <div class="orbit-face">
                <svg viewBox="-58 -58 116 116" fill="white" aria-hidden="true">
                  <use class="node-logo" href="#logo-${key}" x="-25" y="-34" width="50" height="50"/>
                  <text class="node-name" x="0" y="35" text-anchor="middle">${text(brand.name)}</text>
                </svg>
              </div>
            </div>`;
}).join('\n            ');
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Unsafe inline closing tag.');
const placeholders = {
  '{{CS_ICON}}': favicon,
  '/* CS_STYLES */': css,
  '/* CS_RUNTIME */': `(() => {\n'use strict';\n${js}\n})();`,
  '<!--CS_DATA-->': data,
  '<!--CS_FOUNDERS-->': founderCards(content.founders, imageData),
  '<!--CS_CONTACT_OFFICES-->': officeAddresses(content.offices),
  '<!--CS_FOOTER_OFFICES-->': officeAddresses(content.offices, true),
  '<!--CS_MARKETING_PROOF-->': proof.sections,
  '<!--CS_MARKETING_LINKS-->': proof.links,
  '<!--CS_RESOURCE_PAGES-->': publication.resources.map(page => page.html).join('\n'),
  '<!--CS_RESOURCE_LINKS-->': publication.resourceLinks
};
let shell = load('src/studio.html.in');
for (const [marker, value] of Object.entries(placeholders)) {
  if (!shell.includes(marker)) throw new Error(`Missing ${marker} in studio template.`);
  shell = shell.replace(marker, () => value);
}
// Remove indentation from empty publishing slots.
shell = shell.replace(/^[ \t]+$/gm, '');
shell = shell.replace(/src="(art\/(?:work\/)?[a-z-]+\.webp)"/g, (_, asset) => `src="${imageData(asset)}"`);
const attr = value => text(value).replaceAll('"', '&quot;');
function pageHtml(page) {
  const mode = page.track;
  const track = content.tracks[mode];
  const home = ['machine', 'mind'].includes(page.id);
  const active = home ? 'home' : page.id;
  const canonical = publication.origin + page.path;
  // Set title, canonical, visible document and hero before JS (also for link previews).
  return shell.replaceAll('{{CS_CANONICAL}}', () => attr(canonical))
    .replace(/<title>[^<]*<\/title>/, () => `<title>${text(page.title)}</title>`)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, (_, prefix) => `${prefix}${attr(page.description)}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, (_, prefix) => `${prefix}${attr(page.title)}"`)
    .replace('data-track="machine"', `data-track="${mode}"`)
    .replace(/<[^<>]+\bdata-page\b[^<>]*>/g, tag => {
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      return tag.replace(/ hidden\b/, '').replace(/>$/, id === active ? '>' : ' hidden>');
    })
    .replace(/<[^<>]+\bdata-tracks="(machine|mind)"[^<>]*>/g, (tag, visibleTrack) =>
      tag.replace(/ hidden\b/, '').replace(/>$/, visibleTrack === mode ? '>' : ' hidden>'))
    .replace(/(<button data-mode=")(machine|mind)(" aria-pressed=")[^"]+/g, (_, a, key, b) => a + key + b + String(key === mode))
    .replace('<span class="tag" id="hero-label">Business automation &amp; technology solutions</span>', () => `<span class="tag" id="hero-label">${text(track.label)}</span>`)
    .replace(/<h1 id="hero-title">.*?<\/h1>/, () => `<h1 id="hero-title"><strong>${text(track.title[0])}</strong> <span>${text(track.title[1])}</span></h1>`)
    .replace(/<p id="hero-description">.*?<\/p>/, () => `<p id="hero-description">${text(track.description)}</p>`)
    .replace(/<a class="btn" href="#[^"]+" id="primary">.*?<\/a>/, () => `<a class="btn" href="#${attr(track.primaryTarget)}" id="primary">${text(track.primary)}</a>`)
    .replace(/<p class="eyebrow" id="overview">.*?<\/p>/, () => `<p class="eyebrow" id="overview">${text(track.overview)}</p>`)
    .replace(/<span id="core-title">.*?<\/span>/, () => `<span id="core-title">${text(track.core)}</span>`)
    .replace(/<p id="core-summary"><\/p>/, () => `<p id="core-summary">${text(track.summary)}</p>`)
    .replace(/(<div class="orbit" role="img" aria-label=")[^"]*"/, (_, prefix) => `${prefix}Examples: ${attr(track.orbit.map(key => content.logos[key].name).join(', '))}"`)
    .replace(/<div class="marquee-lap">[\s\S]*?<\/div>/g, () => `<div class="marquee-lap">${track.marquee.map(word => `<span>${text(word)}</span>`).join('')}</div>`)
    .replace('<!--CS_SERVICE_HEADING-->', () => `<span class="tag">${text(track.services.heading[0])}</span><h2>${text(track.services.heading[1])}</h2>`)
    .replace('<!--CS_SERVICES-->', () => track.services.groups.map(group => `<div class="service-list">${group.items.map((service, i) =>
      `<details${i ? '' : ' open'}><summary><span class="eyebrow">${text(service.label)}</span><span>${text(service.title)}</span></summary><div class="answer"><p>${text(service.description)}</p><ul class="tags">${service.points.map(point => `<li>${text(point)}</li>`).join('')}</ul></div></details>`
    ).join('')}</div>`).join(''))
    .replace('<!--CS_APPROACH-->', () => track.approach.steps.map(([title, description], i) =>
      `<li><span class="eyebrow">0${i + 1}</span><h3>${text(title)}</h3><p>${text(description)}</p></li>`).join(''))
    .replace('<!--CS_ORBIT-->', () => orbit(track.orbit));
}
for (const page of publication.live) {
  const file = page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`;
  const html = pageHtml(page);
  writeFileSync(join(dist, file), html);
  if (page.id === 'machine') writeFileSync(join(root, 'index.html'), html);
}
for (const [file, value] of [['sitemap.xml', publication.sitemap], ['robots.txt', publication.robots]]) {
  writeFileSync(join(root, file), value);
  writeFileSync(join(dist, file), value);
}
console.log('Public studio routes:', publication.live.map(page => page.path).join(', '));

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
