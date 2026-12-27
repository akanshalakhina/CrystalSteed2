import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { clientsPage, entryPage, founderCards, marketingWorkPage, officeAddresses, resourcePage } from '../src/pages.mjs';
import { planSite } from '../src/publishing.mjs';

const at = relative => new URL(`../${relative}`, import.meta.url);
const load = relative => readFileSync(at(relative), 'utf8');
const settings = () => JSON.parse(load('src/publishing.json'));
const content = JSON.parse(load('src/studio.json'));
const plan = planSite(settings(), content);
const builtFile = path => `dist/${path === '/' ? 'index' : path.slice(1)}.html`;
const html = new Map(plan.pages.map(page => [page.path, load(builtFile(page.path))]));
// Page markup without the inline script, whose templates also contain links.
const markup = path => html.get(path).replace(/<script[^>]*>[\s\S]*?<\/script>/g, '');
const links = path => [...markup(path).matchAll(/<a [^>]*href="([^"]+)"/g)].map(match => match[1].replaceAll('&amp;', '&'));
const post = {
  published: true, slug: 'first-post', date: '2026-12-28', title: 'A first post',
  summary: 'What the post covers.', paragraphs: ['A first paragraph.', '## A subheading', 'A second paragraph.']
};

// The team pointed to ds-revamp.vercel.app for the pages: Home, About, Services with
// a page each, Perspectives, Blog, FAQs, Work With Us (Contact here), Privacy and Terms.
test('the site has the pages the team asked for', () => {
  const services = Object.values(content.tracks).flatMap(track => track.services.items.map(item => `/services/${item.slug}`));
  assert.equal(services.length, 12);
  const listed = plan.pages.filter(page => !page.hidden).map(page => page.path);
  assert.deepEqual(listed, [
    '/', '/marketing', '/services', ...services, '/work', '/calculator', '/strategy', '/clients',
    '/about', '/faqs', '/contact', '/privacy-policy', '/terms'
  ]);
  assert.deepEqual(plan.pages.filter(page => page.hidden).map(page => page.path), ['/perspectives', '/blog', '/newsletter', '/case-studies']);
});

