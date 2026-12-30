// Build-time only: page sections made from src/studio.json and src/publishing.json.
import { esc, httpsLink, practices } from './publishing.mjs';

const arrow = '<svg class="icon" aria-hidden="true"><use href="#arrow"/></svg>';
const tags = points => `<ul class="tags">${points.map(point => `<li>${esc(point)}</li>`).join('')}</ul>`;
const twoDigits = number => String(number).padStart(2, '0');

// Photographs rest in black and white and take their colour on hover.
export function photograph(picture, imageUrl, { className = 'photo', eager = false } = {}) {
  return `<span class="${className}"><img class="bw-photo" src="${imageUrl(picture.src)}" alt="${esc(picture.alt)}" width="960" height="640" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span>`;
}
export const collage = (pictures, imageUrl) => `<div class="collage">${pictures.map(picture => photograph(picture, imageUrl, { eager: true })).join('')}</div>`;

function pageBar(back, label, attributes = '') {
  return `<div class="spread page-bar"><a class="text-link" ${back.home ? 'data-home ' : ''}href="${back.href}">← ${back.text}</a><span class="eyebrow"${attributes}>${esc(label)}</span></div>`;
}
const backHome = { href: '/', text: 'Back to home', home: true };

export const shortcuts = items => items.map(([label, href]) =>
  `<a href="${href}">${esc(label)} <svg class="icon" aria-hidden="true"><use href="#diagonal"/></svg></a>`).join('');

// Two more cards wait behind the opening one. setupStack in studio.js brings them forward.
export const stackCards = cards => cards.map((card, index) => `
              <article class="stack-card" data-place="${cards.length - index}">
                <div class="stack-face" inert>
                  <p class="stack-title">${esc(card.title)}</p>
                  <p>${esc(card.text)}</p>
                  <div class="actions stack-links">${shortcuts(card.links)}</div>
                </div>
                <button type="button" class="stack-lift" aria-label="Show card: ${esc(card.title)}" hidden></button>
              </article>`).join('').trim();

export const metrics = items => items.map((item, index) => `
          <button type="button" class="metric" data-metric="${index}" aria-label="${esc(item.value)} ${esc(item.label)}" aria-haspopup="dialog"><strong>${esc(item.value)}</strong>${esc(item.label)}</button>`).join('');

// The homepage leads to the other pages instead of containing them.
export function doorways(items, voices, imageUrl) {
  const visuals = {
    image: item => `<img class="bw-photo" src="${imageUrl(item.image)}" alt="" loading="lazy" decoding="async">`,
    figure: item => `<span class="doorway-figure"><strong>${esc(item.figure[0])}</strong>${esc(item.figure[1])}</span>`,
    steps: item => `<span class="doorway-steps">${item.steps.map(step => `<span>${esc(step)}</span>`).join('')}</span>`,
    voices: () => `<span class="doorway-voices"><span class="doorway-quote">“</span>${voices.map(voice => `<span class="voice-initials">${esc(voice.initials)}</span>`).join('')}</span>`
  };
  return items.map(item => `
            <a class="doorway" href="${item.href}">
              <span class="doorway-visual" aria-hidden="true">${visuals[item.visual](item)}</span>
              <span class="doorway-copy"><span class="eyebrow">${esc(item.label)}</span><strong>${esc(item.title)}</strong><span>${esc(item.text)}</span></span>
              ${arrow}
            </a>`).join('');
}

export function serviceList(items, imageUrl) {
  return `<div class="service-list">${items.map((service, index) => `
    <details${index ? '' : ' open'}><summary><span class="eyebrow">${esc(service.label)}</span><span>${esc(service.title)}</span></summary>
      <div class="answer">${photograph(service.photo, imageUrl)}
        <div><p>${esc(service.description)}</p>${tags(service.points)}
          <a class="text-link service-more" href="/services/${service.slug}" aria-label="See what’s included in ${esc(service.title)}">See what’s included →</a></div></div>
    </details>`).join('')}</div>`;
}

