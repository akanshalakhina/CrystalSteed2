// Only the bundled editorial copy is interpolated as markup. Visitor and API
// text is assigned to value or textContent.
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const content = JSON.parse($('#studio-data').textContent);
const email = 'anshrudra@crystalsteed.in';
const icon = id => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const chips = items => `<ul class="tags">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const pairs = entries => entries.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
const heading = ([label, title, description]) => `<span class="tag">${label}</span><h2>${title}</h2><p>${description}</p>`;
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

function syncThemeColor() {
  const warm = document.documentElement.dataset.track === 'mind';
  $('#themes [data-palette="current"]').textContent = warm ? 'Plum & Coral' : 'Blue Current';
  $('#themes [data-palette="pearl"]').textContent = warm ? 'Rose Pearl' : 'Pearl Light';
  const tone = getComputedStyle(document.documentElement).getPropertyValue(
    document.documentElement.dataset.theme === 'pearl' ? '--paper' : '--night'
  ).trim();
  if (tone) $('meta[name="theme-color"]').content = tone;
}

function renderTrack(mode) {
  if (!Object.hasOwn(content.tracks, mode) || mode === track) return;
  const data = content.tracks[mode];
  const previous = content.tracks[track];
  track = mode;
  document.documentElement.dataset.track = mode;
  const names = data.orbit.map(key => content.logos[key].name);
  const kind = mode === 'mind' ? 'social channels' : mode === 'hybrid' ? 'tools and channels' : 'automation tools';
  $('.orbit').setAttribute('aria-label', `Examples of ${kind}: ${names.join(', ')}`);
  all('.choose-track button').forEach(button => setPressed(button, button.dataset.mode === mode));
  all('[data-tracks]').forEach(section => {
    section.hidden = !section.dataset.tracks.split(' ').includes(mode);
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
// parameter, and can still open incoming links such as #how-it-works or #about.
const titles = {
  home: document.title,
  about: 'About CrystalSteed | Business Growth Practice Built for Clarity & Endurance',
  terms: 'Terms of Engagement | CrystalSteed'
};
const cleanRoutes = location.protocol !== 'file:' && /^\/(?:index\.html|about|terms)?\/?$/.test(location.pathname);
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
  const path = activePage === 'home' ? '' : activePage;
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('mode');
  url.searchParams.delete('page');
  if (cleanRoutes) url.pathname = '/' + path;
  else if (path) url.searchParams.set('page', activePage);
  const method = push && url.href !== location.href ? 'pushState' : 'replaceState';
  history[method]({ destination, track }, '', url);
}

function navigate(destination, mode = track, { restore = false, initial = false } = {}) {
  menu(false);
  document.querySelector('dialog[open]')?.close();
  const page = Object.hasOwn(titles, destination) ? destination : 'home';
  let target = document.getElementById(destination);
  if (page === 'home' && !target?.matches('#home > section')) target = $('#hero');
  if (destination === 'roi-arbitrage' && mode === 'mind') target = $('#authority-model');
  const validTracks = target?.dataset.tracks?.split(' ');
  if (validTracks && !validTracks.includes(mode)) mode = validTracks[0];
  const trackChanged = track !== mode;
  renderTrack(mode);
  const changePage = activePage !== page;
  activePage = page;
  for (const container of all('[data-page]')) container.hidden = container.id !== page;
  for (const link of all('#pages a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = titles[page];
  if (!restore || location.hash) remember(destination, !restore && !initial && changePage);
  const top = page !== 'home' || target === $('#hero');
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
  const segment = cleanRoutes ? location.pathname.split('/').filter(Boolean).pop() : '';
  const path = location.hash.slice(1) || params.get('page') || history.state?.destination || segment;
  const requested = params.get('mode') || history.state?.track;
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
  navigate(link.hash?.slice(1) || 'hero', link.dataset.mode || track);
});
all('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});
$('#share-terms').addEventListener('click', async () => {
  const url = cleanRoutes ? location.href : 'https://crystalsteed.in/terms';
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
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const count = number => integer.format(number);
const usd = number => money.format(number);
const fixed = number => cents.format(number);
const out = (key, value) => { $(`output[for="${key}"]`).value = value; };
const labor = $('#labor');
const authority = $('#authority');

function laborModel() {
  const values = Object.fromEntries(new FormData(labor));
  const { operators, hours, rate, share, build, support } = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, Math.max(0, Number(value))])
  );
  const weekly = operators * hours * rate;
  const saved = weekly * (share / 100);
  const cost = build + support * 12;
  const gross = saved * 52;
  const net = gross - cost;
  const roi = cost ? `${count(net / cost * 100)}%` : 'N/A';
  const weeklyNet = saved - support * 12 / 52;
  let payback = 'Immediate';
  if (weeklyNet <= 0) payback = 'Costs exceed savings';
  else if (build > 0) {
    const weeks = build / weeklyNet;
    if (weeks <= 1) payback = '1 week';
    else if (weeks < 8) payback = `${weeks.toFixed(1)} weeks`;
    else payback = `${(weeks / 4.33).toFixed(1)} months`;
  }
  out('operators', `${operators} ${operators === 1 ? 'person' : 'people'}`);
  out('hours', `${hours} hour${hours === 1 ? '' : 's'} / week`);
  out('rate', `${usd(rate)} / hr`);
  out('share', `${share}%`);
  $('#portions').textContent = share === 100 ? 'Fully automated: the whole task is handled for you.'
    : `Partly automated: saves ${share}% of the time; ${100 - share}% still needs a person.`;
  $('#costs').innerHTML = pairs([
    ['Cost of this task each week', usd(weekly)],
    ['Each month', `~${fixed(weekly * 52 / 12)}`],
    ['Each year', `${usd(weekly * 52)} / yr`]
  ]);
  $('#savings').innerHTML = pairs([
    ['Saved each week', fixed(saved)],
    ['Saved each month', `~${fixed(gross / 12)}`],
    ['Saved each year', usd(gross)],
    ['First-year cost of automation', usd(cost)],
    ['First-year net savings', `${net > 0 ? '+' : ''}${usd(net)}`]
  ]);
  $('#payback').innerHTML = pairs([['First-year return', roi], ['Pays for itself in', payback]]);
  return `Savings estimate:
