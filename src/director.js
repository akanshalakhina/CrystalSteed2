// In-page links scroll to their section without writing #top, #services and so on into the address.
// Incoming links that include a section (shared or bookmarked) still open there; the hash is then removed.
(() => {
  'use strict';
  const cleanAddress = () => {
    if (!location.hash) return;
    try {
      history.replaceState(history.state, '', location.pathname + location.search);
    } catch (_) { /* Some locked-down file viewers disallow history changes. */ }
  };
  const focusTarget = target => {
    if (!target.matches('a[href], button, input, select, textarea, [tabindex]')) {
      target.setAttribute('tabindex', '-1');
      target.setAttribute('data-anchor-focus', '');
    }
    target.focus({ preventScroll: true });
  };
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const id = decodeURIComponent(link.getAttribute('href').slice(1));
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (id === 'top') window.scrollTo({ top: 0 });
    else target.scrollIntoView({ block: 'start' });
    focusTarget(target);
    cleanAddress();
  });
  // A hash typed or pasted into the address of the open page: the browser has already scrolled there.
  window.addEventListener('hashchange', () => setTimeout(cleanAddress, 400));
  // Let the browser jump to an incoming section first, then tidy the address.
  if (location.hash) {
    const tidy = () => setTimeout(cleanAddress, 700);
    if (document.readyState === 'complete') tidy();
    else window.addEventListener('load', tidy, { once: true });
  }
})();