test('it is a multi-page site: each part has a page of its own', () => {
  const owners = {
    work: '/work', 'time-estimator': '/calculator', 'who-we-help': '/calculator', 'strategy-board': '/strategy',
    'authority-model': '/strategy', testimonials: '/clients', intake: '/contact', mascots: '/about', 'practice-approach': '/about'
  };
  for (const [id, owner] of Object.entries(owners)) {
    const found = plan.pages.filter(page => markup(page.path).includes(`id="${id}"`)).map(page => page.path);
    assert.deepEqual(found, [owner], id);
  }
  // The homepages only introduce those pages and lead to them.
  for (const [path, targets] of [['/', ['/work', '/calculator', '/clients']], ['/marketing', ['/strategy', '/strategy#authority-model', '/clients']]]) {
    const doorways = [...markup(path).matchAll(/<a class="doorway" href="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(doorways, targets);
    assert.equal(markup(path).match(/<section/g).length, 4, path);
  }
  // Links are ordinary addresses, so every page also works without JavaScript.
  for (const page of plan.pages) {
    for (const link of links(page.path).filter(href => href.startsWith('#'))) assert.ok(markup(page.path).includes(`id="${link.slice(1)}"`), link);
  }
});

test('the sitemap lists every public page once and nothing hidden', () => {
  for (const file of ['sitemap.xml', 'dist/sitemap.xml']) assert.equal(load(file), plan.sitemap);
  for (const file of ['robots.txt', 'dist/robots.txt']) assert.equal(load(file), plan.robots);
  const listed = [...plan.sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(listed, plan.pages.filter(page => !page.hidden).map(page => plan.origin + page.path));
});

test('each page is complete, with its own title, address and single main heading', () => {
  const titles = new Set();
  for (const page of plan.pages) {
    const source = html.get(page.path);
    assert.ok(source.includes(`<link rel="canonical" href="${plan.origin + page.path}">`), page.path);
    assert.ok(source.includes(`data-track="${page.track}"`), page.path);
    assert.equal(source.includes('<meta name="robots" content="noindex">'), page.hidden, page.path);
    assert.doesNotMatch(markup(page.path), /<!--(?:CS_|VIEW|END)|\{\{/, page.path);
    assert.equal(markup(page.path).match(/<h1[\s>]/g).length, 1, page.path);
    assert.ok(page.description.length >= 40, page.path);
    titles.add(page.title);
    const ids = [...markup(page.path).matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${page.path} repeats an id`);
  }
  assert.equal(titles.size, plan.pages.length);
});

test('every internal link and file leads somewhere, and nothing links to a hidden page', () => {
  const hidden = plan.pages.filter(page => page.hidden).map(page => page.path);
  for (const page of plan.pages) {
    for (const link of links(page.path)) {
      if (/^(?:https:|mailto:)/.test(link)) continue;
      const url = new URL(link, plan.origin + page.path);
      assert.ok(html.has(url.pathname), `${page.path} links to ${link}`);
      if (url.hash) assert.ok(markup(url.pathname).includes(`id="${url.hash.slice(1)}"`), `${page.path} links to ${link}`);
      if (!page.hidden) assert.ok(!hidden.includes(url.pathname), `${page.path} links to hidden ${link}`);
    }
    for (const [, file] of markup(page.path).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      assert.ok(existsSync(at(`dist${file}`)), `${page.path} needs ${file}`);
    }
  }
});

test('photographs rest in black and white, describe themselves and are credited', () => {
  const credits = load('art/photos/CREDITS.md');
  for (const file of readdirSync(at('art/photos')).filter(name => name.endsWith('.webp'))) assert.ok(credits.includes(`\`${file}\``), file);
  for (const track of Object.values(content.tracks)) {
    for (const { slug, photo } of track.services.items) {
      assert.ok(existsSync(at(photo.src)), photo.src);
      assert.ok(photo.alt.length > 15, slug);
      for (const path of ['/services', `/services/${slug}`]) assert.match(markup(path), new RegExp(`class="bw-photo" src="/assets/${slug}\\.`), path);
    }
  }
  for (const page of plan.pages) {
    for (const [image] of markup(page.path).matchAll(/<img [^>]*src="[^"]+"[^>]*>/g)) {
      assert.ok(image.includes('bw-photo') && image.includes(' alt="'), `${page.path}: ${image}`);
    }
  }
});

test('pages share one script and one stylesheet, and carry only their own data', () => {
  const files = new Set(plan.pages.map(page => [...html.get(page.path).matchAll(/"(\/assets\/studio\.[^"]+)"/g)].map(match => match[1]).join()));
  assert.equal(files.size, 1);
  for (const page of plan.pages) {
    const data = JSON.parse(html.get(page.path).match(/id="page-data">([\s\S]*?)<\/script>/)[1]);
    assert.equal('strategy' in data, page.path === '/strategy', page.path);
    assert.equal('services' in data, page.path === '/contact', page.path);
    assert.ok(html.get(page.path).length < 90000, page.path);
  }
});

test('requested wording and removals hold on every page', () => {
  for (const track of Object.values(content.tracks)) {
    for (const service of track.services.items) {
      const words = service.description.split(/\s+/).length;
      assert.ok(words >= 45 && words <= 60, `${service.title} has ${words} words`);
    }
  }
  const custom = content.tracks.machine.services.items.at(-1).description;
  for (const kind of ['software', 'websites', 'mobile apps', 'web applications']) assert.ok(custom.includes(kind));
  for (const [path, source] of html) {
    assert.doesNotMatch(source, /pause motion|hybrid|kolkata|digisalts/i, path);
    assert.match(markup(path), /<strong>Sales office<\/strong><address>Surat, Gujarat, India<\/address>/, path);
  }
  // "Inside our builds" is not part of Marketing: nothing there leads to it.
  for (const page of plan.pages.filter(item => item.track === 'mind' || item.shared)) {
    for (const [link] of markup(page.path).matchAll(/<a [^>]*href="\/(?:work|calculator)[^>]*>/g)) {
      assert.ok(link.includes('data-tracks="machine"'), `${page.path}: ${link}`);
    }
  }
  assert.equal(content.faqs.flatMap(group => group.questions).length, markup('/faqs').match(/<details class="faq">/g).length);
  for (const { name, bio } of content.founders) {
    assert.ok(markup('/about').includes(name) && markup('/about').includes(bio.at(-1)), `${name} speaks on the About page`);
  }
  assert.match(markup('/calculator'), /Ghost employees paid[\s\S]*Wasted hours \/ day[\s\S]*entire month’s worth of working time/);
});

test('perspectives, blog, newsletter and case studies can be shown later without recoding', () => {
  const config = settings();
  const [, journal, letter, cases] = config.resources;
  assert.equal(journal.slug, 'blog');
  journal.published = true;
  assert.throws(() => planSite(config, content), /approved entries/);
  journal.entries = [{ ...post, summary: '' }];
  assert.throws(() => planSite(config, content), /incomplete entry/);
  const older = { ...post, slug: 'older-post', date: '2026-12-20', title: 'An older post', topics: ['Marketing'] };
  journal.entries = [older, { ...post, topics: ['Automation'] }, { ...post, slug: 'draft', title: 'UNRELEASED', published: false }];
  letter.published = true;
  letter.subscribeUrl = 'http://example.org/subscribe';
  assert.throws(() => planSite(config, content), /HTTPS/);
  letter.subscribeUrl = null;

  const site = planSite(config, content);
  const page = path => site.pages.find(item => item.path === path);
  assert.deepEqual(site.links.map(link => [link.href, link.nav]), [['/blog', true], ['/newsletter', false]]);
  for (const path of ['/blog', '/blog/first-post', '/newsletter']) {
    assert.equal(page(path).hidden, false);
    assert.ok(site.sitemap.includes(`<loc>${site.origin}${path}</loc>`));
  }
  assert.equal(page('/case-studies').hidden, true);
  assert.ok(!site.sitemap.includes('case-studies'));
  assert.equal(page('/blog/draft'), undefined);
  const list = resourcePage(page('/blog'));
  assert.ok(list.includes('href="/blog/first-post"') && list.includes('28 December 2026') && !list.includes('UNRELEASED'));
  assert.ok(list.indexOf('first-post') < list.indexOf('older-post'), 'The newest post comes first');
  assert.match(list, /data-topic="Automation"[\s\S]*data-topic="Marketing"/);
  const article = entryPage(page('/blog/first-post'));
  assert.ok(article.includes('<h2>A subheading</h2>') && article.includes('<p>A second paragraph.</p>'));
  assert.match(article, /Read next\.[\s\S]*An older post/);
  assert.ok(resourcePage(page('/newsletter')).includes('id="subscribe"'));

  // An entry can be checked at its own address while the section stays hidden.
  cases.entries = [post];
  const preview = planSite(config, content);
  assert.equal(preview.pages.find(item => item.path === '/case-studies/first-post').hidden, true);
});

test('team material replaces the placeholders when it arrives', () => {
  const [ansh, swetaa] = content.founders;
  const cards = founderCards([ansh, { ...swetaa, photo: 'art/founders/swetaa.webp' }], path => `/${path}`);
  assert.match(cards, /<span class="avatar" aria-hidden="true">AR<\/span>/);
  assert.match(cards, /<blockquote><p>“I’ve been coding[^]*?<\/p><p>BCA graduate[^]*?it won’t last\.”<\/p><\/blockquote><ul class="tags">/);
  assert.match(cards, /<img class="avatar bw-photo" alt="Swetaa Dhuliya" src="\/art\/founders\/swetaa.webp"/);

  const { machine } = content.testimonials;
  const shared = clientsPage({ machine, mind: [] });
  assert.match(shared, /<div class="voice-feature" data-switcher>/);
  assert.match(shared, /<span class="tag">Client voices · sample stories<\/span>/);
  const own = { name: 'Example client', short: 'Example', initials: 'EC', project: 'Newsletter', excerpt: 'Example.', quote: '' };
  const separate = clientsPage({ machine, mind: [own] });
  assert.match(separate, /data-tracks="mind">Client voices<\/span>/);
  assert.ok(separate.includes('id="marketing-voice-0"'));

  // Marketing samples bring their own page, which belongs to Marketing only.
  assert.ok(!plan.pages.some(page => page.path === '/marketing-work'));
  const samples = [{ title: 'A sample', description: 'Example.', url: 'https://example.org/work' }];
  const withSamples = planSite(settings(), { ...content, marketingWork: samples });
  assert.equal(withSamples.pages.find(page => page.path === '/marketing-work').track, 'mind');
  const imageUrl = path => `/${path}`;
  assert.ok(marketingWorkPage(samples, imageUrl).includes('href="https://example.org/work"'));
  assert.ok(marketingWorkPage([{ ...samples[0], photo: 'art/photos/blogging.webp' }], imageUrl).includes('class="bw-photo"'));
  assert.throws(() => marketingWorkPage([{ title: 'A sample' }], imageUrl), /description/);
  assert.ok(officeAddresses([{ label: 'Sales office', street: '1 Example Road', city: 'Surat', region: 'Gujarat', country: 'India' }])
    .includes('<address>1 Example Road, Surat, Gujarat, India</address>'));
});
