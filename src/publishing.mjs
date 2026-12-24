
// Build-time only. Drafts and their contents never enter the public shell.
const esc = input => String(input ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const titleOf = label => `${label} | CrystalSteed`;
const entry = (id, path, title, description, track = 'machine') => ({ id, path, title, description, track });
const hasContent = value => typeof value === 'string' && value.trim().length > 0;

function httpsLink(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Provide a public HTTPS content link.');
  return esc(url.href);
}

export function planPublication(config, content) {
  const origin = new URL(config.origin).origin;
  if (!origin.startsWith('https://')) throw new Error('Use the production HTTPS origin for canonical URLs.');
  const live = [
    entry('machine', '/', titleOf('Business Automation & Custom Development'), content.tracks.machine.description),
    entry('mind', '/marketing', titleOf('Marketing & Brand Authority'), content.tracks.mind.description, 'mind'),
    entry('about', '/about', titleOf('Founders, Mascots & Our Approach'), 'Meet the people and mascots behind CrystalSteed’s automation and marketing practices.'),
    entry('terms', '/terms', titleOf('Terms of Engagement'), 'Read the CrystalSteed engagement terms for ownership, service levels, payment and privacy.')
  ];
  const reserved = new Set(['machine', 'mind', 'home', 'index', 'marketing', 'about', 'terms', 'bright', 'api']);
  const resources = [];
  for (const page of config.resources) {
    if (!/^[a-z][a-z0-9-]*$/.test(page.slug) || reserved.has(page.slug)) throw new Error('Invalid or duplicate resource slug.');
    reserved.add(page.slug);
    if (page.published !== true) continue;
    const items = (page.entries || []).filter(item => item.published === true);
    if (!['journal', 'cases', 'newsletter'].includes(page.kind)) throw new Error(`Unknown page kind for ${page.slug}.`);
    if (page.kind !== 'newsletter' && !items.length) throw new Error(`${page.slug} needs approved entries before publication.`);
    for (const item of items) {
      if (!hasContent(item.title) || !Array.isArray(item.paragraphs) || !item.paragraphs.length || !item.paragraphs.every(hasContent)) {
        throw new Error(`${page.slug} has an incomplete public entry.`);
      }
    }
    const subscribe = page.kind === 'newsletter' ? httpsLink(page.subscribeUrl) : '';
    const listing = items.map(item => `<article class="resource-entry">
      ${item.label ? `<span class="eyebrow">${esc(item.label)}</span>` : ''}<h2>${esc(item.title)}</h2>
      ${item.paragraphs.map(text => `<p>${esc(text)}</p>`).join('\n')}
    </article>`).join('\n');
    resources.push({
      id: page.slug,
      label: page.label,
      html: `<article id="${page.slug}" data-page class="wrap document" hidden>
        <div class="spread page-bar"><a class="text-link" href="#hero">← Back to home</a><span class="eyebrow">${esc(page.label)}</span></div>
        <header class="page-lead"><span class="tag">CrystalSteed</span><h1>${esc(page.title)}</h1><p>${esc(page.intro)}</p></header>
        ${subscribe ? `<a class="btn" href="${subscribe}" target="_blank" rel="noopener">Subscribe by email ↗</a>` : ''}
        ${listing}</article>`
    });
    live.push(entry(page.slug, `/${page.slug}`, titleOf(page.label), page.intro));
  }
  return {
    origin, live, resources,
    pageMeta: Object.fromEntries(live.map(page => [page.id, { title: page.title, description: page.description }])),
    publishedPages: Object.fromEntries(resources.map(page => [page.id, titleOf(page.label)])),
    resourceLinks: resources.map(page => `<a href="#${page.id}">${esc(page.label)}</a>`).join('\n'),
    sitemap: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${live.map(page => `  <url><loc>${esc(origin + page.path)}</loc></url>`).join('\n')}\n</urlset>\n`,
    robots: `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`
  };
}

export function founderCards(founders, imageData) {
  return founders.map(person => {
    const photo = person.photo ? `<img class="avatar" alt="${esc(person.name)}" src="${imageData(person.photo)}" width="76" height="76" loading="lazy">` : '';
    return `<article>${photo}<span class="eyebrow">${esc(person.discipline)}</span><h3>${esc(person.name)}</h3>
      <h4>${esc(person.role)}</h4><small>${esc(person.location)}</small><p>${esc(person.bio)}</p>
      <a class="text-link" href="#services" data-mode="${esc(person.mode)}">Explore ${person.mode === 'mind' ? 'marketing' : 'automation'} →</a></article>`;
  }).join('\n');
}

export function officeAddresses(offices, compact = false) {
  const places = compact ? offices.filter(office => office.brand === 'CrystalSteed') : offices;
  return `<div class="office-addresses${compact ? ' compact-offices' : ''}">${places.map(office => {
    const where = [office.street, office.city, office.region, office.country].filter(Boolean).map(esc).join(', ');
    return `<div><strong>${esc(office.brand)} · ${esc(office.label)}</strong><address>${where}</address></div>`;
  }).join('')}</div>`;
}

export function marketingProof(proof) {
  const samples = proof.samples.filter(item => item.published === true);
  const testimonials = proof.testimonials.filter(item => item.published === true);
  const sections = [];
  const links = [];
  const commands = [];
  function add(id, title, body) {
    sections.push(`<section id="${id}" class="chapter" data-tracks="mind" hidden><div class="wrap">
      <header class="section-heading"><span class="tag">Marketing</span><h2>${title}</h2></header>
      <div class="thirds">${body}</div></div></section>`);
    links.push(`<a href="#${id}" data-tracks="mind" hidden>${title}</a>`);
    commands.push({ action: id, title, description: 'From our marketing practice', keyword: 'MARKETING', track: 'mind' });
  }
  if (samples.length) add('marketing-work', 'Marketing samples', samples.map(item => {
    if (!hasContent(item.title) || !hasContent(item.description)) throw new Error('Marketing samples require a title and description.');
    return `<article><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p>${item.url ? `<a class="text-link" href="${httpsLink(item.url)}" target="_blank" rel="noopener">View work ↗</a>` : ''}</article>`;
  }).join(''));
  if (testimonials.length) add('marketing-stories', 'Marketing client stories', testimonials.map(item => {
    if (!hasContent(item.quote) || !hasContent(item.attribution)) throw new Error('Marketing testimonials need an approved quote and attribution.');
    return `<article><blockquote>${esc(item.quote)}</blockquote><p>${esc(item.attribution)}</p></article>`;
  }).join(''));
  return { sections: sections.join('\n'), links: links.join('\n'), commands };
}
