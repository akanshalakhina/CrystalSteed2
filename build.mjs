// Regenerate the website and the archived mascot demo from source, without package installs.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  approachPanels, clientsPage, collage, doorways, entryPage, faqsPage, founderCards, marketingWorkPage, metrics, officeAddresses,
  resourcePage, scopeOptions, serviceList, servicePage, servicesPage, shortcuts, stackCards
} from './src/pages.mjs';
import { esc, planSite, practices } from './src/publishing.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const load = path => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
// Start clean, so a page that is renamed or withdrawn never lingers in the output.
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'assets'), { recursive: true });

// Reuse the original site's embedded font and marks.
const original = load('src/dark.html.in');
const font = original.match(/@font-face\s*\{\s*font-family: 'DM Sans';[^}]*\}/)?.[0];
const mark = original.match(/<img src="(data:image\/webp;base64,[^"]+)" alt="" width="48" height="48">/)?.[1];
const favicon = original.match(/<link rel="icon" href="(data:image\/png;base64,[^"]+)"/)?.[1];
if (!font || !mark || !favicon) throw new Error('Missing original CrystalSteed assets.');

const content = JSON.parse(load('src/studio.json'));
const site = planSite(JSON.parse(load('src/publishing.json')), content);
const css = `${font}\n${load('src/studio.css')}\n${load('src/motion.css')}`.replace('{{CS_MARK}}', () => mark);
const js = `(() => {\n'use strict';\n${['src/motion.js', 'src/studio.js'].map(load).join('\n')}\n})();\n`;
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Unsafe inline closing tag.');

