// A fixed set of read-only demo pages, not a general-purpose server-side proxy.
// Custom destinations are read in the browser if the site permits CORS.
const presets = new Set([
  'https://news.ycombinator.com/',
  'https://github.com/trending',
  'https://stripe.com/pricing'
]);

module.exports = async function scrape(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  const { url } = req.query;
  if (!presets.has(url)) return res.status(400).end();

  try {
    const page = await fetch(url, {
      headers: { Accept: 'text/html' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    if (!page.ok || !/^text\/html\b/i.test(page.headers.get('content-type'))) return res.status(502).end();
    // Bound both transfer size and the HTML passed to the inert browser parser.
    const budget = 1_000_000;
    const chunks = [];
    let received = 0;
    for await (const chunk of page.body) {
      const part = chunk.subarray(0, budget - received);
      chunks.push(part);
      received += part.length;
      if (received === budget) break;
    }
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.json({ html: Buffer.concat(chunks).toString('utf8') });
  } catch {
    return res.status(502).end();
  }
};