• ${operators} ${operators === 1 ? 'person spends' : 'people spend'} ${hours} hrs/week each at ${usd(rate)}/hr (${usd(weekly * 52)} a year)
• Automating ${share}% could save ${usd(gross)} a year
• Setup: ${fixed(build)}; support: ${fixed(support)} / month
• First-year net savings: ${usd(net)}; pays for itself in: ${payback}`;
}
function applyBenchmark(values) {
  for (const [key, value] of Object.entries(values)) labor.elements[key].value = value;
  laborModel();
}
$('#low').addEventListener('click', () => labor.reset());
labor.addEventListener('reset', () => queueMicrotask(laborModel));
$('#enterprise').addEventListener('click', () => {
  applyBenchmark({ operators: 3, hours: 10, rate: 45, share: 90, build: 500, support: 400 });
});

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
for (const [form, update, scope] of [[labor, laborModel, 'Automation Services'], [authority, authorityModel, 'Marketing Services']]) {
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

// The GitHub site's appearance setting is independent from the active service.
const appearance = $('#appearance');
const themes = $('#themes');
function setAppearance(theme, persist = false) {
  const palette = theme === 'pearl' ? 'pearl' : 'current';
  document.documentElement.dataset.theme = palette;
  all('[data-palette]').forEach(button => setPressed(button, button.dataset.palette === palette));
  syncThemeColor();
  if (!persist) return;
  try { localStorage.setItem('cs.theme', palette); } catch { /* Local preview with blocked storage. */ }
  const url = new URL(location.href);
  if (url.searchParams.has('theme')) {
    url.searchParams.delete('theme');
    history.replaceState(history.state, '', url);
  }
}
function toggleThemes(open) {
  themes.hidden = !open;
  appearance.setAttribute('aria-expanded', String(open));
}
appearance.addEventListener('click', () => {
  menu(false);
  toggleThemes(themes.hidden);
});
themes.addEventListener('click', event => {
  const option = event.target.closest('[data-palette]');
  if (!option) return;
  setAppearance(option.dataset.palette, true);
  toggleThemes(false);
  appearance.focus({ preventScroll: true });
});
for (const name of ['click', 'focusin']) {
  document.addEventListener(name, event => {
    if (!themes.hidden && !event.target.closest('.appearance')) toggleThemes(false);
  });
}
setAppearance(document.documentElement.dataset.theme);

// Optional tactile sound, enabled only after an explicit preference.
let sounds = false;
let audio;
function setSounds(enabled) {
  sounds = enabled;
  const button = $('#sound');
  setPressed(button, sounds);
  button.setAttribute('aria-label', `${sounds ? 'Mute' : 'Enable'} tactile UI sounds`);
  button.querySelector('use').setAttribute('href', sounds ? '#volume' : '#muted');
  try { localStorage.setItem('cs.sounds', String(sounds)); } catch { /* Optional local preference. */ }
}
try { setSounds(localStorage.getItem('cs.sounds') === 'true'); } catch { /* Storage disabled. */ }
$('#sound').addEventListener('click', () => setSounds(!sounds));
document.addEventListener('click', event => {
  if (!sounds || !window.AudioContext || !event.target.closest('a,button,summary')) return;
  audio ||= new AudioContext();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  gain.gain.setValueAtTime(.025, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .055);
  oscillator.frequency.value = 680;
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + .06);
});

// Concierge and command search share the same destinations as the masthead.
const aira = $('#aira');
const conversation = $('#conversation');
function greet() {
  conversation.innerHTML = `
    <p>Welcome to CrystalSteed. Choose a service to see how we can help.</p>
    <button data-guide="machine">Automation Services →</button>
    <button data-guide="mind">Marketing Services →</button>
    <button data-guide="hybrid">Hybrid →</button>`;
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
  matches = content.commands.filter(item => Object.values(item).join(' ').toLowerCase().includes(needle));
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
  else if (action === 'sound' || action === 'concierge') $(`#${action}`).click();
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
  if (event.key === 'Escape' && !themes.hidden) {
    toggleThemes(false);
    appearance.focus({ preventScroll: true });
    return;
  }
  if (event.key === 'Escape' && header.classList.contains('expanded')) {
    menu(false);
    toggle.focus();
  }
  const group = event.target.closest('[role="group"]');
  if (!group || !event.target.matches('button')) return;
  // In the appearance menu, arrows move focus; only Enter/Space apply a setting.
  if (group === themes) {
    const items = [...themes.querySelectorAll('button')];
    const position = items.indexOf(event.target);
    const moves = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    let next;
    if (Object.hasOwn(moves, event.key)) next = (position + moves[event.key] + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;
    event.preventDefault();
    items[next].focus();
    return;
  }
  const buttons = [...group.querySelectorAll('button')];
  const i = buttons.indexOf(event.target);
  const keys = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: buttons.length - 1 };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  const next = buttons[(keys[event.key] + buttons.length) % buttons.length];
  next.click();
  next.focus({ preventScroll: true });
});

loadLocation(true);
scrollHeader();
setupStudioMotion();
