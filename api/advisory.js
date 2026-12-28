// The receiver is set by the deployment owner, never by the visitor. Accept
// CrystalSteed's existing { success: true } response contract, not generic 2xx.
const { randomUUID } = require('node:crypto');
const { Breaker, addressOf, claim, fromThisSite, log, withinLimit } = require('../server/guard');

const maxBytes = 16 * 1024;
const limits = {
  address: { limit: 10, seconds: 600 },
  contact: { limit: 5, seconds: 3600 }
};
const longest = { name: 100, contact: 200, serviceScope: 100, projectBrief: 2000, activeMode: 10 };
const receiverBreaker = new Breaker();

// The enquiry, or null when it is not one. Lengths are checked before any
// pattern runs, so a long value cannot keep the server busy.
function readLead(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.trapField) return null;
  const lead = {};
  for (const [key, limit] of Object.entries(longest)) {
    const value = Object.hasOwn(body, key) ? body[key] : undefined;
    if (typeof value !== 'string' || value.length > limit + 100) return null;
    lead[key] = value.trim();
    if (lead[key].length > limit) return null;
  }
  // A line break in a one-line field could add headers to an email.
  if ([lead.name, lead.contact, lead.serviceScope].some(value => /[\p{Cc}\u2028\u2029]/u.test(value))) return null;
  // Drop invisible control and text-direction characters from the message.
  lead.projectBrief = lead.projectBrief.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]|[\u202a-\u202e\u2066-\u2069]/gu, '');
  const validContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.contact)
    || /^(https?:\/\/)?([a-z]+\.)?linkedin\.com\/(in|company)\/\S+$/i.test(lead.contact);
  if (!validContact || lead.name.length < 2 || lead.projectBrief.length < 10 || !lead.serviceScope ||
      !['machine', 'mind'].includes(lead.activeMode)) return null;
  return { ...lead, trapField: '' };
}

// Enquiries often end up in a spreadsheet, where these would start a formula.
const plainText = lead => Object.fromEntries(Object.entries(lead).map(([key, value]) =>
  [key, /^[=+\-@]/.test(value) ? `'${value}` : value]));

async function deliver(receiver, lead) {
  let response;
  try {
    response = await fetch(receiver, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plainText(lead)),
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    if (response.status >= 500) throw new Error('Receiver failed.');
  } catch {
    // Do not expose the endpoint, its responses, or any personal information.
    receiverBreaker.failed();
    return false;
  }
  receiverBreaker.succeeded();
  try { return response.ok && (await response.json()).success === true; } catch { return false; }
}

async function handle(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return [405, 'method'];
  }
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return [415, 'content_type'];
  if (!fromThisSite(req)) return [403, 'other_site'];
  if (Number(req.headers['content-length']) > maxBytes) return [413, 'too_large'];
  if (!await withinLimit('address', addressOf(req), limits.address)) {
    res.setHeader('Retry-After', String(limits.address.seconds));
    return [429, 'address_limit'];
  }

  let body;
  try { ({ body } = req); } catch { /* Reading a broken JSON body throws. */ }
  const lead = readLead(body);
  if (!lead) return [400, 'invalid'];

  const receiver = process.env.ADVISORY_WEBHOOK_URL;
  if (!receiver?.startsWith('https://')) return [503, 'not_configured'];
  if (receiverBreaker.open) return [503, 'receiver_resting'];

  // The browser keeps one key per enquiry, so a second click or a retry is not
  // delivered again. The key only counts together with the same enquiry.
  const id = req.headers['idempotency-key'];
  const once = /^[\w-]{16,64}$/.test(id ?? '') ? await claim(`${id}\n${JSON.stringify(lead)}`) : null;
  if (once?.state === 'done') return [200, 'repeated'];
  if (once?.state === 'pending') return [409, 'in_progress'];

  if (!await withinLimit('contact', lead.contact.toLowerCase(), limits.contact)) {
    await once?.release();
    res.setHeader('Retry-After', String(limits.contact.seconds));
    return [429, 'contact_limit'];
  }
  if (!await deliver(receiver, lead)) {
    await once?.release();
    return [502, 'not_accepted'];
  }
  await once?.finish();
  return [200, 'delivered'];
}

module.exports = async function advisory(req, res) {
  const started = Date.now();
  const requestId = randomUUID();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Request-Id', requestId);
  let code;
  let outcome;
  try {
    [code, outcome] = await handle(req, res);
  } catch {
    [code, outcome] = [500, 'unexpected'];
  }
  log(code >= 500 ? 'error' : code >= 400 ? 'warn' : 'info', 'advisory', { requestId, code, outcome, ms: Date.now() - started });
  return res.status(code).json({ success: code === 200 });
};
