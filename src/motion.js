// The only continuous JS work is the visible homepage orbit. Layout measurements
// are invalidated by scrolling, navigation, resize and expanding page content.
function setupStudioMotion() {
  const root = document.documentElement;
  const hero = $('#hero');
  const nodes = all('.orbit-node').map(element => ({
    element,
    angle: Number(element.dataset.baseAngle),
    glyph: element.querySelector('.node-glyph'),
    logo: element.querySelector('.node-logo'),
    name: element.querySelector('.node-name')
  }));
  const pulses = all('.pulse');
  const pulsePaths = [[560, 9.5, 8], [690, 6.4, 52], [610, 12.5, 76]];
  const rail = $('.scroll-progress');
  const marquee = $('.capability-marquee');
  const button = $('#motion-toggle');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let systemReduced = media.matches;
  const visibleSections = new Set();
  const entrances = new Set();
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const revealSelectors = [
    '.section-heading', '.switcher', '.formula', '.explain', '.big-quote', '.flow li', '.steps li',
    '.approach li', '.calculator > *', '.service-list details', '.group-title', '.thirds article',
    '.work-card', '.quote', '.industries li', '.familiar', '.aside-row', '#contact .columns > *',
    '.page-lead', '.highlights > div', '.profiles article', '.clause', '.related a', '.footer-grid > div'
  ].join(',');
  let choice = new URLSearchParams(location.search).get('motion');
  if (!['on', 'off'].includes(choice)) {
    try { choice = localStorage.getItem('cs.motion'); } catch { choice = null; }
  }
  const enabled = () => ['on', 'off'].includes(choice) ? choice === 'on' : !systemReduced;

  let heroVisible = false;
  let time = 0;
  let lastTick = 0;
  let frame = 0;
  let dirty = true;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;

  // Travel along one radius with fixed spacing. Each time a disc leaves the arc
  // it re-enters with the next logo, so the visible sequence never repeats a mark.
  function showLogo(node, key) {
    if (node.element.dataset.logo === key) return;
    const brand = content.logos[key];
    node.element.dataset.logo = key;
    node.logo.setAttribute('href', `#logo-${key}`);
    node.name.textContent = brand.name;
    node.element.style.setProperty('--disc-fill', key === 'instagram' ? 'url(#instagram-fill)' : brand.color);
  }

  // Orbit position, logo selection and light pulses depend only on active animation time.
  function drawOrbit(live) {
    const seconds = time / 1000;
    const logos = content.tracks[track].orbit;
    nodes.forEach((node, index) => {
      const { element, angle: rest, glyph } = node;
      const travel = rest - seconds * 3.2;
      const angle = live ? ((travel + 14) % 120 + 120) % 120 - 14 : rest;
      const lap = live ? Math.max(0, -Math.floor((travel + 14) / 120)) : 0;
      showLogo(node, logos[(index + nodes.length * lap) % logos.length]);
      const alpha = live ? clamp(Math.min((angle + 14) / 10, (106 - angle) / 10)) : 1;
      const bob = live ? Math.sin(seconds * 1.8 + index * 2) * 2.4 : 0;
      element.setAttribute('transform', `rotate(${angle.toFixed(3)} 772 728)`);
      element.style.opacity = alpha.toFixed(3);
      glyph.setAttribute('transform', `translate(152 ${(728 + bob).toFixed(2)}) rotate(${(-angle).toFixed(3)})`);
    });
    pulses.forEach((pulse, index) => {
      const [radius, speed, offset] = pulsePaths[index];
      const angle = (offset + seconds * speed) % 104 - 6;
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
    const heroProgress = heroVisible && enabled() ? clamp(y / height) : 0;
    rail.style.setProperty('--page-progress', clamp(y / total).toFixed(4));
    hero.style.setProperty('--hero-progress', heroProgress.toFixed(4));
    for (const [section, rect] of sections) {
      // Without motion, CSS falls back to the finished, fully readable state.
      if (!enabled()) section.style.removeProperty('--section-progress');
      else section.style.setProperty('--section-progress', clamp((innerHeight - rect.top) / (innerHeight + rect.height)).toFixed(4));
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
    if (lastTick) time += now - lastTick;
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
  media.addEventListener('change', event => {
    systemReduced = event.matches;
    sync();
  });
  document.addEventListener('studio:navigate', event => {
    entrances.forEach(animation => animation.cancel());
    drawOrbit(enabled());
    if (event.detail.trackChanged && activePage === 'home' && enabled()) {
      const spin = $('.orbital-motion').animate([
        { transform: 'rotate(14deg)', opacity: .2 }, { transform: 'rotate(0)', opacity: 1 }
      ], { duration: 820, easing: 'cubic-bezier(.2,.7,.25,1)' });
      entrances.add(spin);
      spin.onfinish = spin.oncancel = () => entrances.delete(spin);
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
  ['#metrics', '#pillar', '#service-groups'].forEach(selector => {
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
