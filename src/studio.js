// Shared by every page. Only the bundled editorial copy is interpolated as
// markup; visitor and API text is assigned to value or textContent.
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const email = 'contact@crystalsteed.in';
const pairs = entries => entries.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
const setPressed = (button, selected) => button.setAttribute('aria-pressed', String(selected));
const pageData = () => JSON.parse($('#page-data').textContent);
let content = pageData();
let track = document.documentElement.dataset.track;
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

// Every page is a document of its own with its own address. A copy opened from
// disk has no other pages beside it, so its links lead to the live site.
const siteOrigin = new URL($('link[rel="canonical"]').href).origin;
const hosted = /^https?:$/.test(location.protocol);
const siteHref = path => (hosted ? '' : siteOrigin) + path;
const homePaths = { machine: '/', mind: '/marketing' };

// Shared pages follow the practice the visitor was reading. The colours and the
// practice's own parts are right from the first paint; this updates the links.
function showPractice(mode) {
  track = mode;
  document.documentElement.dataset.track = mode;
  try { sessionStorage.setItem('cs.track', mode); } catch { /* Storage is optional. */ }
  all('.choose-track a').forEach(link => {
    if (link.dataset.mode === mode) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  all('[data-practice]').forEach(button => setPressed(button, button.dataset.practice === mode));
  all('[data-home]').forEach(link => { link.href = siteHref(homePaths[mode]); });
  // Mobile browser chrome follows the service, not a saved light/dark theme.
  const tone = getComputedStyle(document.documentElement).getPropertyValue('--night').trim();
  if (tone) $('meta[name="theme-color"]').content = tone;
}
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

// Scroll to a section of this page, keeping its address clean.
function goTo(section, instant = false) {
  const target = document.getElementById(section);
  if (!target) return false;
  menu(false);
  document.querySelector('dialog[open]')?.close();
  const behavior = instant || document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth';
  target.scrollIntoView({ block: 'start', behavior });
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  return true;
}
const samePage = url => url.pathname === location.pathname && url.search === location.search;
function visit(path) {
  const url = new URL(siteHref(path), location.href);
  if (url.hash && url.pathname === location.pathname && goTo(url.hash.slice(1))) return;
  if (hosted) travel(url);
  else location.assign(url);
}

// The line under the current item glides from one menu item to the next.
const tabLine = $('.tab-line');
function currentTab(path) {
  const mode = Object.keys(homePaths).find(key => homePaths[key] === path);
  if (mode) return $(`.choose-track [data-mode="${mode}"]`);
  return all('#pages a').find(link => {
    const { pathname } = new URL(link.href);
    return path === pathname || path.startsWith(`${pathname}/`);
  });
}
function moveTabLine(path = location.pathname, instant = false) {
  if (!hosted) return;
  const tab = currentTab(path);
  all('#pages a').forEach(link => {
    if (link !== tab) link.removeAttribute('aria-current');
    else link.setAttribute('aria-current', new URL(link.href).pathname === path ? 'page' : 'true');
  });
  const box = tab?.getBoundingClientRect();
  const shown = Boolean(box?.width);
  const jump = instant || !tabLine.classList.contains('is-shown');
  if (shown) {
    const left = box.left - tabLine.parentElement.getBoundingClientRect().left;
    tabLine.classList.toggle('no-glide', jump);
    tabLine.style.transform = `translateX(${left.toFixed(2)}px) scaleX(${(box.width / 100).toFixed(4)})`;
    if (jump) tabLine.getBoundingClientRect(); // Apply the jump before gliding is allowed again.
    tabLine.classList.remove('no-glide');
  }
  tabLine.classList.toggle('is-shown', shown);
}
window.addEventListener('resize', () => moveTabLine(location.pathname, true));
document.fonts?.ready.then(() => moveTabLine(location.pathname, true));

// Page changes follow the DigiSalts site: the page fades out while it rises 8px,
// then the next one fades in from 12px below, each over 360ms on the same curve.
const pageMotion = { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' };
// The site's own style and script files, named after their contents.
const filesOf = page => [...page.querySelectorAll('link[href^="/assets/studio"], script[src^="/assets/studio"]')]
  .map(file => file.getAttribute('href') ?? file.getAttribute('src')).join();
const loadedFiles = filesOf(document);
const requests = new Map();
function requestPage(path) {
  if (!requests.has(path)) {
    // Built from our own origin, because a path such as //example.com names another site.
    const request = fetch(location.origin + path).then(response => {
      if (!response.ok) throw new Error(`${path} answered ${response.status}.`);
      return response.text();
    }).then(source => {
      // Have the photographs at the top of that page ready before it fades in.
      for (const [tag] of source.matchAll(/<img [^>]*fetchpriority="high"[^>]*>/g)) new Image().src = tag.match(/src="([^"]+)"/)[1];
      return source;
    });
    request.catch(() => requests.delete(path));
    requests.set(path, request);
  }
  return requests.get(path);
}

let trip = 0;
let leaving = null;
const rememberScroll = () => history.replaceState({ ...history.state, y: Math.round(window.scrollY) }, '');
async function travel(address, { push = true, y = 0 } = {}) {
  const url = new URL(address, location.href);
  const turn = ++trip;
  const main = $('#main');
  menu(false);
  all('dialog[open]').forEach(dialog => dialog.close());
  if (push) rememberScroll();
  const request = requestPage(url.pathname);
  moveTabLine(url.pathname);
  if (document.documentElement.dataset.motion === 'on') {
    window.scrollTo({ top: 0, behavior: 'instant' });
    leaving ??= main.animate([
      { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }
    ], pageMotion);
  }
  // On a slow connection the line at the top shows that the page is on its way.
  const waiting = setTimeout(() => document.documentElement.toggleAttribute('data-loading', true), 500);
  let next;
  try {
    const faded = leaving && Promise.race([leaving.finished, new Promise(resolve => setTimeout(resolve, 800))]);
    const [source] = await Promise.all([request, faded]);
    next = new DOMParser().parseFromString(source, 'text/html');
    // After a new release the files differ: open the page afresh.
    if (filesOf(next) !== loadedFiles) throw new Error('The website has been updated.');
  } catch {
    if (turn === trip) location.assign(url);
    return;
  } finally {
    clearTimeout(waiting);
  }
  if (turn !== trip) return; // The visitor has already chosen another page.
  document.documentElement.removeAttribute('data-loading');
  if (push) history.pushState(null, '', url);
  showPage(next);
  openPage({ y });
  const left = leaving;
  leaving = null;
  if (document.documentElement.dataset.motion !== 'on') return left?.cancel();
  const entering = main.animate([
    { opacity: .001, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }
  ], pageMotion);
  left?.cancel();
  entering.finished.then(() => entering.cancel(), () => { /* Another page took over. */ });
}

// Put the next document's page between the header and footer that stay.
function showPage(next) {
  const root = document.documentElement;
  document.title = next.title;
  for (const selector of ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]']) {
    $(selector).content = next.querySelector(selector).content;
  }
  $('link[rel="canonical"]').setAttribute('href', next.querySelector('link[rel="canonical"]').getAttribute('href'));
  $('meta[name="robots"]')?.remove();
  const robots = next.querySelector('meta[name="robots"]');
  if (robots) document.head.append(robots);
  const shared = next.documentElement.hasAttribute('data-shared');
  root.toggleAttribute('data-shared', shared);
  if (!shared) track = next.documentElement.dataset.track;
  root.dataset.track = track;
  $('#page-data').textContent = next.getElementById('page-data').textContent;
  content = pageData();
  $('#page-dialogs').replaceChildren(...next.getElementById('page-dialogs').childNodes);
  $('#main').replaceChildren(...next.getElementById('main').childNodes);
  $('#main').focus({ preventScroll: true });
  $('#route-status').textContent = document.title;
}

document.addEventListener('click', event => {
  const { target } = event;
  if (!target.closest('.bar')) menu(false);
  if (target.closest('[data-close]')) target.closest('dialog').close();
  if (target.matches('dialog')) {
    const rect = target.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) target.close();
  }
  const practice = target.closest('[data-practice]');
  if (practice) showPractice(practice.dataset.practice);
  const link = target.closest('a[href]');
  if (!link || event.defaultPrevented || link.target || link.hash === '#main') return;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href);
  if (samePage(url) && url.hash) {
    if (goTo(url.hash.slice(1))) event.preventDefault();
  } else if (hosted && url.origin === location.origin) {
    event.preventDefault();
    if (samePage(url)) window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'on' ? 'smooth' : 'instant' });
    else travel(url);
  }
});
if (hosted) {
  // Fetch a page while the visitor points at its link, so it is ready on the click.
  const prepare = event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.target || navigator.connection?.saveData) return;
    const url = new URL(link.href);
    if (url.origin === location.origin && url.pathname !== location.pathname) requestPage(url.pathname).catch(() => {});
  };
  for (const type of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(type, prepare, { passive: true });

  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', event => {
    if (location.hash) return; // Someone edited the address; see hashchange below.
    travel(location.href, { push: false, y: event.state?.y ?? 0 });
  });
  let settled;
  window.addEventListener('scroll', () => {
    clearTimeout(settled);
    settled = setTimeout(() => { if (!leaving) rememberScroll(); }, 160);
  }, { passive: true });
}

