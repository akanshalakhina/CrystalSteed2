// One preference for the illustration, section choreography and native controls.
// Read before paint. A preview URL takes precedence without changing saved settings.
(() => {
  'use strict';
  const root = document.documentElement;
  const dark = root.hasAttribute('data-theme');
  const keys = dark ? ['cs.motion', 'cs.scroll.night'] : ['cs-motion', 'cs.scroll.blue'];
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const preview = new URLSearchParams(location.search).get('motion');
  let override = ['full', 'off'].includes(preview) ? preview : null;
  if (!override) {
    try {
      const saved = keys.map(key => localStorage.getItem(key));
      if (saved.includes('off')) override = 'off';
      else if (saved.includes('on')) override = 'full';
    } catch (_) { /* Storage isn't required, even for an offline preview. */ }
  }
  function apply() {
    const mode = override || (system.matches ? 'gentle' : 'full');
    if (mode === root.dataset.motionMode) return;
    const initialized = !!root.dataset.motionMode;
    root.dataset.motionMode = mode;
    root.dataset.motion = mode === 'off' ? 'off' : 'on';
    if (!dark) root.classList.toggle('still', mode !== 'full');
    if (initialized) document.dispatchEvent(new Event('cs-motion-change'));
  }
  function toggle() {
    override = root.dataset.motionMode === 'full' ? 'off' : 'full';
    // A deliberate pause wins even after a preview link is reloaded.
    const url = new URL(location.href);
    if (url.searchParams.has('motion')) {
      url.searchParams.delete('motion');
      try { history.replaceState(history.state, '', url); } catch (_) {}
    }
    apply();
    try {
      for (const key of keys) localStorage.setItem(key, root.dataset.motion);
    } catch (_) {}
  }
  window.CSPlayback = {
    get full() { return root.dataset.motionMode === 'full'; },
    toggle
  };
  apply();
  system.addEventListener?.('change', apply);
})();