export function servicesPage(tracks, imageUrl) {
  const sections = Object.entries(tracks).map(([mode, practice]) => {
    const id = practices[mode].name.toLowerCase();
    return `<section id="${id}" aria-labelledby="${id}-title">
        <header class="founder-header"><span class="tag">${practices[mode].name}</span><h2 id="${id}-title">${esc(practice.services.heading[1])}</h2></header>
        <div class="service-cards">${practice.services.items.map(service => `
          <article class="service-card with-photo"><a class="photo-link" href="/services/${service.slug}" tabindex="-1" aria-hidden="true">${photograph({ ...service.photo, alt: '' }, imageUrl)}</a>
            <div class="service-copy"><span class="eyebrow">${esc(service.label)}</span>
              <h3><a href="/services/${service.slug}">${esc(service.title)}</a></h3>
              <p>${esc(service.description)}</p>${tags(service.points)}
              <a class="text-link" href="/services/${service.slug}" aria-label="See what’s included in ${esc(service.title)}">See what’s included →</a></div>
          </article>`).join('')}
        </div>
      </section>`;
  });
  return `<article id="services-page" class="wrap document">
      ${pageBar(backHome, 'Services')}
      <header class="page-lead"><span class="tag">What we do</span><h1>Services.</h1>
        <p>Automation takes care of repetitive work. Marketing helps the right people find you. Choose a service to see what is included.</p>
      </header>
      ${sections.join('\n      ')}
    </article>`;
}

export function approachSteps(approach, level) {
  return `<ol class="practice-steps">${approach.steps.map(([title, text], index) => `
          <li><span class="step-number" aria-hidden="true">${twoDigits(index + 1)}</span><h${level}>${esc(title)}</h${level}><p>${esc(text)}</p></li>`).join('')}
        </ol>${approach.note ? `\n        <p class="approach-note">${esc(approach.note)}</p>` : ''}`;
}

export function approachPanels(tracks) {
  return Object.entries(tracks).map(([mode, { approach }]) =>
    `<div class="approach" data-tracks="${mode}"><h3>${esc(approach.title)}</h3>
        ${approachSteps(approach, 4)}</div>`).join('\n        ');
}