// Dropdowns move like the pages: the answer slides out from under its question
// while the list makes room, and folds away the same way. Without this script,
// or when the visitor prefers less motion, they simply open and close.
const foldMotion = { ...pageMotion, duration: 500 };
const folded = { opacity: 0, transform: 'translateY(-8px)' };
const unfolded = { opacity: 1, transform: 'none' };
const folding = new WeakMap();
function fold(item, open) {
  if (document.documentElement.dataset.motion !== 'on') {
    item.open = open;
    return;
  }
  const answer = item.lastElementChild;
  const size = getComputedStyle(item);
  const { opacity, transform } = getComputedStyle(answer);
  // A second click turns round from wherever the first one has got to.
  const from = folding.has(item) ? { opacity, transform } : open ? folded : unfolded;
  const start = size.height;
  folding.get(item)?.forEach(part => part.cancel());
  item.dataset.folding = open ? 'open' : 'shut';
  item.open = open;
  const end = size.height;
  item.open = true; // The answer stays in sight until it has folded away.
  const parts = [
    item.animate({ height: [start, end] }, foldMotion),
    answer.animate([from, open ? unfolded : folded], foldMotion)
  ];
  folding.set(item, parts);
  parts[0].finished.then(() => {
    folding.delete(item);
    item.open = open;
    delete item.dataset.folding;
    parts.forEach(part => part.cancel());
  }, () => { /* Another click took over. */ });
}
document.addEventListener('click', event => {
  const item = event.target.closest('summary')?.parentElement;
  if (!item) return;
  event.preventDefault();
  const open = !item.open || item.dataset.folding === 'shut';
  const { list } = item.dataset;
  if (open && list) all(`[data-list="${list}"][open]:not([data-folding="shut"])`).forEach(other => fold(other, false));
  fold(item, open);
});

