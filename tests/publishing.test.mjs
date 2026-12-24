import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planPublication, founderCards, marketingProof, officeAddresses } from '../src/publishing.mjs';

const load = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const settings = () => JSON.parse(load('src/publishing.json'));
const content = JSON.parse(load('src/studio.json'));
const enabledEntry = { published: true, title: 'Example for a test', paragraphs: ['Example paragraph.'] };

test('public URLs, canonical pages and sitemap are generated from the same plan', () => {
  const config = settings();
  const plan = planPublication(config, content);
  assert.equal(load('sitemap.xml'), plan.sitemap);
  assert.equal(load('dist/sitemap.xml'), plan.sitemap);
  assert.equal(load('robots.txt'), plan.robots);
  const urls = [...plan.sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(urls, plan.live.map(page => config.origin + page.path));
  assert.ok(!urls.some(url => url.includes('#') || url.includes('?')));
  for (const page of plan.live) {
    const name = page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`;
    const html = load(`dist/${name}`);
    assert.ok(html.includes(`<link rel="canonical" href="${config.origin + page.path}">`));
    assert.ok(html.includes(`data-track="${page.track}"`));
    assert.ok(!/<!--CS_|\{\{CS_/.test(html));
  }
  for (const page of config.resources.filter(page => !page.published)) {
    assert.ok(!urls.includes(`${config.origin}/${page.slug}`));
    assert.equal(existsSync(new URL(`../dist/${page.slug}.html`, import.meta.url)), false);
    assert.ok(!load('index.html').includes(`href="#${page.slug}"`));
  }
});

test('only enabled resources with approved entries or a subscription destination can be published', () => {
  const config = settings();
  const journal = config.resources.find(page => page.kind === 'journal');
  const cases = config.resources.find(page => page.kind === 'cases');
  const letter = config.resources.find(page => page.kind === 'newsletter');
  journal.published = true;
  journal.entries = [];
  assert.throws(() => planPublication(config, content), /approved entries/);
  journal.entries = [enabledEntry, { ...enabledEntry, title: 'UNRELEASED', published: false }];
  cases.published = true;
  cases.entries = [enabledEntry];
  letter.published = true;
  letter.subscribeUrl = 'http://example.org/subscribe';
  assert.throws(() => planPublication(config, content), /HTTPS/);
  letter.subscribeUrl = 'https://example.org/subscribe';
  const result = planPublication(config, content);
  assert.equal(result.resources.length, 3);
  assert.ok(!result.resources.some(page => page.html.includes('UNRELEASED')));
  assert.ok(result.resources.find(page => page.id === letter.slug).html.includes('https://example.org/subscribe'));
  for (const page of config.resources) page.published = false;
  assert.equal(planPublication(config, content).resources.length, 0);
  assert.equal(planPublication(config, content).resourceLinks, '');
});

test('unapproved marketing material and unavailable founder photos do not render placeholders', () => {
  const proof = marketingProof({ samples: [{ published: false }], testimonials: [] });
  assert.deepEqual(proof, { sections: '', links: '', commands: [] });
  const approved = marketingProof({
    samples: [{ published: true, title: 'An approved sample', description: 'Example.', url: 'https://example.org/work' }],
    testimonials: [{ published: true, attribution: 'Example client', quote: 'Example statement.' }]
  });
  assert.ok(approved.sections.includes('id="marketing-work"'));
  assert.ok(approved.sections.includes('id="marketing-stories"'));
  assert.ok(approved.commands.every(command => command.track === 'mind'));
  const people = content.founders.map(person => ({ ...person, photo: null }));
  const profiles = founderCards(people, () => assert.fail('No asset was supplied.'));
  assert.ok(!profiles.includes('<img'));
  assert.ok(profiles.includes('Ansh Rudra') && profiles.includes('Swetaa Dhuliya'));
  const addresses = officeAddresses(content.offices);
  assert.match(addresses, /CrystalSteed · Sales office<\/strong><address>Surat, Gujarat, India/);
  assert.match(addresses, /DigiSalts · Sales office<\/strong><address>Kolkata, West Bengal, India/);
});
