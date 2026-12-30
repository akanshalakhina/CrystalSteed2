// Logo motion is a CSS timeline; scroll and pointer updates only touch separate
// decorative elements. mount() starts again for each page shown, because the
// header, footer and this script stay in place while the page between them changes.
function setupStudioMotion() {
  const root = document.documentElement;
  const rail = $('.scroll-progress');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(hover: none)');
  const visibleSections = new Set();
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const revealSelectors = [
    '.section-heading', '.switcher', '.case-browser', '.voice-feature', '.need',
    '.savings-lab', '.calculator > *', '.service-list details', '.group-title', '.thirds article',
    '.aside-row', '#contact .columns > *', '.page-lead', '.profiles article', '.founder-header',
    '.clause', '.mascot-card', '.practice-steps > li', '.related a', '.footer-grid > div',
    '.service-card', '.included article', '.service-links', '.entry-list article', '.subscribe',
    '.doorway', '.closing .wrap > *'
  ].join(',');
  let systemReduced = media.matches;
  const enabled = () => !systemReduced;

  let hero;
  let heroDepth;
  let heroLayers = [];
  let marquee;
  let heroVisible = false;
  let scrollFrame = 0;
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;
  let lastHeroProgress;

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
  // Reaching far above the screen, so parts skipped by a fast scroll are shown too.
  }, { rootMargin: '100000px 0px -7% 0px', threshold: .025 });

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

  // Touch screens cannot hover, so a photograph takes its colour while it
  // passes through the middle of the screen.
  const photoObserver = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('is-lit', entry.isIntersecting);
  }, { rootMargin: '-28% 0px -28% 0px' });

  function mark(region, shownAlready = false) {
    const orders = new Map();
    for (const element of region.querySelectorAll(revealSelectors)) {
      const order = orders.get(element.parentElement) || 0;
      orders.set(element.parentElement, order + 1);
      if (element.dataset.reveal) continue;
      element.dataset.reveal = element.matches('.calculator > :last-child') ? 'right'
        : element.matches('.calculator > :first-child, #contact .columns > :first-child') ? 'left'
        : element.matches('.voice-feature, .related a') ? 'zoom' : 'up';
      element.style.setProperty('--reveal-order', Math.min(order, 5));
      if (shownAlready && element.getBoundingClientRect().top < innerHeight) element.classList.add('is-visible');
      else if (enabled()) revealObserver.observe(element);
    }
    region.querySelectorAll('.metric strong, .highlights dt').forEach(element => {
      if (element.dataset.counter) return;
      element.dataset.counter = 'ready';
      counterObserver.observe(element);
    });
    if (touch.matches) region.querySelectorAll('.bw-photo').forEach(photo => photoObserver.observe(photo));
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
  const readingObserver = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.toggleAttribute('data-reading', entry.isIntersecting);
  }, { rootMargin: '-5% 0px -12% 0px' });
  const dynamicContent = new MutationObserver(records => {
    new Set(records.map(record => record.target)).forEach(region => mark(region));
    invalidate();
  });

  function sync() {
    const live = enabled();
    root.dataset.motion = live ? 'on' : 'off';
    if (!live) {
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
    } else {
      all('[data-reveal]:not(.is-visible)').forEach(element => revealObserver.observe(element));
    }
    invalidate();
  }
  media.addEventListener('change', event => {
    systemReduced = event.matches;
    sync();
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
  tabVisibility();

  // Watch the page that is now between the header and the footer.
  function mount({ shownAlready = false } = {}) {
    for (const observer of [revealObserver, counterObserver, photoObserver, sectionObserver, readingObserver, dynamicContent]) observer.disconnect();
    visibleSections.clear();
    heroVisible = false;
    lastHeroProgress = undefined;
    hero = $('#hero');
    heroDepth = $('.hero-depth');
    marquee = $('.capability-marquee');
    heroLayers = [heroDepth, $('.hero-copy'), $('.deck'), $('.scroll-cue')].filter(Boolean);
    hero?.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      updatePointer();
    });
    hero?.addEventListener('pointerleave', () => {
      pointerX = pointerY = null;
      updatePointer();
    });
    [hero, marquee, ...all('.chapter')].filter(Boolean).forEach(element => sectionObserver.observe(element));
    all('.founders-section, .clause').forEach(element => readingObserver.observe(element));
    all('#pillar').forEach(element => dynamicContent.observe(element, { childList: true }));
    root.classList.add('js-motion');
    mark(document, shownAlready);
    sync();
  }
  return { mount };
}