function setupShare() {
  $('#share-terms').addEventListener('click', async () => {
    const url = siteOrigin + '/terms';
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
}

// An enquiry can start on one page and finish on Contact. The draft stays in
// this browser tab until the enquiry is received or the tab is closed.
const draftKey = 'cs.enquiry';
const briefLimit = 2000;
function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(draftKey)) ?? {}; } catch { return {}; }
}
function saveDraft(draft) {
  try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* Storage is optional. */ }
}
function startEnquiry(text, serviceScope, isEstimate) {
  const draft = readDraft();
  let note = (draft.projectBrief ?? '').trim();
  // A new estimate replaces the last one and leaves the visitor's own words alone.
  if (isEstimate && draft.estimate) note = note.replace(draft.estimate, '').replace(/\n{3,}/g, '\n\n').trim();
  const projectBrief = note.includes(text) ? note : [note, text].filter(Boolean).join('\n\n');
  if (projectBrief.length > briefLimit) {
    notify('Your enquiry is full. Please shorten it on the Contact page first.');
    return;
  }
  saveDraft({ ...draft, projectBrief, serviceScope, estimate: isEstimate ? text : draft.estimate });
  visit('/contact');
}

// Nothing is reported as delivered without a positive server acknowledgement.
function offerDraft(data, feedback) {
  const subject = `${data.serviceScope} — ${data.name}`;
  const text = `${data.name}\n${data.contact}\n\n${data.projectBrief}`;
  const link = document.createElement('a');
  link.textContent = 'Open email draft ↗';
  link.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  feedback.replaceChildren('Not sent. You can email us instead: ', link);
}
// One key for each enquiry, kept until its contents change: sending it again
// after a slow or lost answer does not deliver it twice.
let lastSent = {};
function enquiryKey(body) {
  if (lastSent.body !== body) lastSent = { body, key: crypto.randomUUID?.() };
  return lastSent.key ? { 'Idempotency-Key': lastSent.key } : {};
}
async function deliver(form, feedback, data, thanks) {
  if (!hosted) return offerDraft(data, feedback);
  let received = false;
  const send = form.querySelector('[type="submit"]');
  send.disabled = true;
  feedback.textContent = 'Sending…';
  const body = JSON.stringify(data);
  try {
    const response = await fetch('/api/advisory', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...enquiryKey(body) },
      body, signal: AbortSignal.timeout(12000)
    });
    received = response.ok && (await response.json()).success === true;
  } catch { /* An email draft is offered instead. */ }
  send.disabled = false;
  if (received) feedback.textContent = thanks;
  else offerDraft(data, feedback);
  return received;
}

