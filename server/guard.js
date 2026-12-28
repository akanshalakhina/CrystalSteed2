// Protection shared by the site's server functions: counters for rate limits,
// run-once keys, a circuit breaker and structured logs.
//
// Counters live in Redis when it is configured, so every copy of the function
// shares them. Without Redis, or while it is failing, each copy counts alone.
const { createHmac, randomBytes } = require('node:crypto');

const redisSettings = () => ({
  url: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
});

// JSON lines only. Callers pass codes and durations, never visitor details.
function log(level, event, details = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, event, ...details }));
}

// After several failures in a row, stop calling a service for a while.
class Breaker {
  constructor({ failures = 5, restMs = 30_000 } = {}) {
    Object.assign(this, { limit: failures, restMs, failures: 0, openUntil: 0 });
  }
  get open() { return Date.now() < this.openUntil; }
  succeeded() { this.failures = 0; }
  failed() {
    this.failures += 1;
    if (this.failures >= this.limit) this.openUntil = Date.now() + this.restMs;
  }
}

const redisBreaker = new Breaker({ failures: 3 });
async function redis(commands) {
  const { url, token } = redisSettings();
  if (!url?.startsWith('https://') || !token || redisBreaker.open) return null;
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      redirect: 'error',
      signal: AbortSignal.timeout(1000)
    });
    const results = await response.json();
    if (!response.ok || !Array.isArray(results) || results.some(item => item.error)) throw new Error('Redis refused.');
    redisBreaker.succeeded();
    return results.map(item => item.result);
  } catch {
    redisBreaker.failed();
    log('warn', 'redis_unavailable');
    return null;
  }
}

// The stand-in for Redis. Its size is capped, so a flood cannot fill the memory.
const memory = new Map();
const maxEntries = 10_000;
function recall(key) {
  const entry = memory.get(key);
  if (entry && entry.expires > Date.now()) return entry;
  memory.delete(key);
}
function remember(key, value, seconds) {
  if (memory.size >= maxEntries) {
    for (const [name, entry] of memory) if (entry.expires <= Date.now()) memory.delete(name);
    while (memory.size >= maxEntries) memory.delete(memory.keys().next().value);
  }
  memory.set(key, { value, expires: Date.now() + seconds * 1000 });
}

// Addresses and contacts are only ever stored in this scrambled form.
const localSecret = randomBytes(32);
const scramble = value => createHmac('sha256', redisSettings().token || localSecret).update(value).digest('base64url');

async function withinLimit(name, visitor, { limit, seconds }) {
  const key = `cs:limit:${name}:${scramble(visitor)}`;
  const shared = await redis([['INCR', key], ['EXPIRE', key, seconds, 'NX']]);
  if (shared) return shared[0] <= limit;
  const entry = recall(key);
  if (entry) entry.value += 1;
  else remember(key, 1, seconds);
  return (entry?.value ?? 1) <= limit;
}

// Claim a key before doing something that must happen once. The answer is
// 'new', 'pending' (still running elsewhere) or 'done'.
async function claim(name) {
  const key = `cs:once:${scramble(name)}`;
  const shared = await redis([['SET', key, 'pending', 'NX', 'EX', 30], ['GET', key]]);
  let state;
  if (shared) state = shared[0] === 'OK' ? 'new' : shared[1] ?? 'pending';
  else {
    state = recall(key)?.value ?? 'new';
    if (state === 'new') remember(key, 'pending', 30);
  }
  return {
    state,
    async finish() {
      remember(key, 'done', 86_400);
      await redis([['SET', key, 'done', 'EX', 86_400]]);
    },
    async release() {
      memory.delete(key);
      await redis([['DEL', key]]);
    }
  };
}

// Vercel sets these headers itself and overwrites whatever a visitor sends. One
// IPv6 connection owns a whole /64, so that is counted as one visitor.
function addressOf(req) {
  const address = String(req.headers['x-real-ip'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim().toLowerCase();
  if (!address.includes(':') || address.includes('.')) return address.replace(/^::ffff:/, '');
  const [start, end] = address.split('::');
  const groups = start ? start.split(':') : [];
  if (end !== undefined) {
    const tail = end ? end.split(':') : [];
    while (groups.length + tail.length < 8) groups.push('0');
    groups.push(...tail);
  }
  return groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':');
}

// Browsers say which site a request comes from. Only our own pages may post.
function fromThisSite(req) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin') return false;
  const { origin } = req.headers;
  if (origin === undefined) return true; // Not a browser; the other limits apply.
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

module.exports = { Breaker, addressOf, claim, fromThisSite, log, withinLimit };
