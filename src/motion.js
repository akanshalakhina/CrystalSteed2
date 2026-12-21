// The only continuous JS work is the visible homepage orbit. Layout measurements
// are invalidated by scrolling, navigation, resize and expanding page content.
function setupStudioMotion() {
  const root = document.documentElement;
  const hero = $('#hero');
  const nodes = all('.orbit-node').map(element => ({
    element,
    angle: Number(element.dataset.baseAngle),
    glyph: element.querySelector('.node-glyph')
  }));
  const pulses = all('.pulse');
  const pulsePaths = [[560, 9.5, 8], [690, 6.4, 52], [610, 12.5, 76]];
  const rail = $('.scroll-progress');
  const marquee = $('.capability-marquee');
  const button = $('#motion-toggle');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const visibleSections = new Set();
  const entrances = new Set();
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const revealSelectors = [
    '.section-heading', '.switcher', '.work-panel .columns > *', '.code-panel',
    '.calculator > *', '.service-list details', '.thirds article', '.dispatch', '.aside-row',
    '#contact .columns > *', '.page-lead', '.highlights > div', '.profiles article',
    '.clause', '.related a', '.footer-grid > div'
  ].join(',');
  let choice = new URLSearchParams(location.search).get('motion');
  if (!['on', 'off'].includes(choice)) {
    try { choice = localStorage.getItem('cs.motion'); } catch { choice = null; }
  }
  const enabled = () => ['on', 'off'].includes(choice) ? choice === 'on' : !media.matches;

  let heroVisible = false;
  let progress = 0;
  let time = 0;
  let lastTick = 0;
  let frame = 0;
  let dirty = true;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;

  // Travel along one radius with fixed spacing. Wrap outside the visible arc
  // and fade its ends, keeping the symbols upright even as the trail rotates.
  function drawOrbit(live) {
    const seconds = time / 1000;
    nodes.forEach(({ element, angle: rest, glyph }, index) => {
      const travel = rest - seconds * 3.2 - progress * 24;
      const angle = live ? ((travel + 14) % 120 + 120) % 120 - 14 : rest;
      const alpha = live ? clamp(Math.min((angle + 14) / 10, (106 - angle) / 10)) : 1;
      const bob = live ? Math.sin(seconds * 1.8 + index * 2) * 2.4 : 0;
      element.setAttribute('transform', `rotate(${angle.toFixed(3)} 772 728)`);
      element.style.opacity = alpha.toFixed(3);
      glyph.setAttribute('transform', `translate(152 ${(728 + bob).toFixed(2)}) rotate(${(-angle).toFixed(3)})`);
    });
    pulses.forEach((pulse, index) => {
      const [radius, speed, offset] = pulsePaths[index];
      const angle = (offset + seconds * speed + progress * 18) % 104 - 6;
      const radians = angle * Math.PI / 180;
      pulse.setAttribute('cx', (772 - radius * Math.cos(radians)).toFixed(2));
      pulse.setAttribute('cy', (728 - radius * Math.sin(radians)).toFixed(2));
      pulse.style.opacity = live ? clamp(Math.min((angle + 6) / 12, (98 - angle) / 12)).toFixed(3) : '0';
    });
  }

  function updateScroll() {
    const y = Math.max(0, scrollY);
    const total = Math.max(1, root.scrollHeight - innerHeight);
    const height = heroVisible ? Math.max(1, hero.offsetHeight * .82) : 1;
    const sections = [...visibleSections].map(section => [section, section.getBoundingClientRect()]);
    // Read geometry before writing styles; keep frequently changing variables scoped.
    progress = heroVisible && enabled() ? clamp(y / height) : 0;
    rail.style.setProperty('--page-progress', clamp(y / total).toFixed(4));
    hero.style.setProperty('--hero-progress', progress.toFixed(4));
    for (const [section, rect] of sections) {
      const value = enabled() ? clamp((innerHeight - rect.top) / (innerHeight + rect.height)) : 0;
      section.style.setProperty('--section-progress', value.toFixed(4));
    }
  }

  function queueFrame() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function invalidate() {
    dirty = true;
    queueFrame();
  }
  function paint(now) {
    frame = 0;
    if (dirty) {
      dirty = false;
      updateScroll();
    }
    if (!enabled() || !heroVisible || activePage !== 'home' || document.hidden) {
      lastTick = 0;
      return;
    }
    if (lastTick) time += Math.min(80, now - lastTick);
    lastTick = now;
    if (Math.abs(targetX - pointerX) + Math.abs(targetY - pointerY) > .001) {
      pointerX += (targetX - pointerX) * .085;
      pointerY += (targetY - pointerY) * .085;
      hero.style.setProperty('--pointer-x', pointerX.toFixed(4));
      hero.style.setProperty('--pointer-y', pointerY.toFixed(4));
      hero.style.setProperty('--glow-x', `${(68 + pointerX * 4).toFixed(2)}%`);
      hero.style.setProperty('--glow-y', `${(45 + pointerY * 4).toFixed(2)}%`);
    }
    drawOrbit(true);
    queueFrame();
  }

  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.classList.add('is-visible');
      revealObserver.unobserve(target);
    });
  }, { rootMargin: '0px 0px -7% 0px', threshold: .025 });

  const counterObserver = new IntersectionObserver(entries => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      counterObserver.unobserve(target);
      const final = target.textContent.trim();
      const match = final.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
      if (!match || !enabled()) return;
      const [, prefix, number, suffix] = match;
      const decimals = number.split('.')[1]?.length || 0;
      const start = performance.now();
      const tick = now => {
        if (!target.isConnected) return;
        const fraction = clamp((now - start) / 1050);
        if (fraction >= 1 || !enabled() || document.hidden) {
          target.textContent = final;
          return;
        }
        const value = Number(number) * (1 - (1 - fraction) ** 3);
        target.textContent = `${prefix}${value.toFixed(decimals)}${suffix}`;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: .55 });

  function mark(region) {
    const candidates = [...region.querySelectorAll(revealSelectors)];
    const orders = new Map();
    for (const element of candidates) {
      const order = orders.get(element.parentElement) || 0;
      orders.set(element.parentElement, order + 1);
      if (element.dataset.reveal) continue;
      element.dataset.reveal = element.matches('.calculator > :last-child, .code-panel') ? 'right'
        : element.matches('.calculator > :first-child, #contact .columns > :first-child') ? 'left'
        : element.matches('.highlights > div, .related a') ? 'zoom' : 'up';
      element.style.setProperty('--reveal-order', Math.min(order, 4));
      if (enabled()) revealObserver.observe(element);
    }
    region.querySelectorAll('.metric strong, .highlights dt').forEach(element => {
      if (element.dataset.counter) return;
      element.dataset.counter = 'ready';
      counterObserver.observe(element);
    });
  }

  const sectionObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target;
      if (element === hero || element === marquee) {
        element.toggleAttribute('data-in-view', entry.isIntersecting);
        if (element === hero) heroVisible = entry.isIntersecting;
      } else if (entry.isIntersecting) visibleSections.add(element);
      else visibleSections.delete(element);
    }
    invalidate();
  }, { rootMargin: '40px 0px' });
  [hero, marquee, ...all('.chapter')].forEach(element => sectionObserver.observe(element));

  function sync() {
    const live = enabled();
    root.dataset.motion = live ? 'on' : 'off';
    const label = live ? 'Pause background motion' : 'Play background motion';
    button.setAttribute('aria-label', label);
    button.querySelector('use').setAttribute('href', live ? '#pause' : '#play');
    button.querySelector('span').textContent = live ? 'Pause motion' : 'Play motion';
    if (!live) {
      cancelAnimationFrame(frame);
      frame = lastTick = 0;
      entrances.forEach(animation => animation.cancel());
      drawOrbit(false);
    } else {
      all('[data-reveal]:not(.is-visible)').forEach(element => revealObserver.observe(element));
    }
    invalidate();
  }
  button.addEventListener('click', () => {
    choice = enabled() ? 'off' : 'on';
    try { localStorage.setItem('cs.motion', choice); } catch { /* Optional preference. */ }
    const url = new URL(location.href);
    if (url.searchParams.has('motion')) {
      url.searchParams.delete('motion');
      history.replaceState(history.state, '', url);
    }
    sync();
    toggleThemes(false);
    appearance.focus({ preventScroll: true });
  });
  media.addEventListener('change', sync);
  document.addEventListener('studio:navigate', event => {
    entrances.forEach(animation => animation.cancel());
    if (event.detail.trackChanged && activePage === 'home' && enabled()) {
      ['#hero-label', '#hero-title', '#hero-description', '.hero-copy .actions', '.deck'].forEach((selector, index) => {
        const animation = $(selector).animate([
          { opacity: .12, translate: '0 16px' }, { opacity: 1, translate: '0 0' }
        ], { duration: 540, delay: index * 45, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' });
        entrances.add(animation);
        animation.onfinish = animation.oncancel = () => entrances.delete(animation);
      });
    }
    invalidate();
  });
  const dynamicContent = new MutationObserver(records => {
    new Set(records.map(record => record.target)).forEach(mark);
    invalidate();
  });
  ['#metrics', '#pillar', '#services .service-list', '#standards', '#updates .news', '#publications'].forEach(selector => {
    dynamicContent.observe($(selector), { childList: true });
  });
  new ResizeObserver(invalidate).observe($('#main'));
  addEventListener('scroll', invalidate, { passive: true });
  addEventListener('resize', invalidate, { passive: true });
  document.addEventListener('visibilitychange', () => {
    lastTick = 0;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else invalidate();
  });
  hero.addEventListener('pointermove', event => {
    if (!enabled() || event.pointerType === 'touch') return;
    const rect = hero.getBoundingClientRect();
    targetX = clamp((event.clientX - rect.left) / rect.width, 0, 1) * 2 - 1;
    targetY = clamp((event.clientY - rect.top) / rect.height, 0, 1) * 2 - 1;
  });
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  root.classList.add('js-motion');
  mark(document);
  sync();
}