function setupEnquiry(service) {
  const form = $('#intake');
  const feedback = $('#intake-feedback');
  const names = ['name', 'contact', 'serviceScope', 'projectBrief'];
  const scope = form.elements.serviceScope;
  const brief = form.elements.projectBrief;
  const draft = readDraft();
  const offered = title => [...scope.options].some(option => option.value === title);
  for (const name of names) {
    if (draft[name] && (name !== 'serviceScope' || offered(draft[name]))) form.elements[name].value = draft[name];
  }
  if (service) scope.value = service.title;
  else if (!draft.serviceScope) scope.value = scope.querySelector(`optgroup[data-mode="${track}"] option`).value;
  const showEstimate = () => { $('#attached').hidden = !draft.estimate || !brief.value.includes(draft.estimate); };
  showEstimate();
  form.addEventListener('input', event => {
    event.target.setCustomValidity('');
    feedback.replaceChildren();
    showEstimate();
    saveDraft({ ...Object.fromEntries(names.map(name => [name, form.elements[name].value])), estimate: draft.estimate });
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    if (data.trapField) return;
    const invalid = (key, message) => {
      form.elements[key].setCustomValidity(message);
      form.elements[key].reportValidity();
    };
    if (data.name.length < 2) return invalid('name', 'Please provide a valid name or organization.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact) && !/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\/(in|company)\/\S+$/i.test(data.contact)) {
      return invalid('contact', 'Please provide a valid email or LinkedIn profile URL.');
    }
    if (data.projectBrief.length < 10) return invalid('projectBrief', 'Please describe what you would like to improve in at least 10 characters.');
    const activeMode = scope.selectedOptions[0].parentElement.dataset.mode;
    if (await deliver(form, feedback, { ...data, activeMode }, 'Enquiry received. Thank you for contacting CrystalSteed.')) saveDraft({});
  });
}

