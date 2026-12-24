// Only the bundled editorial copy is interpolated as markup. Visitor and API
// text is assigned to value or textContent.
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const content = JSON.parse($('#studio-data').textContent);
const email = 'anshrudra@crystalsteed.in';
const icon = id => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const chips = items => `<ul class="tags">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const pairs = entries => entries.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
const heading = ([label, title, description]) => `<span class="tag">${label}</span><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}`;
const setPressed = (button, selected) => button.setAttribute('aria-pressed', String(selected));
let track;
let activePage;
let notificationTimer;

function notify(message) {
  clearTimeout(notificationTimer);
  $('#notification').textContent = message;
  notificationTimer = setTimeout(() => { $('#notification').textContent = ''; }, 3200);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    notify('Copied to clipboard.');
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.left = '-100vw';
    const previous = document.activeElement;
    document.body.append(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } finally {
      field.remove();
      previous?.focus({ preventScroll: true });
      notify(copied ? 'Copied to clipboard.' : 'Clipboard unavailable. Select the text to copy manually.');
    }
  }
}

// Service lists, hero shortcuts and orbit logos come from the editable content file.
function serviceGroups(groups) {
  return groups.map(group => `
    ${group.title ? `<h3 class="group-title">${group.title}</h3>` : ''}
    <div class="service-list">${group.items.map((item, i) => `
      <details ${i ? '' : 'open'}>
        <summary><span class="eyebrow">${item.label}</span><span>${item.title}</span></summary>
        <div class="answer">
          <p>${item.description}</p>
          ${chips(item.points)}
        </div>
      </details>`).join('')}
    </div>`).join('');
}

// Mobile browser chrome follows the service, not a saved light/dark theme.
function syncThemeColor() {
  const tone = getComputedStyle(document.documentElement).getPropertyValue('--night').trim();
  if (tone) $('meta[name="theme-color"]').content = tone;
}

function renderTrack(mode) {
  if (!Object.hasOwn(content.tracks, mode) || mode === track) return;
  const data = content.tracks[mode];
  const previous = content.tracks[track];
  track = mode;
  document.documentElement.dataset.track = mode;
  const names = data.orbit.map(key => content.logos[key].name);
  const kind = mode === 'mind' ? 'social channels' : 'automation tools';
  $('.orbit').setAttribute('aria-label', `Examples of ${kind}: ${names.join(', ')}`);
  all('.choose-track button').forEach(button => setPressed(button, button.dataset.mode === mode));
  all('[data-tracks]').forEach(section => {
    section.hidden = !section.dataset.tracks.split(' ').includes(mode);
  });

  all('.marquee-lap').forEach(lap => {
    [...lap.children].forEach((word, i) => { word.textContent = data.marquee[i]; });
  });
  $('#hero-label').textContent = data.label;
  $('#hero-title').innerHTML = `<strong>${data.title[0]}</strong> <span>${data.title[1]}</span>`;
  $('#hero-description').textContent = data.description;
  $('#primary').href = '#' + data.primaryTarget;
  $('#primary').innerHTML = `${data.primary} ${icon('arrow')}`;
  $('#secondary').innerHTML = `${data.secondary} ${icon('diagonal')}`;
  $('#overview').textContent = data.overview;
  $('#core-title').textContent = data.core;
  $('#core-summary').textContent = data.summary;
  all('.ghost-card').forEach((card, index) => { card.dataset.title = data.specs[index][0]; });
  $('#shortcuts').innerHTML = data.shortcuts.map(([label, target]) =>
    `<a href="#${target}">${label} ${icon('diagonal')}</a>`).join('');
  $('#metrics').innerHTML = data.metrics.map((item, i) => `
    <button class="metric" data-metric="${i}" aria-label="${item.value} ${item.label}" aria-haspopup="dialog">
      <strong>${item.value}</strong>${item.label}
    </button>`).join('');
  $('#services .section-heading').innerHTML = heading(data.services.heading);
  $('#service-groups').innerHTML = serviceGroups(data.services.groups);
  $('#approach-label').textContent = data.approach.eyebrow;
  $('#promise-title').textContent = data.approach.title;
  $('#practice-steps').innerHTML = data.approach.steps.map(([title, description], i) => `
    <li><span class="eyebrow">0${i + 1}</span><h3>${title}</h3><p>${description}</p></li>`).join('');
  $('#contact h2').textContent = data.contact[0];
  $('#contact .section-heading p').textContent = data.contact[1];
  const scope = $('#scope');
  const selection = scope.value;
  scope.replaceChildren(...data.scopes.map(item => new Option(item, item)));
  if (data.scopes.includes(selection)) scope.value = selection;
  else scope.selectedIndex = 0;
  if (!previous || $('#brief').value === previous.prompt) $('#brief').value = data.prompt;
  $('#intake-feedback').replaceChildren();
  syncThemeColor();
}

function showDetails(label, title, html) {
  $('#detail-label').textContent = label;
  $('#detail-title').textContent = title;
  $('#description').innerHTML = html;
  $('#detail').showModal();
}

$('#open-core').addEventListener('click', () => {
  const data = content.tracks[track];
  showDetails(data.status, data.core,
    `<p>${data.summary}</p><dl class="measurements">${pairs(data.specs)}</dl>
     <div class="actions">${data.shortcuts.map(([text, target]) =>
       `<a class="text-link" href="#${target}">${text} ↗</a>`).join('')}</div>`);
});
$('#metrics').addEventListener('click', event => {
  const button = event.target.closest('[data-metric]');
  if (!button) return;
  const metric = content.tracks[track].metrics[button.dataset.metric];
  showDetails('At a glance', `${metric.value} ${metric.label}`, `<p>${metric.detail}</p>`);
});

function renderPillar(index) {
  const data = content.strategy[index];
  all('#pillar-options button').forEach((button, i) => setPressed(button, index === i));
  $('#pillar').innerHTML = `
    <span class="eyebrow">${data.label}</span>
    <h3>${data.title}</h3><p>${data.description}</p>
    <div class="thirds">${data.pillars.map((item, i) => `
      <article>
        <span class="number">0${i + 1}</span><h4>${item.title}</h4>
        <p>${item.description}</p><span class="micro">${item.outcome}</span>
      </article>`).join('')}
    </div>`;
}
content.strategy.forEach((item, i) => {
  const button = document.createElement('button');
  button.textContent = item.tab;
  button.addEventListener('click', () => renderPillar(i));
  $('#pillar-options').append(button);
});
renderPillar(0);

// Use native History entries for pages. A local single-file copy uses a query
// parameter, and can still open incoming links such as #services or #about.
const titles = {
  home: document.title,
  about: 'About CrystalSteed | Business Growth Practice Built for Clarity & Endurance',
  terms: 'Terms of Engagement | CrystalSteed',
  ...content.publishedPages
};
const canonicalOrigin = new URL($('link[rel="canonical"]').href).origin;
const homePaths = { machine: '/', mind: '/marketing' };
const entryPath = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '').replace(/\/$/, '');
const cleanRoutes = /^https?:$/.test(location.protocol) && (
  ['', '/marketing', '/about', '/terms'].includes(entryPath) || Object.hasOwn(content.publishedPages, entryPath.slice(1))
);
const header = $('.site-header');
const toggle = $('#menu-toggle');
function menu(open) {
  header.classList.toggle('expanded', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.querySelector('use').setAttribute('href', open ? '#cross' : '#menu');
}
toggle.addEventListener('click', () => menu(!header.classList.contains('expanded')));
const scrollHeader = () => header.classList.toggle('compact', window.scrollY > 30);
window.addEventListener('scroll', scrollHeader, { passive: true });
window.addEventListener('resize', () => menu(false));

function remember(destination, push) {
  const path = activePage === 'home' ? homePaths[track] : '/' + activePage;
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('mode');
  url.searchParams.delete('theme'); // Ignore obsolete appearance links.
  url.searchParams.delete('page');
  if (cleanRoutes) url.pathname = path;
  else {
    if (track === 'mind') url.searchParams.set('mode', 'mind');
    if (activePage !== 'home') url.searchParams.set('page', activePage);
  }
  const method = push && url.href !== location.href ? 'pushState' : 'replaceState';
  history[method]({ destination, track }, '', url);
}

function navigate(destination, mode = track, { restore = false, initial = false } = {}) {
  menu(false);
  document.querySelector('dialog[open]')?.close();
  let target = document.getElementById(destination);
  const clause = target?.matches('#terms .clause');
  const aboutSection = target?.matches('#about > section[id]');
  const page = clause ? 'terms' : aboutSection ? 'about' : Object.hasOwn(titles, destination) ? destination : 'home';
  if (page === 'home' && !target?.matches('#home > section')) target = $('#hero');
  const validTracks = target?.dataset.tracks?.split(' ');
  if (validTracks && !validTracks.includes(mode)) {
    // A stale automation anchor must never expose software work on Marketing.
    target = $('#services');
    destination = 'services';
  }
  const trackChanged = track !== mode;
  renderTrack(mode);
  const changePage = activePage !== page;
  activePage = page;
  for (const container of all('[data-page]')) container.hidden = container.id !== page;
  for (const link of all('#pages a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const meta = content.pageMeta[page === 'home' ? track : page];
  document.title = meta.title;
  $('meta[name="description"]').content = meta.description;
  $('meta[property="og:title"]').content = meta.title;
  $('meta[property="og:description"]').content = meta.description;
  const canonical = new URL(page === 'home' ? homePaths[track] : '/' + page, canonicalOrigin).href;
  $('link[rel="canonical"]').href = canonical;
  $('meta[property="og:url"]').content = canonical;
  if (!restore || location.hash) remember(destination, !restore && !initial && (changePage || trackChanged));
  const top = (!clause && !aboutSection && page !== 'home') || target === $('#hero');
  const behavior = initial || restore || changePage || document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth';
  if (top) window.scrollTo({ top: 0, behavior });
  else target.scrollIntoView({ block: 'start', behavior });
  if (!initial && (changePage || !top)) {
    const focusTarget = top ? $('#main') : target;
    focusTarget.tabIndex = -1;
    focusTarget.focus({ preventScroll: true });
  }
  document.dispatchEvent(new CustomEvent('studio:navigate', { detail: { trackChanged } }));
}

function loadLocation(initial) {
  const params = new URLSearchParams(location.search);
  const segment = cleanRoutes ? location.pathname.split('/').filter(Boolean).pop()?.replace(/\.html$/, '') : '';
  let path = location.hash.slice(1) || params.get('page') || history.state?.destination || segment;
  if (['how-it-works', 'automation-basics', 'approach'].includes(path)) path = 'services';
  if (path === 'roi-arbitrage') path = 'time-estimator';
  const bakedMode = document.documentElement.dataset.track;
  const requested = params.get('mode') || (segment === 'marketing' ? 'mind' : history.state?.track) || (initial ? bakedMode : 'machine');
  const mode = Object.hasOwn(content.tracks, requested) ? requested : 'machine';
  navigate(path || 'hero', mode, { initial, restore: !initial });
}

window.addEventListener('popstate', () => loadLocation(false));
document.addEventListener('click', event => {
  if (!event.target.closest('.bar')) menu(false);
  if (event.target.closest('[data-close]')) event.target.closest('dialog').close();
  const link = event.target.closest('a[href^="#"], .choose-track button');
  if (!link || link.hash === '#main' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const destination = link.hash?.slice(1) || (activePage === 'about' ? 'about' : 'hero');
  navigate(destination, link.dataset.mode || track);
});
all('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});
$('#share-terms').addEventListener('click', async () => {
  const url = cleanRoutes ? location.href : canonicalOrigin + '/terms';
  if (navigator.share) {
    try {
      await navigator.share({ title: document.title, url });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  copy(url);
});

// Value models. Keep full precision until formatting the displayed amounts.
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const count = number => integer.format(number);
const usd = number => money.format(number);
const out = (key, value) => { $(`output[for="${key}"]`).value = value; };
const timeForm = $('#labor');
const authority = $('#authority');

const timeUnits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 5 });
const WORKDAYS_PER_MONTH = 22;
const HOURS_PER_WORKDAY = 8;
function timeModel() {
  const people = timeForm.elements.operators.valueAsNumber;
  const perPerson = timeForm.elements.hours.valueAsNumber;
  const daily = people * perPerson;
  const monthly = daily * WORKDAYS_PER_MONTH;
  const days = monthly / HOURS_PER_WORKDAY;
  const equivalent = daily / HOURS_PER_WORKDAY;
  const fmt = n => timeUnits.format(n);
  const peopleLabel = `${people} ${people === 1 ? 'person' : 'people'}`;
  const hourLabel = `${fmt(perPerson)} ${perPerson === 1 ? 'hour' : 'hours'}`;
  out('operators', peopleLabel);
  out('hours', hourLabel);
  timeForm.elements.operators.setAttribute('aria-valuetext', peopleLabel);
  timeForm.elements.hours.setAttribute('aria-valuetext', hourLabel + ' per person per day');
  $('#monthly-hours').textContent = fmt(monthly);
  $('#daily-hours').textContent = fmt(daily);
  $('#monthly-days').textContent = fmt(days);
  const share = perPerson / HOURS_PER_WORKDAY;
  $('.time-meter i').style.transform = `scaleX(${share})`;
  $('#day-share').textContent = `${fmt(share * 100)}%`;
  const units = Number(equivalent.toFixed(2));
  const capacity = `${units !== equivalent ? 'approximately ' : ''}${fmt(units)}`;
  $('#capacity-story').textContent = daily === 0 ? 'No time is allocated to this task.'
    : `That’s ${capacity} “ghost ${units === 1 ? 'employee' : 'employees'}”: the full-time capacity this task uses, not a headcount reduction.`;
  return `Time estimate: ${peopleLabel}, ${hourLabel} per person per day.
