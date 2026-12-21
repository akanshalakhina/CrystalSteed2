function setupWorkbench() {
  const form = $('#extractor');
  const target = $('#target');
  const keyword = $('#filter');
  const results = $('#records');
  const status = $('#run-status');
  const worker = $('#python');
  const runButton = form.querySelector('[type="submit"]');
  const presets = all('#presets button');
  const limit = 3;
  const labels = { contacts: 'Contacts', text: 'Structured Text', links: 'Links & URLs', pricing: 'Pricing & Tiers' };
  const kind = () => form.elements.kind.value;
  let pending;
  let records = [];
  let lastPage;

  // Explicitly labeled offline examples; a failed fetch is never called a live result.
  const samples = [
    {
      contacts: [
        ['Email', 'hn@ycombinator.com', 'Discovered on Hacker News footer contact anchor'],
        ['Intake link', 'https://www.ycombinator.com/apply', 'Discovered active intake & batch application link'],
        ['Headline', 'Hacker News - Global Tech & Engineering Network', 'Root document hero header & community index']
      ],
      text: [['Title', 'Hacker News'], ['Navigation', 'new | past | comments | ask | show | jobs | submit']],
      links: [['New', 'https://news.ycombinator.com/newest'], ['Past', 'https://news.ycombinator.com/front'], ['Jobs', 'https://news.ycombinator.com/jobs']]
    },
    {
      contacts: [['Contact', 'https://support.github.com/contact']],
      text: [['Title', 'Trending repositories on GitHub today'], ['Heading', 'Trending'], ['Heading', 'See what the GitHub community is most excited about today.']],
      links: [['Repositories', 'https://github.com/trending'], ['Developers', 'https://github.com/trending/developers'], ['Topics', 'https://github.com/topics']]
    },
    {
      contacts: [['Contact', 'https://stripe.com/contact/sales']],
      text: [['Title', 'Pricing & Fees | Stripe'], ['Plan', 'Standard'], ['Plan', 'Custom']],
      links: [['Sales', 'https://stripe.com/contact/sales'], ['Payments', 'https://stripe.com/payments'], ['Billing', 'https://stripe.com/billing']],
      pricing: [['Standard US online card transaction', '2.9% + 30¢'], ['International cards', '+1.5%'], ['Currency conversion', '+1%']]
    }
  ];

  function publicURL(value) {
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
      if (!url.hostname.includes('.') || /(^|\.)(localhost|local|internal)$/.test(url.hostname)) return null;
      if (/^[\d.]+$/.test(url.hostname)) return null;
      return url.href;
    } catch {
      return null;
    }
  }
  function presetIndex(url) {
    return presets.findIndex(button => publicURL(button.dataset.url) === url);
  }
  function filtered(rows) {
    const query = keyword.value.trim().toLowerCase();
    const seen = new Set();
    const matches = [];
    for (const [key, raw, note] of rows) {
      const value = raw.replace(/\s+/g, ' ').trim();
      if (!value || !value.toLowerCase().includes(query) || seen.has(value)) continue;
      seen.add(value);
      matches.push({ key, value, note });
      if (matches.length === limit) break;
    }
    return matches;
  }
  function extract(html, url, type) {
    // Template contents are inert. Never mount, evaluate, or load remote markup.
    const template = document.createElement('template');
    template.innerHTML = html;
    const fragment = template.content;
    fragment.querySelectorAll('style, script, iframe, noscript, svg').forEach(node => node.remove());
    const list = selector => [...fragment.querySelectorAll(selector)];
    const text = fragment.textContent;
    if (type === 'text') {
      const titles = list('title,h1,h2,h3,p,article').map(node => [node.localName, node.textContent.trim().slice(0, 260)]);
      return filtered(titles.length ? titles : text.split('\n').map(line => ['Text', line.slice(0, 260)]));
    }
    if (type === 'links') {
      const links = [];
      for (const anchor of list('a[href]')) {
        try {
          const href = new URL(anchor.getAttribute('href'), url);
          if (['https:', 'http:'].includes(href.protocol)) links.push(['Link', href.href]);
        } catch { /* Ignore broken anchors. */ }
      }
      return filtered(links);
    }
    if (type === 'pricing') {
      const prices = text.match(/(?:[$€£₹]\s?\d[\d,.]*\d|[$€£₹]\s?\d|\d+(?:\.\d+)?\s?%)/g) || [];
      return filtered(prices.map(price => ['Rate', price]));
    }
    const addresses = list('a[href^="mailto:" i]').map(node => node.getAttribute('href').slice(7).split('?')[0]);
    const emails = text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || [];
    return filtered([...addresses, ...emails].map(item => ['Email', item]));
  }

  function render(rows, label, empty = 'No matching records. Try another target or filter.') {
    records = rows;
    status.textContent = label;
    $('#result-type').textContent = `${labels[kind()]} — max ${limit} records`;
    const copyAll = $('#copy-results');
    copyAll.disabled = !records.length;
    copyAll.textContent = records.length ? `Copy Top ${records.length} Record${records.length === 1 ? '' : 's'}` : 'Copy records';
    results.replaceChildren();
    if (!rows.length) {
      const message = document.createElement('p');
      message.className = 'note';
      message.textContent = empty;
      results.append(message);
    }
    rows.forEach(({ key, value, note }, i) => {
      const row = document.createElement('div');
      row.className = 'record';
      row.innerHTML = `<span class="eyebrow">0${i + 1}</span>
        <div><strong class="micro"></strong><small></small><p></p></div>
        <button class="icon-btn" aria-label="Copy this record">${icon('duplicate')}</button>`;
      row.querySelector('strong').textContent = key;
      row.querySelector('small').textContent = note || '';
      row.querySelector('p').textContent = value;
      row.querySelector('button').addEventListener('click', () => copy(value));
      results.append(row);
    });
  }

  const selectors = {
    contacts: String.raw`links = await page.locator('a[href^="mailto:" i]').evaluate_all(
                "nodes => nodes.map(node => node.getAttribute('href').slice(7).split('?')[0])"
            )
            body = await page.inner_text("body")
            rows = links + re.findall(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", body, re.I)`,
    text: `rows = [await page.title()]
            rows += await page.locator("h1, h2, h3, p, article").all_text_contents()
            rows = [item.strip()[:260] for item in rows]`,
    links: `rows = await page.locator("a[href]").evaluate_all(
                "nodes => nodes.map(node => node.href)"
            )
            rows = [link for link in rows if link.startswith(("https://", "http://"))]`,
    pricing: String.raw`body = await page.inner_text("body")
            rows = re.findall(r"[$€£₹]\s?\d[\d,.]*\d|[$€£₹]\s?\d|\d+(?:\.\d+)?\s?%", body)`
  };
  function compile(url) {
    const type = kind();
    $('#copy-worker').disabled = $('#download-worker').disabled = !url;
    if (!url) {
      worker.textContent = 'Enter a valid public HTTP or HTTPS destination to compile the worker.';
      return;
    }
    // JSON string literals safely quote visitor input in the generated Python.
    worker.textContent = `"""CrystalSteed · ${labels[type]} · Run only on pages you have permission to access."""
import asyncio
import json
${type === 'contacts' || type === 'pricing' ? 'import re\n' : ''}from playwright.async_api import async_playwright

URL = ${JSON.stringify(url)}
KEYWORD = ${JSON.stringify(keyword.value.trim())}


async def extract_${type}():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        try:
            page = await browser.new_page()
            await page.goto(URL, wait_until="domcontentloaded", timeout=30000)
            ${selectors[type]}
            values = (" ".join(item.split()) for item in rows)
            matches = (item for item in values if item and KEYWORD.casefold() in item.casefold())
            records = list(dict.fromkeys(matches))[:${limit}]
            print(json.dumps(records, ensure_ascii=False, indent=2))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(extract_${type}())`;
  }

  function refresh() {
    pending?.abort();
    pending = null;
    runButton.disabled = false;
    target.setCustomValidity('');
    const url = publicURL(target.value);
    const index = presetIndex(url);
    presets.forEach((button, i) => setPressed(button, i === index));
    compile(url);
    if (url && lastPage?.url === url) {
      render(extract(lastPage.html, url, kind()), 'Live DOM');
    } else if (index !== -1) {
      render(filtered(samples[index][kind()] || []), 'Sample · Run for live data', 'No matching sample. Run to inspect the live page.');
    } else {
      render([], 'Ready', 'Enter a public destination and select Run.');
    }
  }

  async function loadPage(url, index, signal) {
    if (index !== -1 && location.protocol !== 'file:') {
      const response = await fetch(`/api/scrape?url=${encodeURIComponent(url)}`, { signal });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Preset unavailable');
      const { html } = await response.json();
      if (typeof html !== 'string' || !html) throw new Error('Empty response');
      return html;
    }
    // Other sites have to allow anonymous reads from this origin (CORS).
    const response = await fetch(url, { signal, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    if (!response.ok || !/^text\/(html|plain)/i.test(response.headers.get('content-type'))) throw new Error('Unreadable page');
    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    let html = '';
    while (html.length < 1000000) {
      const { done, value } = await reader.read();
      if (done) return html + decoder.decode();
      html += decoder.decode(value, { stream: true });
    }
    await reader.cancel();
    return html.slice(0, 1000000);
  }
  async function run() {
    const url = publicURL(target.value);
    if (!url) {
      target.setCustomValidity('Use an HTTP or HTTPS URL with a public domain name.');
      target.reportValidity();
      return;
    }
    const index = presetIndex(url);
    pending?.abort();
    const task = new AbortController();
    pending = task;
    const timer = setTimeout(() => task.abort(), 12000);
    runButton.disabled = true;
    render([], 'Loading…', 'Reading page…');
    try {
      const html = await loadPage(url, index, task.signal);
      if (task !== pending) return;
      lastPage = { url, html };
      render(extract(html, url, kind()), 'Live DOM');
    } catch {
      if (task !== pending) return;
      lastPage = null;
      if (index !== -1) {
        render(filtered(samples[index][kind()] || []), 'Offline sample · live read unavailable', 'No sample for this target. Try the Python worker.');
      } else {
        render([], 'Live read unavailable', 'This page could not be read from your browser. Try a page that allows cross-origin reads, or download the Python worker for a site you have permission to access.');
      }
    } finally {
      clearTimeout(timer);
      if (pending === task) {
        pending = null;
        runButton.disabled = false;
      }
    }
  }
  for (const preset of presets) {
    preset.addEventListener('click', () => {
      target.value = preset.dataset.url;
      refresh();
    });
  }
  form.addEventListener('input', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    run();
  });
  $('#copy-results').addEventListener('click', () => copy(JSON.stringify(records, null, 2)));
  $('#copy-worker').addEventListener('click', () => copy(worker.textContent));
  $('#download-worker').addEventListener('click', () => {
    const blob = new Blob([worker.textContent + '\n'], { type: 'text/x-python;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `crystalsteed_${kind()}.py`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  refresh();

  // A bounded, local command vocabulary. No shell, eval or arbitrary execution.
  const transcript = $('#transcript');
  const query = $('#query');
  const past = ['runtime.status'];
  let cursor = past.length;
  function log(text, user = false) {
    const entry = document.createElement('p');
    if (user) entry.className = 'query-line';
    entry.textContent = user ? `[QUERY] ${text}` : text;
    transcript.append(entry);
    transcript.scrollTop = transcript.scrollHeight;
  }
  const info = {
    stack: 'Runtime Core: Python AsyncIO & Distributed Queues\nData Integrity: Strict Pydantic Schema Validation\nSecurity Posture: TLS 1.3 & Isolated Secret Vaults',
    pricing: 'One-time build and monthly support models are available. Type calc to compute labor savings, payback and first-year ROI.',
    capabilities: 'Headless Extraction Engines · Deterministic State Machines · AI Worker Swarms · Webhook Infrastructure\n99.4% extraction precision · Idempotent execution · Structured tracing',
    contact: `${email} · ${linkedin}\nUse Direct Project Intake for a 24-hour partner review.`,
    about: 'CrystalSteed is a business growth practice founded by Ansh Rudra and Swetaa Dhuliya.',
    aira: 'Aira is CrystalSteed’s interactive studio concierge. Open the star button for service navigation and architecture guidance.',
    help: `Verified System Commands:
  info <topic|url> — stack, pricing, capabilities, contact, about, aira, or inspect a page
  scrape <url> — open the extraction workbench and compile a worker (max 3 records)
  calc — launch Automation Arbitrage & Savings Calculator
  mode <machine|mind|hybrid> — switch studio mode
  capabilities — inspect studio infrastructure standards & security SLAs
  contact — view communication endpoints
  runtime.status — check the local inspector
  clear — reset execution log`,
    'runtime.status': '[OK] CrystalSteed Runtime Inspector ready. Local commands available.'
  };
  function selectTool(id) {
    all('#tools button').forEach(button => {
      const selected = button.getAttribute('aria-controls') === id;
      setPressed(button, selected);
      document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
    });
  }
  all('#tools button').forEach(button => {
    button.addEventListener('click', () => selectTool(button.getAttribute('aria-controls')));
  });
  function execute(text) {
    const [command, argument = ''] = text.toLowerCase().split(/\s+/);
    const address = text.slice(command.length).trim();
    if (command === 'clear') {
      transcript.replaceChildren();
      log('Execution log cleared. Type "help" for commands.');
    } else if (command === 'mode' && Object.hasOwn(content.tracks, argument)) {
      navigate('hero', argument);
    } else if (command === 'calc') {
      navigate('roi-arbitrage');
    } else if (command === 'scrape' || (command === 'info' && publicURL(address))) {
      if (!publicURL(address)) return log('Usage: scrape https://example.com');
      selectTool('sandbox');
      target.value = address;
      if (command === 'info') form.elements.kind.value = 'text';
      keyword.value = '';
      refresh();
      run();
    } else {
      const topic = command === 'info' ? argument : command;
      log(Object.hasOwn(info, topic) ? info[topic] : 'Unknown command or topic. Type "help" for available commands.');
    }
  }
  $('#terminal').addEventListener('submit', event => {
    event.preventDefault();
    const input = query.value.trim();
    if (!input) return;
    past.push(input);
    cursor = past.length;
    query.value = '';
    log(input, true);
    execute(input);
  });
  query.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      execute('clear');
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const offset = event.key === 'ArrowUp' ? -1 : 1;
      cursor = Math.max(0, Math.min(past.length, cursor + offset));
      query.value = past[cursor] || '';
    }
  });
  log(`Type 'help' to inspect automation commands. Try: 'scrape https://news.ycombinator.com', 'info stack', 'calc', or 'capabilities'.`);
  log('runtime.status', true);
  log(info['runtime.status']);
}