function setupSubscribe() {
  const form = $('#subscribe');
  const feedback = $('#subscribe-feedback');
  form.addEventListener('input', () => feedback.replaceChildren());
  form.addEventListener('submit', event => {
    event.preventDefault();
    deliver(form, feedback, {
      name: 'Newsletter subscriber', contact: form.elements.contact.value.trim(), serviceScope: 'Newsletter',
      projectBrief: 'Please add me to the CrystalSteed newsletter.', activeMode: 'mind', trapField: ''
    }, 'Thank you. We have received your request.');
  });
}

function setupTopics() {
  $('#topics').addEventListener('click', event => {
    const button = event.target.closest('[data-topic]');
    if (!button) return;
    const { topic } = button.dataset;
    all('#topics button').forEach(item => setPressed(item, item === button));
    all('.entry-list > article').forEach(card => { card.hidden = Boolean(topic) && !card.dataset.topics.split('|').includes(topic); });
  });
}

// The cards beside the introduction trade places: a click brings a waiting card
// to the front, and otherwise the next one comes forward every five seconds.
let stackTimer;
function setupStack() {
  const stack = $('.card-stack');
  const cards = all('.stack-card');
  const canHover = matchMedia('(hover: hover)');
  const place = card => Number(card.dataset.place);
  const move = (card, to) => {
    card.dataset.place = to;
    card.querySelector('.stack-face').inert = to !== 0;
    card.querySelector('.stack-lift').hidden = to === 0;
  };
  const bringForward = (next, turn = false) => {
    const front = cards.find(card => place(card) === 0);
    if (next === front) return;
    cards.forEach(card => card.classList.remove('stepping-back', 'coming'));
    if (turn) cards.forEach(card => move(card, (place(card) + cards.length - 1) % cards.length));
    else {
      move(front, place(next));
      move(next, 0);
    }
    // Reading the size lets a swap that follows quickly start its animation again.
    void stack.offsetWidth;
    cards.forEach(card => { if (turn || card === next) card.classList.add('coming'); });
    front.classList.replace('coming', 'stepping-back') || front.classList.add('stepping-back');
  };
  const restart = () => {
    clearInterval(stackTimer);
    stackTimer = setInterval(() => {
      if (!stack.isConnected) return clearInterval(stackTimer);
      // Hold still for anyone pointing at the front card or tabbing through the cards.
      const reading = canHover.matches && cards.find(card => place(card) === 0).matches(':hover');
      if (reading || document.hidden || stack.querySelector(':focus-visible') || $('dialog[open]')
        || !$('#hero').hasAttribute('data-in-view')) return;
      bringForward(cards.find(card => place(card) === 1), true);
    }, 5000);
  };
  stack.addEventListener('animationend', event => event.target.classList.remove('stepping-back', 'coming'));
  stack.addEventListener('click', event => {
    if (!event.target.closest('.stack-lift')) return;
    const card = event.target.closest('.stack-card');
    bringForward(card);
    card.querySelector('button, a').focus({ preventScroll: true });
    restart();
  });
  cards.forEach(card => move(card, place(card)));
  restart();
}

function setupHome() {
  setupStack();
  const { opening } = content;
  const showDetails = (label, title, html) => {
    $('#detail-label').textContent = label;
    $('#detail-title').textContent = title;
    $('#description').innerHTML = html;
    $('#detail').showModal();
  };
  $('#open-core').addEventListener('click', () => showDetails(opening.status, opening.core,
    `<p>${opening.summary}</p><dl class="measurements">${pairs(opening.specs)}</dl>
     <div class="actions">${opening.shortcuts.map(([label, path]) => `<a class="text-link" href="${siteHref(path)}">${label} ↗</a>`).join('')}</div>`));
  $('#metrics').addEventListener('click', event => {
    const metric = opening.metrics[event.target.closest('[data-metric]')?.dataset.metric];
    if (metric) showDetails('At a glance', `${metric.value} ${metric.label}`, `<p>${metric.detail}</p>`);
  });
}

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
function setupStrategy() {
  content.strategy.forEach((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.tab;
    button.addEventListener('click', () => renderPillar(i));
    $('#pillar-options').append(button);
  });
  renderPillar(0);
}

