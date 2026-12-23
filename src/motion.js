// Logo motion is a CSS timeline. JavaScript sets the brands when the service
// changes; scroll and pointer updates only touch separate decorative elements.
function setupStudioMotion() {
  const root = document.documentElement;
  const hero = $('#hero');
  const nodes = all('.orbit-node');
  const rail = $('.scroll-progress');
  const marquee = $('.capability-marquee');
  const button = $('#motion-toggle');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let systemReduced = media.matches;
  const visibleSections = new Set();
  const entrances = new Set();
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const revealSelectors = [
    '.section-heading', '.switcher', '.case-browser', '.voice-feature', '.need',
    '.savings-lab', '.calculator > *', '.service-list details', '.group-title', '.thirds article',
    '.aside-row', '#contact .columns > *', '.page-lead', '.profiles article', '.founder-header',
    '.clause', '.related a', '.footer-grid > div'
  ].join(',');
  let choice = new URLSearchParams(location.search).get('motion');
  if (!['on', 'off'].includes(choice)) {
    try { choice = localStorage.getItem('cs.motion'); } catch { choice = null; }
  }
  const enabled = () => ['on', 'off'].includes(choice) ? choice === 'on' : !systemReduced;

  const heroDepth = $('.hero-depth');
  const heroLayers = [heroDepth, $('.hero-copy'), $('.deck'), $('.scroll-cue')];
  let heroVisible = false;
  let scrollFrame = 0;
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;
  let lastHeroProgress;

  function setBrands() {
    const keys = content.tracks[track].orbit;
    nodes.forEach((node, index) => {
      const key = keys[index];
      if (node.dataset.logo === key) return;
      const brand = content.logos[key];
      node.dataset.logo = key;
      node.style.setProperty('--brand', brand.color);
      node.querySelector('.node-logo').setAttribute('href', `#logo-${key}`);
      node.querySelector('.node-name').textContent = brand.name;
    });
  }

  function updateScroll() {
    scrollFrame = 0;
    const y = Math.max(0, scrollY);
    const total = Math.max(1, root.scrollHeight - innerHeight);
    const height = heroVisible ? Math.max(1, hero.offsetHeight * .82) : 1;
    const sections = [...visibleSections].map(section => [section, section.getBoundingClientRect()]);
    const progress = heroVisible && enabled() ? clamp(y / height).toFixed(4) : '0';
    rail.style.setProperty('--page-progress', clamp(y / total).toFixed(4));
    if (lastHeroProgress !== progress) {
      heroLayers.forEach(element => element.style.setProperty('--hero-progress', progress));
      lastHeroProgress = progress;
    }
    for (const [section, rect] of sections) {
      if (!enabled()) section.style.removeProperty('--section-progress');
      else section.style.setProperty('--section-progress', clamp((innerHeight - rect.top) / (innerHeight + rect.height)).toFixed(4));
    }
  }
  function invalidate() {
    if (!scrollFrame && !document.hidden) scrollFrame = requestAnimationFrame(updateScroll);
  }
  function updatePointer() {
    if (pointerFrame || !heroVisible || !enabled()) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      const rect = hero.getBoundingClientRect();
      const x = pointerX === null ? 0 : clamp((pointerX - rect.left) / rect.width) * 2 - 1;
      const y = pointerY === null ? 0 : clamp((pointerY - rect.top) / rect.height) * 2 - 1;
      heroDepth.style.setProperty('--pointer-x', x.toFixed(3));
      heroDepth.style.setProperty('--pointer-y', y.toFixed(3));
    });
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
      element.dataset.reveal = element.matches('.calculator > :last-child') ? 'right'
        : element.matches('.calculator > :first-child, #contact .columns > :first-child') ? 'left'
        : element.matches('.voice-feature, .related a') ? 'zoom' : 'up';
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
  const readingObserver = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.toggleAttribute('data-reading', entry.isIntersecting);
  }, { rootMargin: '-5% 0px -12% 0px' });
  all('.founders-section, .clause').forEach(element => readingObserver.observe(element));

  function sync() {
    const live = enabled();
    root.dataset.motion = live ? 'on' : 'off';
    button.textContent = live ? 'Pause motion' : 'Play motion';
    button.setAttribute('aria-label', live ? 'Pause background motion' : 'Play background motion');
    button.hidden = false;
    if (!live) {
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      entrances.forEach(animation => animation.cancel());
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
  });
  media.addEventListener('change', event => {
    systemReduced = event.matches;
    sync();
  });
  document.addEventListener('studio:navigate', event => {
    entrances.forEach(animation => animation.cancel());
    if (event.detail.trackChanged) setBrands();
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
  ['#metrics', '#pillar', '#service-groups'].forEach(selector => {
    dynamicContent.observe($(selector), { childList: true });
  });
  new ResizeObserver(invalidate).observe($('#main'));
  addEventListener('scroll', invalidate, { passive: true });
  addEventListener('resize', invalidate, { passive: true });
  function tabVisibility() {
    root.toggleAttribute('data-tab-hidden', document.hidden);
    if (document.hidden) {
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(pointerFrame);
      scrollFrame = pointerFrame = 0;
    } else invalidate();
  }
  document.addEventListener('visibilitychange', tabVisibility);
  hero.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    updatePointer();
  });
  hero.addEventListener('pointerleave', () => {
    pointerX = pointerY = null;
    updatePointer();
  });
  tabVisibility();
  setBrands();
  root.classList.add('js-motion');
  mark(document);
  sync();
}