• Team time on this task: ${fmt(daily)} hours/day and ${fmt(monthly)} hours/month.
• Equivalent to ${fmt(days)} eight-hour workdays per month, or ${capacity} full-time people.
• Based on ${WORKDAYS_PER_MONTH} working days/month. This estimates time consumed, not guaranteed savings.`;
}

const cadence = {
  '2x/week': { posts: 8, factor: .28, intent: .0014 },
  '4x/week': { posts: 17, factor: .36, intent: .0018 },
  Daily: { posts: 26, factor: .44, intent: .0022 }
};
function authorityModel() {
  const { reach, pace, deal } = Object.fromEntries(new FormData(authority));
  const { posts, factor, intent } = cadence[pace];
  const impressions = Math.round(reach * factor * posts);
  const visits = Math.round(impressions * .018);
  const conversations = Math.max(2, Math.round(visits * 3 * (intent * 10)));
  const opportunities = Math.max(1, Math.round(conversations * .42));
  const pipeline = opportunities * deal;
  out('reach', `${count(reach)} connections`);
  out('deal', usd(deal));
  $('#yield').innerHTML = pairs([
    ['Monthly views from the right people', `${count(impressions)}<small>Across ${posts} posts a month</small>`],
    ['Qualified conversations per quarter', `${count(conversations)}<small>~${count(opportunities)} sales opportunities</small>`],
    ['Pipeline value per quarter', `${usd(pipeline)}<small>Based on ${count(opportunities)} opportunities at a ${usd(deal)} average deal.</small>`]
  ]);
  return `Marketing reach estimate:
• Relevant network: ${count(reach)} connections
• Posting: ${pace}
• Average deal value: ${usd(deal)}
• Monthly views from the right people: ${count(impressions)}
• Qualified conversations per quarter: ${count(conversations)}
• Pipeline value per quarter: ${usd(pipeline)}`;
}

const brief = $('#brief');
let attached = '';
function attachBrief(summary, scope) {
  let note = brief.value.trim();
  if (note === content.tracks[track].prompt) note = '';
  if (attached && note.endsWith(attached)) note = note.slice(0, -attached.length).trim();
  const result = [note, summary].filter(Boolean).join('\n\n');
  if (result.length > brief.maxLength) {
    notify('Please shorten your note before adding this estimate.');
    return;
  }
  brief.value = result;
  attached = summary;
  $('#attached').hidden = false;
  $('#intake-feedback').replaceChildren();
  $('#scope').value = scope;
  navigate('contact');
}
brief.addEventListener('input', () => { $('#attached').hidden = !attached || !brief.value.includes(attached); });
for (const [form, update, scope] of [[timeForm, timeModel, 'Automation Services'], [authority, authorityModel, 'Marketing Services']]) {
  form.addEventListener('input', update);
  form.addEventListener('submit', event => {
    event.preventDefault();
    attachBrief(update(), scope);
  });
  update();
}

// No submission is reported as delivered without a positive server acknowledgment.
const intake = $('#intake');
const feedback = $('#intake-feedback');
function offerDraft(data) {
  const subject = `${data.serviceScope} — ${data.name}`;
  const text = `${data.name}\n${data.contact}\n\n${data.projectBrief}`;
  const link = document.createElement('a');
  link.textContent = 'Open email draft ↗';
  link.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  feedback.replaceChildren('Not sent. You can email your enquiry instead: ', link);
}
intake.addEventListener('input', event => {
  event.target.setCustomValidity('');
  feedback.replaceChildren();
});
intake.addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries([...new FormData(intake)].map(([key, value]) => [key, value.trim()]));
  if (data.trapField) return;
  const invalid = (key, message) => {
    intake.elements[key].setCustomValidity(message);
    intake.elements[key].reportValidity();
  };
  if (data.name.length < 2) return invalid('name', 'Please provide a valid name or organization.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact) && !/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\/(in|company)\/\S+$/i.test(data.contact)) {
    return invalid('contact', 'Please provide a valid email or LinkedIn profile URL.');
  }
  if (data.projectBrief.length < 10) return invalid('projectBrief', 'Please describe what you would like to improve in at least 10 characters.');
  if (location.protocol === 'file:') return offerDraft(data);
  const send = intake.querySelector('[type="submit"]');
  send.disabled = true;
  feedback.textContent = 'Sending enquiry…';
  try {
    const response = await fetch('/api/advisory', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, activeMode: track }), signal: AbortSignal.timeout(12000)
    });
    if (!response.ok || !(await response.json()).success) return offerDraft(data);
    feedback.textContent = 'Enquiry received. Thank you for contacting CrystalSteed.';
  } catch {
    offerDraft(data);
  } finally {
    send.disabled = false;
  }
});

// Concierge and command search share the same destinations as the masthead.
const aira = $('#aira');
const conversation = $('#conversation');
function greet() {
  conversation.innerHTML = `
    <p>Welcome to CrystalSteed. Choose a service to see how we can help.</p>
    <button data-guide="machine">Automation Services →</button>
    <button data-guide="mind">Marketing Services →</button>`;
}
conversation.addEventListener('click', event => {
  const mode = event.target.closest('button')?.dataset.guide;
  if (!mode) return;
  if (mode === 'back') greet();
  else {
    const data = content.tracks[mode];
    conversation.innerHTML = `<p>${data.summary}</p>
      <a href="#${data.primaryTarget}" data-mode="${mode}">${data.primary} →</a>
      ${data.shortcuts.map(([label, target]) => `<a href="#${target}" data-mode="${mode}">${label} ↗</a>`).join('')}
      <a href="#contact" data-mode="${mode}">Talk to us →</a>
      <button data-guide="back">← All services</button>`;
  }
  conversation.querySelector('button, a').focus();
});
$('#mobile-aira').addEventListener('click', () => $('#concierge').click());
$('#concierge').addEventListener('click', () => {
  menu(false);
  greet();
  aira.showModal();
});

const palette = $('#palette');
const command = $('#command');
const suggestions = $('#suggestions');
let matches = [];
let current = 0;
function selectCommand(index) {
  if (!matches.length) return;
  current = (index + matches.length) % matches.length;
  const options = all('#suggestions [role="option"]');
  options.forEach((item, i) => item.setAttribute('aria-selected', String(current === i)));
  command.setAttribute('aria-activedescendant', options[current].id);
  options[current].scrollIntoView({ block: 'nearest' });
}
function searchCommands() {
  const needle = command.value.toLowerCase().trim();
  matches = content.commands.filter(item => (!item.track || item.track === track) &&
    [item.title, item.description, item.keyword, item.action].join(' ').toLowerCase().includes(needle));
  command.removeAttribute('aria-activedescendant');
  suggestions.innerHTML = matches.map((item, i) => `
    <div role="option" data-index="${i}" id="option-${i}">${item.title}<small>${item.description}</small></div>`
  ).join('') || '<p>No matching commands.</p>';
  selectCommand(0);
}
function runCommand(index) {
  if (!matches[index]) return;
  const { action } = matches[index];
  palette.close();
  if (Object.hasOwn(content.tracks, action)) navigate('hero', action);
  else if (action === 'concierge') $('#concierge').click();
  else navigate(action);
}
function openCommands() {
  document.querySelector('dialog[open]')?.close();
  menu(false);
  command.value = '';
  palette.showModal();
  searchCommands();
  command.focus();
}
$('#find').addEventListener('click', openCommands);
command.addEventListener('input', searchCommands);
command.addEventListener('keydown', event => {
  if (event.key === 'Enter') runCommand(current);
  else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    selectCommand(current + (event.key === 'ArrowUp' ? -1 : 1));
  }
});
suggestions.addEventListener('click', event => {
  const target = event.target.closest('[data-index]');
  if (target) runCommand(Number(target.dataset.index));
});
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (palette.open) palette.close();
    else openCommands();
    return;
  }
  if (event.key === 'Escape' && header.classList.contains('expanded')) {
    menu(false);
    toggle.focus();
  }
  const group = event.target.closest('[role="group"]');
  if (!group || !event.target.matches('button')) return;
  const buttons = [...group.querySelectorAll('button')];
  const i = buttons.indexOf(event.target);
  const keys = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: buttons.length - 1 };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  const next = buttons[(keys[event.key] + buttons.length) % buttons.length];
  next.click();
  next.focus({ preventScroll: true });
});

// Each project or client story has one active panel. Navigation is manual:
// readers can take their time, use the arrow keys, or open the native disclosures.
function setupShowcases() {
  document.querySelectorAll('[data-switcher]').forEach(widget => {
    const tablist = widget.querySelector('[role="tablist"]');
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    let selected = 0;
    function select(index, focus = false) {
      selected = (index + tabs.length) % tabs.length;
      tabs.forEach((tab, i) => {
        const active = selected === i;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[i].hidden = !active;
      });
      if (focus) tabs[selected].focus({ preventScroll: true });
      const announcement = widget.querySelector('[data-switch-status]');
      if (announcement) announcement.textContent = `${selected + 1} of ${tabs.length}: ${tabs[selected].textContent.trim()}`;
    }
    tabs.forEach((tab, index) => tab.addEventListener('click', () => select(index)));
    tablist.addEventListener('keydown', event => {
      if (!tabs.includes(event.target)) return;
      const moves = { ArrowLeft: selected - 1, ArrowUp: selected - 1, ArrowRight: selected + 1, ArrowDown: selected + 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      select(moves[event.key], true);
    });
    widget.querySelectorAll('[data-step]').forEach(button => {
      button.addEventListener('click', () => select(selected + Number(button.dataset.step)));
    });
  });

  const viewer = $('#project-viewer');
  const canvas = $('#viewer-canvas');
  const image = $('#viewer-image');
  const zoom = $('#viewer-zoom');
  function setZoom(actualSize) {
    viewer.classList.toggle('actual-size', actualSize);
    setPressed(zoom, actualSize);
    zoom.textContent = actualSize ? 'Fit to screen' : 'Actual size';
    canvas.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  $('#work').addEventListener('click', event => {
    const button = event.target.closest('.screen-open, .open-preview');
    if (!button) return;
    const panel = button.closest('.case-panel');
    const preview = panel.querySelector('img');
    $('#viewer-title').textContent = panel.querySelector('h3').textContent;
    image.alt = preview.alt;
    image.width = Number(preview.getAttribute('width'));
    image.height = Number(preview.getAttribute('height'));
    image.src = preview.currentSrc || preview.src;
    setZoom(false);
    viewer.showModal();
  });
  zoom.addEventListener('click', () => setZoom(!viewer.classList.contains('actual-size')));
  viewer.addEventListener('close', () => { image.removeAttribute('src'); });

  $('#who-we-help').addEventListener('click', event => {
    const button = event.target.closest('[data-need-scope]');
    if (!button) return;
    const question = button.closest('details').querySelector('summary span').textContent;
    const field = $('#brief');
    const note = field.value.trim() === content.tracks[track].prompt ? '' : field.value.trim();
    const topic = `I’d like to discuss: ${question}`;
    const combined = [note, topic].filter(Boolean).join('\n\n');
    if (!note.includes(topic) && combined.length <= field.maxLength) field.value = combined;
    const scope = $('#scope');
    if ([...scope.options].some(option => option.value === button.dataset.needScope)) scope.value = button.dataset.needScope;
    navigate('contact');
  });
}

setupShowcases();
loadLocation(true);
scrollHeader();
setupStudioMotion();