// The wasted hours calculator follows the team's own example: five people losing
// two hours a day is 10 hours a day, 220 a month and more than 27 working days.
const WORKDAYS_PER_MONTH = 22;
const HOURS_PER_WORKDAY = 8;
const upTo = digits => {
  const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: digits });
  return number => format.format(number);
};
const count = upTo(0);
const oneDecimal = upTo(1);
const twoDecimals = upTo(2);
const plural = (number, one, many) => `${oneDecimal(number)} ${number === 1 ? one : many}`;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd = number => money.format(number);
const out = (key, value) => { $(`output[for="${key}"]`).value = value; };

function timeModel(form) {
  const people = form.elements.operators.valueAsNumber;
  const hours = form.elements.hours.valueAsNumber;
  const daily = people * hours;
  const monthly = daily * WORKDAYS_PER_MONTH;
  const days = monthly / HOURS_PER_WORKDAY;
  const ghosts = daily / HOURS_PER_WORKDAY;

  const team = plural(people, 'person', 'people');
  const time = plural(hours, 'hour', 'hours');
  for (const [key, label] of [['operators', team], ['hours', time]]) {
    out(key, label);
    form.elements[key].setAttribute('aria-valuetext', label);
  }
  $('#ghost-employees').textContent = twoDecimals(ghosts);
  $('#daily-hours').textContent = oneDecimal(daily);
  $('#monthly-hours').textContent = count(monthly);
  $('#monthly-days').textContent = oneDecimal(days);

  const spare = days % 1;
  const nearest = spare > .5 ? Math.ceil(days) : Math.floor(days);
  const roughly = spare === 0 ? '' : spare > .5 ? 'almost ' : 'over ';
  const workdays = `${roughly}${plural(nearest, 'working day', 'working days')}`;
  const months = Math.floor(ghosts);
  const worth = months === 0 ? `${count(ghosts * 100)}% of a month’s worth of working time`
    : months === 1 ? 'an entire month’s worth of working time'
    : `${ghosts > months ? 'over ' : ''}${months} entire months’ worth of working time, every month`;
  $('#time-story').innerHTML = `That’s ${plural(daily, 'hour', 'hours')} every single day and approximately ${count(monthly)} working hours a month: ${workdays} of employee time. <strong>You’re paying for ${worth}.</strong>`;
  return `Wasted hours estimate: ${team}, ${time} per person per day.
• Wasted hours: ${oneDecimal(daily)} a day, approximately ${count(monthly)} a month
• Employee time: ${oneDecimal(days)} working days a month
• Ghost employees paid: ${twoDecimals(ghosts)}
• Based on an ${HOURS_PER_WORKDAY}-hour day and ${WORKDAYS_PER_MONTH} working days a month`;
}

