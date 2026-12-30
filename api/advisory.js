// Enquiries are emailed through Resend when RESEND_API_KEY is set, and otherwise
// posted to ADVISORY_WEBHOOK_URL. Both are set by the deployment owner, never by
// the visitor.
const { createHash, randomUUID } = require('node:crypto');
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

// The webhook must answer CrystalSteed's { success: true }, not just any 2xx.
const webhook = url => ({
  request: lead => [url, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plainText(lead)) }],
  accepted: answer => answer?.success === true
});

// Only a plain address may be replied to; Resend refuses the whole email otherwise.
const plainAddress = /^[\w.!#$%&'*+/=?^`{|}~-]+@[a-z\d-]+(\.[a-z\d-]+)+$/i;
const resend = apiKey => ({
  // The same enquiry always makes the same email and key, so Resend also sends a retry only once.
  request: (lead, id) => ['https://api.resend.com/emails', {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'User-Agent': 'crystalsteed-website/1.0',
      'Idempotency-Key': createHash('sha256').update(`${id}\n${JSON.stringify(lead)}`).digest('hex')
    },
    body: JSON.stringify({
      from: process.env.ENQUIRY_FROM || 'CrystalSteed website <enquiries@crystalsteed.in>',
      to: [process.env.ENQUIRY_TO || 'contact@crystalsteed.in'],
      ...(plainAddress.test(lead.contact) ? { reply_to: lead.contact } : {}),
      subject: `New enquiry: ${lead.name} (${lead.serviceScope})`,
      text: [
        `Name or business: ${lead.name}`,
        `Contact: ${lead.contact}`,
        `Service: ${lead.serviceScope}`,
        '',
        lead.projectBrief,
        '',
        '--',
        'Sent from the enquiry form on the CrystalSteed website. Take care with links from people you do not know.'
      ].join('\n')
    })
  }],
  accepted: answer => typeof answer?.id === 'string'
});

function chosenReceiver() {
  const { RESEND_API_KEY: key, ADVISORY_WEBHOOK_URL: url } = process.env;
  if (key?.trim()) return resend(key.trim());
  return url?.startsWith('https://') ? webhook(url) : null;
}

// The receiver's status is logged, because a refused key or an unverified domain
// shows there. Its address, its answer and the enquiry itself never are.
async function deliver(receiver, lead, id) {
  let response;
  try {
    const [url, options] = receiver.request(lead, id);
    response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), ...options });
    if (response.status >= 500) throw new Error('Receiver failed.');
  } catch {
    receiverBreaker.failed();
    return { sent: false, status: response?.status ?? 0 };
  }
  receiverBreaker.succeeded();
  let sent = false;
  try { sent = response.ok && receiver.accepted(await response.json()); } catch { /* Not the agreed answer. */ }
  return { sent, status: response.status };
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

  const receiver = chosenReceiver();
  if (!receiver) return [503, 'not_configured'];
  if (receiverBreaker.open) return [503, 'receiver_resting'];

  // The browser keeps one key per enquiry, so a second click or a retry is not
  // delivered again. The key only counts together with the same enquiry.
  const given = req.headers['idempotency-key'];
  const id = /^[\w-]{16,64}$/.test(given ?? '') ? given : null;
  const once = id ? await claim(`${id}\n${JSON.stringify(lead)}`) : null;
  if (once?.state === 'done') return [200, 'repeated'];
  if (once?.state === 'pending') return [409, 'in_progress'];

  if (!await withinLimit('contact', lead.contact.toLowerCase(), limits.contact)) {
    await once?.release();
    res.setHeader('Retry-After', String(limits.contact.seconds));
    return [429, 'contact_limit'];
  }
  const { sent, status } = await deliver(receiver, lead, id ?? randomUUID());
  if (!sent) {
    await once?.release();
    return [502, 'not_accepted', { receiverStatus: status }];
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
  let details;
  try {
    [code, outcome, details] = await handle(req, res);
  } catch {
    [code, outcome] = [500, 'unexpected'];
  }
  log(code >= 500 ? 'error' : code >= 400 ? 'warn' : 'info', 'advisory', { requestId, code, outcome, ...details, ms: Date.now() - started });
  return res.status(code).json({ success: code === 200 });
};
