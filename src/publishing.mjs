// Build-time only: which pages exist, which of them are public, and the sitemap.
export const esc = input => String(input ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

export const practices = {
  machine: { name: 'Automation', home: '/' },
  mind: { name: 'Marketing', home: '/marketing' }
};

const titleOf = label => `${label} | CrystalSteed`;
const slugPattern = /^[a-z][a-z0-9-]*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const hasContent = value => typeof value === 'string' && value.trim().length > 0;

export function httpsLink(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Provide a public HTTPS content link.');
  return url.href;
}

// A search description made from the first sentences of a service's own copy.
function summarise(copy) {
  let summary = '';
  for (const sentence of copy.split(/(?<=[.?!])\s+/)) {
    if (summary && (summary.length > 80 || summary.length + sentence.length > 200)) break;
    summary = summary ? `${summary} ${sentence}` : sentence;
  }
  return summary;
}

function approvedEntries(resource) {
  const entries = (resource.entries ?? []).filter(item => item.published === true);
  for (const item of entries) {
    const complete = slugPattern.test(item.slug ?? '') && datePattern.test(item.date ?? '') &&
      hasContent(item.title) && hasContent(item.summary) &&
      Array.isArray(item.paragraphs) && item.paragraphs.length > 0 && item.paragraphs.every(hasContent) &&
      (item.topics === undefined || (Array.isArray(item.topics) && item.topics.every(hasContent)));
    if (!complete) throw new Error(`${resource.slug} has an incomplete entry. It needs a slug, date, title, summary and paragraphs.`);
  }
  if (new Set(entries.map(item => item.slug)).size !== entries.length) throw new Error(`${resource.slug} repeats an entry slug.`);
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export function planSite(config, content) {
  const origin = new URL(config.origin).origin;
  if (!origin.startsWith('https://')) throw new Error('Use the production HTTPS origin for canonical URLs.');

  const page = (path, title, description, options) => ({
    path, title: titleOf(title), description, track: 'machine', shared: false, hidden: false, ...options
  });
  // Shared pages keep the colours of the practice the visitor was reading.
  const shared = (path, title, description, view) => page(path, title, description, { view, shared: true });
  const { machine, mind } = content.tracks;

  const pages = [
    page('/', 'Business Automation & Custom Development', machine.description, { view: 'home' }),
    page('/marketing', 'Marketing & Brand Authority', mind.description, { view: 'home', track: 'mind' }),
    shared('/services', 'Automation & Marketing Services', 'Workflow automation, CRM, RPA, microscripts and custom development, plus LinkedIn branding, social media, email and content.', 'services'),
    ...Object.entries(content.tracks).flatMap(([track, practice]) => practice.services.items.map(service =>
      page(`/services/${service.slug}`, service.title, summarise(service.description), { view: 'service', track, service })
    )),
    page('/work', 'Our Work', 'A few solutions CrystalSteed has built: QuoteDesk, Inventory & Production, Enquiry Management and TeamFlow.', { view: 'work' }),
    page('/calculator', 'Wasted Hours Calculator', 'How many ghost employees are you paying? See how much working time one daily task takes from your team.', { view: 'calculator' }),
    page('/strategy', 'Strategy Board & Reach Estimator', 'Choose a starting point for your brand and estimate what consistent marketing could bring in.', { view: 'strategy', track: 'mind' }),
    // Marketing's own samples get a page as soon as the team supplies them.
    ...(content.marketingWork.length ? [page('/marketing-work', 'Marketing Work', 'Samples of the marketing CrystalSteed has made for clients.', { view: 'marketing-work', track: 'mind' })] : []),
    shared('/clients', 'Client Stories', 'What clients say about working with CrystalSteed.', 'clients'),
    shared('/about', 'Founders, Mascots & Our Approach', 'Meet the people and mascots behind CrystalSteed’s automation and marketing practices.', 'about'),
    shared('/faqs', 'FAQs', 'Short answers about CrystalSteed’s automation, custom development and marketing, and how we work with you.', 'faqs'),
    shared('/contact', 'Contact', 'Tell CrystalSteed what takes too long or who you want to reach. We reply within 24 hours.', 'contact'),
    shared('/privacy-policy', 'Privacy Policy', 'What CrystalSteed collects through this website, how it is used and how to have it deleted.', 'privacy-policy'),
    shared('/terms', 'Terms of Engagement', 'Read the CrystalSteed engagement terms for ownership, service levels, payment and privacy.', 'terms')
  ];

  // Perspectives, blog, newsletter and case studies are always built. Until one
  // is published nothing links to it and search engines are told to skip it.
  const taken = new Set([...pages.map(item => item.path.split('/')[1]), 'index', 'home', 'bright', 'api', 'assets']);
  const links = [];
  for (const resource of config.resources) {
    if (!slugPattern.test(resource.slug) || taken.has(resource.slug)) throw new Error('Invalid or duplicate resource slug.');
    if (!['journal', 'cases', 'newsletter'].includes(resource.kind)) throw new Error(`Unknown page kind for ${resource.slug}.`);
    taken.add(resource.slug);
    const published = resource.published === true;
    const entries = approvedEntries(resource);
    if (published && resource.kind !== 'newsletter' && !entries.length) {
      throw new Error(`${resource.slug} needs approved entries before publication.`);
    }
    if (resource.subscribeUrl) httpsLink(resource.subscribeUrl);
    const options = { view: 'resource', shared: true, hidden: !published, resource, entries };
    pages.push(page(`/${resource.slug}`, resource.label, resource.intro, options));
    for (const entry of entries) {
      pages.push(page(`/${resource.slug}/${entry.slug}`, entry.title, entry.summary, { ...options, view: 'entry', entry }));
    }
    if (published) links.push({ href: `/${resource.slug}`, label: resource.label, nav: resource.nav === true });
  }

  const paths = pages.map(item => item.path);
  if (new Set(paths).size !== paths.length) throw new Error('Two pages share the same address.');
  const listed = pages.filter(item => !item.hidden);
  return {
    origin, pages, links,
    sitemap: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map(item => `  <url><loc>${esc(origin + item.path)}</loc></url>`).join('\n')}\n</urlset>\n`,
    robots: `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`
  };
}