const cadence = {
  '2x/week': { posts: 8, factor: .28, intent: .0014 },
  '4x/week': { posts: 17, factor: .36, intent: .0018 },
  Daily: { posts: 26, factor: .44, intent: .0022 }
};
function authorityModel(authority) {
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

function setupEstimator(form, model, scope) {
  form.addEventListener('input', () => model(form));
  form.addEventListener('submit', event => {
    event.preventDefault();
    startEnquiry(model(form), scope, true);
  });
  model(form);
}

function setupQuestions() {
  $('#who-we-help').addEventListener('click', event => {
    const button = event.target.closest('[data-need-scope]');
    if (!button) return;
    const question = button.closest('details').querySelector('summary span').textContent;
    startEnquiry(`I’d like to discuss: ${question}`, button.dataset.needScope, false);
  });
}

// Concierge and command search lead to the same pages as the masthead.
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
    const { summary, links } = content.guide[mode];
    conversation.innerHTML = `<p>${summary}</p>
      ${links.map(([label, path]) => `<a href="${siteHref(path)}">${label} →</a>`).join('')}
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
    [item.title, item.description, item.keyword].join(' ').toLowerCase().includes(needle));
  command.removeAttribute('aria-activedescendant');
  suggestions.innerHTML = matches.map((item, i) => `
    <div role="option" data-index="${i}" id="option-${i}">${item.title}<small>${item.description}</small></div>`
  ).join('') || '<p>No matching commands.</p>';
  selectCommand(0);
}
function runCommand(index) {
  const item = matches[index];
  if (!item) return;
  palette.close();
  if (item.action === 'concierge') $('#concierge').click();
  else visit(item.href);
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
  // Only sets of choices react to the arrow keys, not buttons that open something.
  if (!group || !event.target.matches('button[aria-pressed]')) return;
  const buttons = [...group.querySelectorAll('button[aria-pressed]')];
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
function setupSwitchers() {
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
}

// Our work: open a dashboard at full size.
function setupViewer() {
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
}

// Homepage sections that are pages now. Older links still arrive at the right one.
const moved = {
  work: '/work', testimonials: '/clients', contact: '/contact', about: '/about', terms: '/terms',
  'time-estimator': '/calculator', 'roi-arbitrage': '/calculator', 'who-we-help': '/calculator#who-we-help',
  'strategy-board': '/strategy', 'authority-model': '/strategy#authority-model',
  'how-it-works': '/services', 'automation-basics': '/services', approach: '/about#practice-approach'
};
function openSection(section, instant) {
  if ($('#home') && Object.hasOwn(moved, section)) location.replace(siteHref(moved[section]));
  else goTo(section, instant);
}
window.addEventListener('hashchange', () => {
  if (location.hash.length < 2) return;
  const section = location.hash.slice(1);
  if (hosted) history.replaceState(history.state, '', location.pathname + location.search);
  openSection(section);
});

const motion = setupStudioMotion();
// Start the page that is on screen: on the first visit and after every page change.
function openPage({ y = 0, shownAlready = false } = {}) {
  const url = new URL(location.href);
  const mode = url.searchParams.get('mode');
  const other = Object.hasOwn(homePaths, mode ?? '') && mode !== track;
  // A service page opens Contact with its service already chosen.
  const requested = url.searchParams.get('service') ?? '';
  const service = content.services && Object.hasOwn(content.services, requested) ? content.services[requested] : undefined;
  const shared = document.documentElement.hasAttribute('data-shared');
  showPractice(service?.track ?? (shared && other ? mode : track));
  if ($('#home') && other) return location.replace(siteHref(homePaths[mode]));

  if ($('#home')) setupHome();
  if ($('#labor')) setupEstimator($('#labor'), timeModel, 'Automation Services');
  if ($('#authority')) setupEstimator($('#authority'), authorityModel, 'Marketing Services');
  if ($('#pillar')) setupStrategy();
  if ($('#who-we-help')) setupQuestions();
  if ($('#intake')) setupEnquiry(service);
  if ($('#subscribe')) setupSubscribe();
  if ($('#topics')) setupTopics();
  if ($('#project-viewer')) setupViewer();
  if ($('#share-terms')) setupShare();
  setupSwitchers();
  // A shared name makes the browser shut the other answer at once; fold() moves it instead.
  all('details[name]').forEach(item => {
    item.dataset.list = item.getAttribute('name');
    item.removeAttribute('name');
  });
  motion.mount({ shownAlready });

  const section = url.hash.slice(1);
  if (hosted) {
    ['mode', 'theme', 'motion', 'page', 'service'].forEach(key => url.searchParams.delete(key));
    url.hash = '';
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  if (section) openSection(section, true);
  else window.scrollTo({ top: y, behavior: 'instant' });
  scrollHeader();
  moveTabLine(location.pathname, shownAlready);
}

// If the page was on screen well before this script, leave what is visible alone.
const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
openPage({ y: history.state?.y ?? 0, shownAlready: painted !== undefined && performance.now() - painted > 250 });