export function servicePage({ service, track }, tracks, imageUrl) {
  const practice = tracks[track];
  const { name } = practices[track];
  const others = practice.services.items.filter(item => item !== service);
  return `<article id="service-page" class="wrap document">
      ${pageBar({ href: `/services#${name.toLowerCase()}`, text: 'All services' }, service.label)}
      <header class="page-lead with-media"><div><span class="tag">${name} service</span><h1>${esc(service.title)}</h1>
        <p>${esc(service.description)}</p>
        <div class="actions"><a class="btn" href="/contact?service=${service.slug}">Talk to us about this ${arrow}</a>${track === 'machine' ? '<a class="text-link" href="/work">See our work →</a>' : ''}</div></div>
        ${photograph(service.photo, imageUrl, { eager: true })}
      </header>
      <section aria-labelledby="included-title">
        <header class="founder-header"><span class="tag">${esc(service.title)}</span><h2 id="included-title">What’s included.</h2></header>
        <div class="included">${service.included.map(([title, text]) => `
          <article><h3>${esc(title)}</h3><p>${esc(text)}</p></article>`).join('')}
        </div>
      </section>
      <section aria-labelledby="service-approach-title">
        <header class="founder-header"><span class="tag">Our approach</span><h2 id="service-approach-title">${esc(practice.approach.title)}</h2></header>
        ${approachSteps(practice.approach, 3)}
      </section>
      <section aria-labelledby="other-services-title">
        <header class="founder-header"><span class="tag">${name}</span><h2 id="other-services-title">Other ${name.toLowerCase()} services.</h2></header>
        <nav class="service-links" aria-label="Other ${name.toLowerCase()} services">${others.map(item => `
          <a href="/services/${item.slug}">${esc(item.title)} ${arrow}</a>`).join('')}
        </nav>
      </section>
    </article>`;
}

// Founders speak for themselves. Initials hold the place of a photograph until it is supplied.
export function founderCards(founders, imageUrl) {
  return founders.map(person => {
    const initials = person.name.split(' ').map(word => word[0]).join('');
    const portrait = person.photo
      ? `<img class="avatar bw-photo" alt="${esc(person.name)}" src="${imageUrl(person.photo)}" width="76" height="76" loading="lazy">`
      : `<span class="avatar" aria-hidden="true">${esc(initials)}</span>`;
    const { name, home } = practices[person.mode];
    return `<article>${portrait}<span class="eyebrow">${esc(person.discipline)}</span><h3>${esc(person.name)}</h3>
            <h4>${esc(person.role)}</h4><small>${esc(person.location)}</small>
            <blockquote><p>“${person.bio.map(esc).join('</p><p>')}”</p></blockquote>${tags(person.focus)}
            <a class="text-link" href="${home}">Explore ${name.toLowerCase()} →</a></article>`;
  }).join('\n          ');
}

export function officeAddresses(offices) {
  return `<div class="office-addresses">${offices.map(office => {
    const lines = [office.street, office.city, office.region, office.country].filter(Boolean).map(esc).join(', ');
    return `<div><strong>${esc(office.label)}</strong><address>${lines}</address></div>`;
  }).join('')}</div>`;
}

// One set of client stories serves both practices until marketing has its own.
export function clientsPage({ machine, mind }) {
  const own = mind.length > 0;
  const groups = own ? [['machine', machine], ['mind', mind]] : [[null, machine]];
  const only = mode => mode ? ` data-tracks="${mode}"` : '';
  const labels = groups.map(([mode, voices]) =>
    `<span class="tag"${only(mode)}>Client voices${voices.some(voice => voice.sample) ? ' · sample stories' : ''}</span>`);
  const features = groups.map(([mode, voices]) => {
    const id = mode === 'mind' ? 'marketing-voice' : 'voice';
    return `<div class="voice-feature" data-switcher${only(mode)}>
            <div class="voice-stage">
              <span class="quote-mark" aria-hidden="true">“</span>${voices.map((voice, index) => `
              <div class="voice-panel" id="${id}-${index}" role="tabpanel" aria-labelledby="${id}-tab-${index}"${index ? ' hidden' : ''}>
                <figure><blockquote>“${esc(voice.excerpt)}”</blockquote>
                  <figcaption><strong>${esc(voice.name)}</strong><span>${esc(voice.project)}</span></figcaption>
                </figure>
                ${voice.quote ? `<details class="quote-more"><summary>Full testimonial</summary><p>“${esc(voice.quote)}”</p></details>` : ''}
              </div>`).join('')}
            </div>
            <div class="voice-bottom">
              <div class="voice-tabs" role="tablist" aria-label="Choose a client testimonial">${voices.map((voice, index) => `
                <button type="button" role="tab" id="${id}-tab-${index}" aria-controls="${id}-${index}" aria-selected="${!index}" tabindex="${index ? -1 : 0}"><span class="voice-initials" aria-hidden="true">${esc(voice.initials)}</span><span>${esc(voice.short)}</span></button>`).join('')}
              </div>
              <div class="voice-pager"><span class="visually-hidden" role="status" data-switch-status></span>
                <button type="button" class="round-arrow" data-step="-1" aria-label="Previous testimonial">←</button>
                <button type="button" class="round-arrow" data-step="1" aria-label="Next testimonial">→</button>
              </div>
            </div>
          </div>`;
  });
  return `<section id="testimonials" class="chapter page-chapter" aria-labelledby="voices-title">
        <div class="wrap">
          ${pageBar(backHome, 'Clients')}
          <header class="section-heading">${labels.join('')}<h1 id="voices-title">In their words.</h1></header>
          ${features.join('\n          ')}
          <div class="actions"><a class="btn" href="/contact">Talk to us ${arrow}</a><a class="text-link" data-tracks="machine" href="/work">See our work →</a></div>
        </div>
      </section>`;
}

// Marketing work gets this page once the team supplies samples.
export function marketingWorkPage(samples, imageUrl) {
  return `<article id="marketing-work-page" class="wrap document">
      ${pageBar(backHome, 'Our work')}
      <header class="page-lead"><span class="tag">Selected work</span><h1>Marketing we have made.</h1></header>
      <section aria-label="Marketing samples">
        <div class="service-cards">${samples.map(sample => {
          if (!sample.title || !sample.description) throw new Error('Marketing samples need a title and a description.');
          return `
          <article class="service-card${sample.photo ? ' with-photo' : ''}">${sample.photo ? photograph({ src: sample.photo, alt: sample.title }, imageUrl) : ''}<div class="service-copy"><h3>${esc(sample.title)}</h3><p>${esc(sample.description)}</p>${sample.url ? `<a class="text-link" href="${esc(httpsLink(sample.url))}" target="_blank" rel="noopener">View work ↗</a>` : ''}</div></article>`;
        }).join('')}
        </div>
      </section>
    </article>`;
}

export const scopeOptions = tracks => Object.entries(tracks).map(([mode, practice]) =>
  `<optgroup label="${practices[mode].name}" data-mode="${mode}">${practice.scopes.map(title => `<option>${esc(title)}</option>`).join('')}</optgroup>`).join('');

export function faqsPage(groups) {
  const anchor = topic => `faq-${topic.toLowerCase().replaceAll(' ', '-')}`;
  return `<article id="faqs-page" class="wrap document">
      ${pageBar(backHome, 'FAQs')}
      <header class="page-lead"><span class="tag">Good to know</span><h1>FAQs.</h1><p>Short answers about what we do and how we work with you.</p></header>
      <nav class="clause-nav" aria-label="Question topics"><span class="eyebrow">Jump to</span>${groups.map(group => `<a href="#${anchor(group.topic)}">${esc(group.topic)}</a>`).join('')}</nav>
      ${groups.map(group => `<section class="clause" id="${anchor(group.topic)}" aria-labelledby="${anchor(group.topic)}-title">
        <span class="eyebrow">${esc(group.topic)}</span>
        <div><h2 class="visually-hidden" id="${anchor(group.topic)}-title">${esc(group.topic)} questions</h2>${group.questions.map(([question, answer]) => `
          <details class="faq"><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join('')}
        </div>
      </section>`).join('\n      ')}
      <div class="aside-row"><div><h3>Have a different question?</h3><p>Tell us about your business and we will reply within 24 hours.</p></div><a class="btn" href="/contact">Talk to us ${arrow}</a></div>
    </article>`;
}

const longDate = date => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
const readingTime = entry => `${Math.max(1, Math.round(entry.paragraphs.join(' ').split(/\s+/).length / 200))} min read`;
const byline = entry => `<span class="eyebrow"><time datetime="${entry.date}">${longDate(entry.date)}</time> · ${readingTime(entry)}</span>`;

function entryCard(resource, entry, level, imageUrl) {
  const href = `/${resource.slug}/${entry.slug}`;
  const picture = entry.photo ? `<a class="photo-link" href="${href}" tabindex="-1" aria-hidden="true">${photograph({ src: entry.photo, alt: '' }, imageUrl)}</a>` : '';
  return `<article class="service-card${picture ? ' with-photo' : ''}" data-topics="${esc((entry.topics ?? []).join('|'))}">${picture}
            <div class="service-copy">${byline(entry)}
              <h${level}><a href="${href}">${esc(entry.title)}</a></h${level}><p>${esc(entry.summary)}</p>${entry.topics?.length ? tags(entry.topics) : ''}
              <a class="text-link" href="${href}" aria-label="Read ${esc(entry.title)}">Read more →</a></div>
          </article>`;
}

function subscribeForm(resource) {
  if (resource.subscribeUrl) return `<a class="btn" href="${esc(httpsLink(resource.subscribeUrl))}" target="_blank" rel="noopener">Subscribe by email ${arrow}</a>`;
  return `<form id="subscribe" class="subscribe" aria-label="Newsletter sign-up">
          <label for="subscriber">Email address</label>
          <div class="subscribe-row"><input id="subscriber" name="contact" type="email" required maxlength="200" autocomplete="email" placeholder="you@business.com">
            <button type="submit" class="btn">Subscribe ${arrow}</button></div>
          <p class="note">We only use your address to send the newsletter.</p>
          <div id="subscribe-feedback" role="status"></div>
        </form>`;
}

export function resourcePage({ resource, entries }, imageUrl) {
  const topics = [...new Set(entries.flatMap(entry => entry.topics ?? []))];
  const filter = topics.length > 1
    ? `<div class="choices" id="topics" role="group" aria-label="Filter by topic"><button type="button" data-topic="" aria-pressed="true">All</button>${topics.map(topic =>
      `<button type="button" data-topic="${esc(topic)}" aria-pressed="false">${esc(topic)}</button>`).join('')}</div>`
    : '';
  const list = entries.length
    ? `${filter}<div class="service-cards entry-list">
          ${entries.map(entry => entryCard(resource, entry, 2, imageUrl)).join('\n          ')}
        </div>`
    : `<p class="empty-note">${esc(resource.empty)}</p>`;
  return `<article id="resource-page" class="wrap document">
      ${pageBar(backHome, resource.label)}
      <header class="page-lead"><span class="tag">CrystalSteed</span><h1>${esc(resource.title)}</h1><p>${esc(resource.intro)}</p></header>
      <section aria-label="${esc(resource.label)}">
        ${resource.kind === 'newsletter' ? subscribeForm(resource) : list}
      </section>
    </article>`;
}

// A paragraph that starts with "## " becomes a subheading.
const prose = paragraph => paragraph.startsWith('## ') ? `<h2>${esc(paragraph.slice(3))}</h2>` : `<p>${esc(paragraph)}</p>`;
export function entryPage({ resource, entry, entries }, imageUrl) {
  const others = entries.filter(item => item !== entry).slice(0, 2);
  return `<article id="entry-page" class="wrap document">
      ${pageBar({ href: `/${resource.slug}`, text: resource.label }, readingTime(entry))}
      <header class="page-lead">${byline(entry)}<h1>${esc(entry.title)}</h1><p>${esc(entry.summary)}</p></header>
      <section class="entry-body" aria-label="${esc(entry.title)}">
        ${entry.paragraphs.map(prose).join('\n        ')}
      </section>
      ${others.length ? `<section aria-labelledby="more-title">
        <header class="founder-header"><span class="tag">${esc(resource.label)}</span><h2 id="more-title">Read next.</h2></header>
        <div class="service-cards">${others.map(item => entryCard(resource, item, 3, imageUrl)).join('')}</div>
      </section>` : ''}
    </article>`;
}