// Published files carry a hash of their contents, so browsers can keep them.
const publishedFiles = new Map();
function publish(name, bytes) {
  if (!publishedFiles.has(name)) {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
    const file = name.replace(/(\.\w+)$/, `.${hash}$1`);
    writeFileSync(join(dist, 'assets', file), bytes);
    publishedFiles.set(name, `/assets/${file}`);
  }
  return publishedFiles.get(name);
}
function readImage(relative) {
  if (!/^art\/(?:[a-z\d_-]+\/)*[a-z\d_-]+\.(webp|png|jpe?g)$/i.test(relative)) throw new Error('Expected a local image under art/.');
  return readFileSync(join(root, relative));
}
const hostedImage = relative => publish(basename(relative), readImage(relative));
function embeddedImage(relative) {
  const type = relative.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${type};base64,${readImage(relative).toString('base64')}`;
}
const stylesheet = publish('studio.css', css);
const script = publish('studio.js', js);
const hostedIcon = publish('favicon.png', Buffer.from(favicon.split(',')[1], 'base64'));

// Six fixed slots share one browser animation. They enter the same 120-degree
// window that previously needed four mutable SVG carriers and per-lap swaps.
const degreesPerSecond = 3.2;
const span = 180;
const entry = 106;
const orbit = ids => ids.map((key, i) => {
  const brand = content.logos[key];
  const distance = (entry - (5 + i * span / ids.length) + span) % span;
  const rest = entry - distance;
  const style = `--rest:${rest}deg; --lead:${-distance / degreesPerSecond}s; --period:${span / degreesPerSecond}s; --brand:${brand.color}`;
  return `<div class="orbit-node" data-logo="${key}" style="${style}"${rest < -14 ? ' data-rest-hidden' : ''}>
              <div class="orbit-face">
                <svg viewBox="-58 -58 116 116" fill="white" aria-hidden="true">
                  <use class="node-logo" href="#logo-${key}" x="-25" y="-34" width="50" height="50"/>
                  <text class="node-name" x="0" y="35" text-anchor="middle">${esc(brand.name)}</text>
                </svg>
              </div>
            </div>`;
}).join('\n            ');

// Each page is the shared frame around one view: a block of the template, or a
// page made from the content files.
const template = load('src/studio.html.in');
function view(name) {
  const match = template.match(new RegExp(`<!--VIEW ${name}-->\\n([\\s\\S]*?)<!--END ${name}-->\\n`));
  if (!match) throw new Error(`Missing the ${name} view in the studio template.`);
  return match[1];
}
const frame = template
  .replace(/(<main[^>]*>\n)[\s\S]*(\s{2}<\/main>)/, '$1<!--CS_MAIN-->$2')
  .replace(/<!--VIEW home-dialogs-->[\s\S]*<!--END work-dialogs-->\n/, '<!--CS_DIALOGS-->');
const generated = {
  services: () => servicesPage(content.tracks, hostedImage),
  service: page => servicePage(page, content.tracks, hostedImage),
  clients: () => clientsPage(content.testimonials),
  faqs: () => faqsPage(content.faqs),
  'marketing-work': () => marketingWorkPage(content.marketingWork, hostedImage),
  resource: page => resourcePage(page, hostedImage),
  entry: page => entryPage(page, hostedImage)
};
const body = page => generated[page.view] ? `    ${generated[page.view](page)}\n` : view(page.view);
const dialogs = { home: 'home-dialogs', work: 'work-dialogs' };

// The browser receives only what the page can show.
const allServices = Object.entries(content.tracks).flatMap(([track, practice]) =>
  practice.services.items.map(service => ({ ...service, track })));
const commands = [
  ...content.commands,
  ...allServices.map(service => ({
    href: `/services/${service.slug}`, title: service.title,
    description: `${practices[service.track].name} service`, keyword: service.points.join(' ').toUpperCase()
  })),
  ...site.links.map(link => ({ href: link.href, title: link.label, description: 'From CrystalSteed', keyword: 'READ' }))
];
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
const guide = Object.fromEntries(Object.entries(content.tracks).map(([mode, practice]) =>
  [mode, { summary: practice.summary, links: [practice.primary, ...practice.shortcuts, ['Talk to us', '/contact']] }]));
const extras = {
  home: page => ({ opening: pick(content.tracks[page.track], ['status', 'core', 'summary', 'specs', 'shortcuts', 'metrics']) }),
  strategy: () => ({ strategy: content.strategy }),
  contact: () => ({ services: Object.fromEntries(allServices.map(service => [service.slug, pick(service, ['title', 'track'])])) })
};
const runtimeContent = page => ({ commands, guide, ...extras[page.view]?.(page) });

const linkList = links => links.map(link => `<a href="${link.href}">${esc(link.label)}</a>`).join('\n          ');

function render(page, { standalone = false } = {}) {
  const practice = content.tracks[page.track];
  const image = standalone ? embeddedImage : hostedImage;
  const slots = {
    CS_ROOT: `data-track="${page.track}"${page.shared ? ' data-shared' : ''}`,
    CS_TITLE: esc(page.title),
    CS_DESCRIPTION: esc(page.description),
    CS_CANONICAL: esc(site.origin + page.path),
    CS_ROBOTS: page.hidden ? '<meta name="robots" content="noindex">' : '',
    CS_ICON: standalone ? favicon : hostedIcon,
    CS_SCOPES: scopeOptions(content.tracks),
    CS_OFFICES: officeAddresses(content.offices),
    CS_NAV_LINKS: linkList(site.links.filter(link => link.nav)),
    // Tighter spacing once more than one published section joins the menu.
    CS_CROWDED: site.links.filter(link => link.nav).length > 1 ? ' crowded' : '',
    CS_FOOTER_LINKS: linkList(site.links),
    CS_MARKETING_WORK_LINK: content.marketingWork.length ? '<a data-tracks="mind" href="/marketing-work">Our work</a>' : '',
    CS_ORBIT_LABEL: `Examples of ${page.track === 'mind' ? 'social channels' : 'automation tools'}: ${esc(practice.orbit.map(key => content.logos[key].name).join(', '))}`,
    CS_ORBIT: orbit(practice.orbit),
    CS_MARQUEE: practice.marquee.map(word => `<span>${esc(word)}</span>`).join(''),
    CS_SHORTCUTS: shortcuts(practice.shortcuts),
    CS_STACK_CARDS: stackCards(practice.stack),
    CS_METRICS: metrics(practice.metrics),
    CS_SERVICES: page.view === 'home' ? serviceList(practice.services.items, image) : '',
    CS_COLLAGE: page.view === 'about' ? collage(content.aboutPhotos, image) : '',
    CS_DATA: JSON.stringify(runtimeContent(page)).replaceAll('<', '\\u003c'),
    CS_DOORWAYS: page.view === 'home' ? doorways(practice.doorways, content.testimonials.machine, image) : '',
    CS_FOUNDERS: page.view === 'about' ? founderCards(content.founders, image) : '',
    CS_APPROACHES: approachPanels(content.tracks)
  };
  let html = frame
    .replace('<!--CS_MAIN-->', () => body(page))
    .replace('<!--CS_DIALOGS-->', () => dialogs[page.view] ? view(dialogs[page.view]) : '')
    .replace(/<!--(CS_\w+)-->|\{\{(CS_\w+)\}\}/g, (marker, comment, value) => {
      const key = comment ?? value;
      if (key === 'CS_STYLES' || key === 'CS_RUNTIME') return marker;
      if (!Object.hasOwn(slots, key)) throw new Error(`Nothing to put in ${marker}.`);
      return slots[key];
    })
    .replace(/\{\{([a-z][\w.]*)\}\}/gi, (_, path) => esc(path.split('.').reduce((value, key) => value[key], practice)))
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(`data-mode="${page.track}">`, `data-mode="${page.track}" aria-current="true">`)
    .replace(/(<a [^<>]*\bdata-home )href="\/"/g, `$1href="${practices[page.track].home}"`)
    .replace(/<nav id="pages"[\s\S]*?<\/nav>/, nav => nav.replace(/<a ([^<>]*)href="([^"#]+)"/g, (link, attributes, href) => {
      if (page.path === href) return `${link} aria-current="page"`;
      return page.path.startsWith(`${href}/`) ? `${link} aria-current="true"` : link;
    }))
    .replace(/src="(art\/[^"]+)"/g, (_, relative) => `src="${image(relative)}"`);
  // A copy opened from disk has no other pages beside it, so it links to the live ones.
  if (standalone) html = html.replace(/href="\/(?!\/)/g, `href="${site.origin}/`);
  const leftover = html.replace(/<!--CS_(?:STYLES|RUNTIME)-->/g, '').match(/<!--(?:CS_|VIEW|END)[^>]*>|\{\{[^}]*\}\}/);
  if (leftover) throw new Error(`${page.path} still contains ${leftover[0]}.`);
  return html
    .replace('<!--CS_STYLES-->', () => standalone ? `<style>\n${css}\n  </style>` : `<link rel="stylesheet" href="${stylesheet}">\n  <script src="${script}" defer></script>`)
    .replace('<!--CS_RUNTIME-->', () => standalone ? `<script>\n${js}</script>` : '');
}

// The security policy in vercel.json names the one inline script by its contents.
const inlineScript = template.match(/<script>([\s\S]*?)<\/script>/)[1];
const inlineHash = `'sha256-${createHash('sha256').update(inlineScript).digest('base64')}'`;
if (!load('vercel.json').includes(inlineHash)) throw new Error(`The inline script changed. Put ${inlineHash} in script-src in vercel.json.`);

for (const page of site.pages) {
  const file = join(dist, page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, render(page));
}
writeFileSync(join(root, 'index.html'), render(site.pages[0], { standalone: true }));
for (const [file, value] of [['sitemap.xml', site.sitemap], ['robots.txt', site.robots]]) {
  writeFileSync(join(root, file), value);
  writeFileSync(join(dist, file), value);
}
console.log('Public pages:', site.pages.filter(page => !page.hidden).map(page => page.path).join(', '));
console.log('Hidden pages:', site.pages.filter(page => page.hidden).map(page => page.path).join(', ') || 'none');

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