// CrystalSteed • GSAP orchestrates the page. Motion owns short local responses.
// Native scroll, keyboard links and the original interactive mascots remain independent.
(() => {
  'use strict';
  const root = document.documentElement;
  const query = (selector, scope = document) => scope.querySelector(selector);
  const many = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const dark = !!query('#illustration');
  const hero = query('#top');
  const area = query('#how');
  const storyVisual = query(dark ? '.story-art' : '.story-stage', area);
  const storyCopy = query('.story-copy', area);
  const service = query('#services');
  const lab = query('#lab');
  const contact = query('#contact');
  const full = () => CSPlayback.full;
  const limit = n => Math.min(1, Math.max(0, n));
  const morph = n => n * n * (3 - 2 * n);
  if (!window.StudioEngines) {
    root.dataset.scrollFx = 'off';
    return;
  }
  const { gsap, ScrollTrigger, MotionPathPlugin, animate, stagger, hover } = StudioEngines;
  const ease = [.2, .72, .23, 1];
  let active = false;
  let context = null;
  let dirtyTimer = 0;
  let pinDistance = 0;
  let topInset = 0;
  let chapterStart = 0;
  let chapterLength = 1;
  let manualAt = null;
  let chapterTween = null;
  let lastMilestone = -1;
  let dispatching = false;
  const disposers = [];
  const actions = new Map();
  const touched = new Map();
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Read layout, not transformed bounds. These functions run on refresh, not per frame.
  function layoutTop(element) {
    let top = 0;
    for (let node = element; node; node = node.offsetParent) top += node.offsetTop;
    return top;
  }
  function scalar(node, property, amount) {
    const value = amount.toFixed(5);
    if (node.style.getPropertyValue(property) === value) return;
    if (!touched.has(node)) touched.set(node, new Set());
    touched.get(node).add(property);
    node.style.setProperty(property, value);
  }
  function listen(node, type, callback, capture = false) {
    node.addEventListener(type, callback, capture);
    disposers.push(() => node.removeEventListener(type, callback, capture));
  }
  function onscreen(node) {
    const rect = node.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < innerHeight;
  }
  // An inline play affordance cannot cover the first proof point on a short screen.
  const playback = document.createElement('button');
  playback.type = 'button';
  playback.className = 'cs-scroll-switch cs-prompt';
  playback.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span>';
  playback.addEventListener('click', CSPlayback.toggle);
  query(dark ? '.guide-note' : '.hero-copy').append(playback);
  function updatePlayback() {
    const label = full() ? 'Pause animation' : 'Play full animation';
    query('path', playback).setAttribute('d', full()
      ? 'M6 4h4v16H6z M14 4h4v16h-4z'
      : 'M6 3L21 12 6 21Z');
    query('span', playback).textContent = label;
    playback.title = label;
    playback.setAttribute('aria-label', label);
  }

  // Motion Mini uses the browser animation engine. Restore existing inline styles on
  // completion as well as cancellation: a response must never freeze a hover style.
  function cancelCues() {
    for (const cancel of [...actions.values()]) cancel();
  }
  function cue(node, frames, duration = .44, delay = 0) {
    if (!active || !full() || document.hidden || !node?.animate) return;
    actions.get(node)?.();
    const restore = Object.keys(frames).map(key => [key, node.style[key]]);
    const control = animate(node, frames, { duration, ease, delay });
    const stop = () => {
      if (actions.get(node) !== stop) return;
      actions.delete(node);
      control.cancel();
      for (const [property, value] of restore) node.style[property] = value;
    };
    actions.set(node, stop);
    control.finished.then(stop, stop);
  }
  function sequence(nodes, frames, duration, spacing, lead = 0) {
    const delay = stagger(spacing, { startDelay: lead });
    nodes.forEach((node, i) => cue(node, frames, duration, delay(i, nodes.length)));
  }

  // A single glint across the existing nameplate; the cursor remains a real pointer.
  const cast = ['crystal', 'steed'].map(who => {
    const tag = query(dark ? '.tag-' + who : '.' + who + '-tag .tag');
    const subject = query(dark ? '.actor.' + who : '.' + who + '-layer.mascot');
    const mask = document.createElement('span');
    mask.className = 'cs-reflection';
    mask.setAttribute('aria-hidden', 'true');
    const glint = document.createElement('i');
    mask.append(glint);
    tag.append(mask);
    return { tag, subject, glint };
  });
  function lightGuide({glint}) {
    cue(glint, { transform: ['translateX(-140%) skewX(-20deg)', 'translateX(430%) skewX(-20deg)'] }, .86);
  }
  function greet() {
    if (!active || scrollY > 90 || document.hidden) return;
    cast.forEach((person, i) => {
      const side = i ? '16px' : '-16px';
      cue(person.tag, { translate: [`${side} 0`, '0px 0px'], opacity: [.28, 1] }, .64, i * .105);
    });
  }
  function interactions() {
    for (const person of cast) {
      const targets = [person.subject, person.tag].filter(Boolean);
      const glint = () => { lightGuide(person); };
      disposers.push(hover(targets, glint));
      for (const target of targets) {
        listen(target, 'focus', () => {
          if (target.matches(':focus-visible')) glint();
        });
        listen(target, 'click', glint);
      }
    }
    const moods = many('.moods button, .picker button');
    disposers.push(hover(moods, button => {
      cue(query('img', button), { transform: ['scale(.92)', 'scale(1)'] }, .34);
    }));
    for (const button of moods) {
      listen(button, 'click', () => {
        cue(query('img', button), { transform: ['scale(.78)', 'scale(1)'], opacity: [.58, 1] }, .35);
      });
    }
    const links = many('.text-link, .primary, .action-play, .service-cta, .link, .btn, .nav-cta, .phone-action');
    const nudge = link => {
      const icon = query('svg', link);
      if (icon) cue(icon, { translate: ['-5px 0px', '0px 0px'], opacity: [.55, 1] }, .38);
    };
    disposers.push(hover(links, link => { nudge(link); }));
    for (const link of links) {
      listen(link, 'focus', () => {
        if (link.matches(':focus-visible')) nudge(link);
      });
    }
    const readout = query(dark ? '.hours b' : '#hours', lab);
    const react = () => cue(readout, { translate: ['0px 6px', '0px 0px'], opacity: [.7, 1] }, .28);
    for (const slider of many('input[type=range]', lab)) listen(slider, 'change', react);
    for (const period of many('.periods button', lab)) listen(period, 'click', react);
    if (dark || document.body.classList.contains('ready')) greet();
    else listen(document, 'cs-hero-ready', greet);
  }

  // The dark layout gets a small paper plane riding its existing light trail.
  // Blue Current already has a plane, so preserve that character animation.
  let planeSvg=null;
  let path=null;
  let pathSize=0;
  let plane=null;
  if (dark) {
    path=query('.current-glint path');
    pathSize=path.getTotalLength();
    planeSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    planeSvg.setAttribute('viewBox','0 0 760 630');
    planeSvg.setAttribute('class','cs-pass-plane');
    planeSvg.setAttribute('aria-hidden','true');
    planeSvg.innerHTML='<g opacity="0"><path d="M-36 -23L39 0 -16 2Z" fill="#f7ffff"/><path d="M-16 2L39 0 -19 17Z" fill="#5e75dc"/><path d="M-19 17 -7 6 39 0Z" fill="#203b8c"/><path d="M-7 6 39 0 1 25Z" fill="#abeaff"/><path d="M-7 6 39 0 -36 -23" fill="none" stroke="white" stroke-width="1.4"/></g>';
    query('.current-glint').after(planeSvg);
    plane=query('g',planeSvg);
  }
  function fly(t){
    if(!plane) return;
    const d=pathSize*(.117+.66*morph(t));
    const p=path.getPointAtLength(d);
    const next=path.getPointAtLength(d+1);
    const tilt=Math.atan2(next.y-p.y,next.x-p.x)*180/Math.PI;
    plane.setAttribute('transform',`translate(${p.x} ${p.y}) rotate(${tilt-7}) scale(${.75+.32*Math.sin(t*Math.PI)})`);
    plane.setAttribute('opacity',String(limit(Math.min(t*8,(1-t)*7))));
  }


  // One reversible playhead per section. The proxy keeps GSAP off the native
  // transform property used by the interactive portraits and service scenes.
  function linkTimeline(id, trigger, tl, start, end, scrub = .24, options = {}) {
    return ScrollTrigger.create({
      id: 'cs:' + id,
      trigger, animation: tl, start, end, scrub,
      ...options
    });
  }
  function scrollValue(id, node, key, start, end, scrub = .25, update) {
    const state = { progress: 0 };
    const render = () => {
      if (!active) return;
      scalar(node, key, state.progress);
      if (update) update(state.progress);
    };
    const tl = gsap.timeline({ paused: true, onUpdate: render });
    tl.to(state, { progress: 1, duration: 1, ease: 'none' });
    render();
    linkTimeline(id, node, tl, start, end, scrub);
  }
  const pieces = [];
  function add(selector, type, stagger = 0) {
    many(selector).forEach((node, index) => {
      const direction = type === 'pair' ? (index % 2 ? 'from-right' : 'from-left') : type;
      node.dataset.enterFlow = direction;
      pieces.push({ node, offset: stagger * index, direction });
    });
  }
  add('.proof .metric, .proof-grid .stat', 'metric', .052);
  add('#guides .section-head, #services-title, .identity-intro, .services .section-head', 'title');
  add('.profiles .profile, .guide-grid .guide', 'pair', .085);
  add('.services .card', 'visual', .052);
  add('.service-tabs', 'line');
  add('.service-panel', 'visual');
  add('.calculator, .lab .lab-copy', 'from-left');
  add('.result, .lab .lab-card', 'from-right', .048);
  add('.principles .principle, .founders .founder', 'line', .028);
  add('.contact-copy', 'from-left');
  add('form.brief, .contact-form', 'visual');

  function revealPanel({node, offset, direction}, index) {
    const portrait = node.matches('.profile, .guide');
    const metric = direction === 'metric';
    const from = () => {
      const staggerDistance = innerWidth < 781 ? 0 : innerHeight * offset;
      const threshold = layoutTop(node) - innerHeight;
      // Don't stagger only part of a row already visible in the opening viewport.
      if (metric && threshold < 0) return Math.min(-190, threshold);
      return threshold + 10 + staggerDistance;
    };
    const span = () => {
      if (metric) return 180;
      if (portrait) return Math.min(innerHeight * .56, node.offsetHeight * .95);
      return Math.min(innerHeight * .49, Math.max(195, node.offsetHeight * .86));
    };
    const state = { outside: 1, depth: 1 };
    const paint = () => {
      if (!active) return;
      scalar(node, '--flow-left', state.outside);
      if (portrait) scalar(node, '--flow-depth', state.depth);
    };
    const tl = gsap.timeline({ paused: true, onUpdate: paint });
    tl.fromTo(state, { outside: 1 }, { outside: 0, duration: 1, ease: 'sine.inOut' }, 0);
    if (portrait) tl.to(state, { depth: 0, duration: .95, ease: 'power2.out' }, .13);
    paint();
    linkTimeline('entry-' + index, node, tl, from, () => from() + span(), .26);
  }
  function revealDetails() {
    const rows = many('.moods, .picker, .reply-note, .duo');
    rows.forEach((row, i) => {
      const reveal = () => {
        if (!active || !onscreen(row)) return;
        const portraits = many('button img, .guide-photo, .face', row);
        sequence(portraits, { transform: ['translateY(11px) scale(.84)', 'translateY(0) scale(1)'], opacity: [.34, 1] }, .42, .061);
      };
      ScrollTrigger.create({
        id: 'cs:expressions-' + i, trigger: row,
        start: () => layoutTop(row) - innerHeight * .91,
        end: () => layoutTop(row) + row.offsetHeight,
        onEnter: reveal
      });
    });
  }
  function pageScenes() {
    const top = node => () => layoutTop(node) - innerHeight;
    const bottom = node => () => layoutTop(node) + node.offsetHeight;
    scrollValue('hero', hero, '--flow-out', 0, () => Math.max(1, hero.offsetHeight), .21, progress => {
      document.dispatchEvent(new CustomEvent('duet-scroll', { detail: progress }));
      if (!full()) return;
      if (dark) fly(limit(progress * 1.96));
      else scalar(hero, '--hp', progress);
    });
    pieces.forEach(revealPanel);
    if (full()) revealDetails();
    const guides = query(dark ? '.profiles' : '.guide-grid');
    scrollValue('guide-sky', guides, '--flow-sky', top(guides), bottom(guides), .32);
    scrollValue('services', service, '--flow-services', top(service), bottom(service), .32);
    scrollValue('lab', lab, '--flow-lab', top(lab), bottom(lab), .32);
    const about = query('#about');
    scrollValue('identity', about, '--flow-identity', top(about), bottom(about), .26);
    scrollValue('signature', contact, '--flow-contact', top(contact), () => {
      const maximum = ScrollTrigger.maxScroll(window);
      return Math.min(maximum, layoutTop(contact) - innerHeight + Math.min(contact.offsetHeight, innerHeight * .94));
    }, .28);
    many('.contact-current path').forEach((path, i) => {
      path.style.setProperty('--ink-start', String(i * .018));
    });
  }

  // Flight legs use normalized coordinates. The same path fits short wide screens
  // and tall phone layouts; pixel conversion only changes during refresh.
  const flight = query('.flight', storyVisual);
  const aircraft = query('.paper-plane', storyVisual);
  let flightX = 0;
  let flightY = 0;
  const legs = dark ? [
    'M12,17 C25,4 46,0 72,6',
    'M72,6 C84,9 87,26 78,43',
    'M78,43 C64,69 24,84 6,65'
  ].map(pathData => {
    const raw = MotionPathPlugin.getRawPath(pathData);
    MotionPathPlugin.cacheRawPathMeasurements(raw);
    return raw;
  }) : [];
  const bank = [-15, 18, 74, -30];
  const pose = { progress: 0 };
  const steps = many(dark ? '.steps button' : '#steps li', area);
  function paintStory(progress) {
    const p = limit(progress);
    pose.progress = p;
    scalar(area, '--flow-chapter', p);
    if (!dark) {
      area.dispatchEvent(new CustomEvent('studio-scroll-story', { detail: p }));
      return;
    }
    if (!full()) return;
    const t = p * 3;
    const index = Math.min(2, Math.floor(t));
    const portion = t - index;
    const position = MotionPathPlugin.getPositionOnPath(legs[index], portion);
    const tilt = bank[index] + (bank[index + 1] - bank[index]) * morph(portion);
    const x = (position.x * flightX).toFixed(2);
    const y = (position.y * flightY).toFixed(2);
    aircraft.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tilt.toFixed(1)}deg)`;
  }
  function moveToManualStep(index) {
    manualAt = scrollY;
    lastMilestone = -1;
    chapterTween?.kill();
    chapterTween = gsap.to(pose, {
      progress: index / 3, ease: 'power2.inOut', duration: full() ? .64 : 0,
      onUpdate: () => paintStory(pose.progress)
    });
  }
  function newMessage(index) {
    if (!active || !onscreen(area)) return;
    // Fast reverse scrubbing should never leave a future reply on screen.
    for (const item of many('.msg:not(.vis)', storyVisual)) actions.get(item)?.();
    const badge = query('b', steps[index]);
    cue(badge, { scale: ['.82', '1'] }, .32);
    if (dark) {
      const message = query(index ? `[data-from="${index}"]` : '.post-screen', storyVisual);
      cue(message, { opacity: [.28, 1], transform: ['translateY(13px)', 'translateY(0px)'] }, .38);
      cue(query('.receipt', storyVisual), { opacity: [.6, 1], transform: ['translateX(13px)', 'translateX(0px)'] }, .42);
    } else if (index > 0) {
      const message = query('.msg.show-' + index, storyVisual);
      cue(message, { opacity: [.12, 1], transform: ['translateY(18px) scale(.95)', 'translateY(0) scale(1)'] }, .4);
    }
  }
  function showChapter(amount) {
    if (!active) return;
    if (manualAt !== null) {
      if (Math.abs(scrollY - manualAt) < Math.max(100, innerHeight * .22)) return;
      manualAt = null;
      chapterTween?.kill();
    }
    paintStory(amount);
    const index = Math.min(3, Math.floor(amount * 4));
    if (lastMilestone === index && (!dark || Number(storyVisual.dataset.stepView) === index)) return;
    lastMilestone = index;
    if (dark) {
      dispatching = true;
      try {
        area.dispatchEvent(new CustomEvent('studio-scroll-step', { detail: index }));
      } finally {
        dispatching = false;
      }
    } else {
      steps.forEach((step, i) => step.setAttribute('aria-pressed', String(i === index)));
      newMessage(index);
    }
  }
  function storyScene() {
    if (dark) {
      listen(storyVisual, 'order-progress', () => {
        const index = Number(storyVisual.dataset.stepView);
        if (!dispatching && onscreen(area)) moveToManualStep(index);
        else if (!dispatching) {
          manualAt = null;
          lastMilestone = -1;
        }
        newMessage(index);
      });
    } else {
      // Each existing step can also take you to that frame with a tap or keyboard.
      steps.forEach((step, index) => {
        step.setAttribute('role', 'button');
        step.tabIndex = 0;
        const go = () => {
          const position = chapterStart + chapterLength * (.06 + index * .295);
          scrollTo({ top: position, behavior: full() ? 'smooth' : 'instant' });
        };
        listen(step, 'click', go);
        listen(step, 'keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          go();
        });
        disposers.push(() => {
          for (const name of ['role', 'tabindex', 'aria-pressed']) step.removeAttribute(name);
        });
      });
    }
    const playhead = { progress: 0 };
    const timeline = gsap.timeline({
      paused: true,
      onUpdate: () => showChapter(playhead.progress)
    });
    timeline.to(playhead, { progress: 1, ease: 'none', duration: 1 }, 0);
    ['post', 'enquiry', 'confirmed', 'pickup'].forEach((label, i) => timeline.addLabel(label, i / 4));
    const start = () => chapterStart;
    const end = () => chapterStart + chapterLength;
    // Touch scrolling already has native inertia: do not add a second delay.
    const smoothing = dark || matchMedia('(pointer: coarse)').matches ? true : .19;
    const trigger = linkTimeline('bouquet', area, timeline, start, end, smoothing, {
      onRefresh: self => {
        if (!active) return;
        timeline.progress(self.progress, true);
        showChapter(self.progress);
      }
    });
    showChapter(trigger.progress);
    if (dark) {
      // A guide change can resize a service panel above the story. Reconcile the
      // settled browser position if a refresh and a scroll arrived in the same frame.
      let settle = 0;
      function reconcile() {
        clearTimeout(settle);
        settle = setTimeout(() => {
          if (!active || document.hidden) return;
          const progress = limit((scrollY - chapterStart) / chapterLength);
          if (Math.abs(progress - trigger.progress) < .002) return;
          ScrollTrigger.update();
          if (Math.abs(progress - timeline.progress()) > .002) timeline.progress(progress);
        }, 76);
      }
      listen(window, 'scroll', reconcile);
      listen(window, 'scrollend', reconcile);
      disposers.push(() => clearTimeout(settle));
    }
  }

  function measure() {
    if (!active) return;
    const height = innerHeight;
    topInset = Math.min(75, query('header').offsetHeight);
    const room = height - topInset;
    const natural = Math.max(storyCopy.offsetHeight, storyVisual.offsetHeight);
    const pin = dark && full() && innerWidth > 900 && room >= 570 && room > natural + 54;
    pinDistance = pin ? Math.round(Math.min(1420, Math.max(810, height * 1.48))) : 0;
    if (pin) {
      area.style.setProperty('--pin-room', room + 'px');
      area.style.setProperty('--pin-distance', pinDistance + 'px');
      area.style.setProperty('--pin-top', topInset + 'px');
    }
    area.classList.toggle('cs-pin', pin);
    if (flight) {
      flightX = flight.clientWidth / 100;
      flightY = flight.clientHeight / 100;
    }
    if (pin) {
      chapterStart = layoutTop(area) - topInset;
      chapterLength = pinDistance;
    } else if (!dark && getComputedStyle(query('.story-sticky')).position === 'sticky') {
      chapterStart = layoutTop(area);
      chapterLength = Math.max(1, area.offsetHeight - height);
    } else {
      const ready = Math.max(height * .36, height - storyVisual.offsetHeight - 40);
      chapterStart = layoutTop(storyVisual) - ready;
      chapterLength = Math.max(210, ready - topInset - 27);
    }
  }
  function refreshSoon() {
    clearTimeout(dirtyTimer);
    if (!active || document.hidden) return;
    dirtyTimer = setTimeout(() => {
      if (active && !document.hidden) ScrollTrigger.refresh();
    }, 125);
  }
  function mount() {
    measure();
    if (planeSvg) planeSvg.style.display = full() ? '' : 'none';
    ScrollTrigger.addEventListener('refreshInit', measure);
    context = gsap.context(() => {
      pageScenes();
      storyScene();
    }, document.body);
    if (full()) interactions();
    const observer = new ResizeObserver(refreshSoon);
    for (const node of [hero, query('#guides'), service, storyCopy, storyVisual, lab, query('#about'), contact]) {
      if (node) observer.observe(node);
    }
    disposers.push(() => observer.disconnect());
    ScrollTrigger.refresh();
  }
  function unmount() {
    clearTimeout(dirtyTimer);
    ScrollTrigger.removeEventListener('refreshInit', measure);
    disposers.splice(0).forEach(dispose => dispose());
    cancelCues();
    chapterTween?.kill();
    chapterTween = null;
    context?.revert();
    context = null;
    lastMilestone = -1;
    manualAt = null;
    area.classList.remove('cs-pin');
    for (const key of ['--pin-room', '--pin-distance', '--pin-top']) area.style.removeProperty(key);
    document.dispatchEvent(new CustomEvent('duet-scroll', { detail: 0 }));
    if (aircraft) aircraft.style.removeProperty('transform');
    if (planeSvg) planeSvg.style.display = 'none';
    for (const [node, properties] of touched) {
      for (const name of properties) node.style.removeProperty(name);
    }
    touched.clear();
    if (!dark) area.dispatchEvent(new CustomEvent('studio-scroll-story', { detail: 1 }));
  }
  function preference() {
    const below = area.getBoundingClientRect().bottom <= topInset;
    const before = layoutTop(lab) - scrollY;
    updatePlayback();
    if (active) {
      active = false;
      unmount();
    }
    active = root.dataset.motionMode !== 'off';
    root.dataset.scrollFx = active ? 'on' : 'off';
    if (active) mount();
    else if (planeSvg) planeSvg.style.display = 'none';
    // Removing the desktop reading distance above the user must not move their form.
    if (below) {
      const delta = layoutTop(lab) - scrollY - before;
      if (Math.abs(delta) > 1) scrollBy({ top: delta, behavior: 'instant' });
    }
  }
  document.addEventListener('cs-motion-change', preference);
  addEventListener('pageshow', refreshSoon);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelCues();
    else refreshSoon();
  });
  document.fonts?.ready.then(refreshSoon);
  preference();
})();
