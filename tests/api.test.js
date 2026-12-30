const test = require('node:test');
const assert = require('node:assert/strict');
const advisory = require('../api/advisory');

async function call(handler, method, data) {
  const res = {
    code: 200,
    setHeader() {},
    status(code) { this.code = code; return this; },
    end() {},
    json(payload) { this.result = payload; }
  };
  await handler({ method, headers: { 'content-type': 'application/json' }, ...data }, res);
  return res;
}

const payload = {
  name: 'Example Tester',
  contact: 'test@example.com',
  serviceScope: 'Automation Services',
  projectBrief: 'This is a simulated test.',
  activeMode: 'machine',
  trapField: ''
};

delete process.env.RESEND_API_KEY;
const originalReceiver = process.env.ADVISORY_WEBHOOK_URL;
test.afterEach(() => {
  for (const name of ['RESEND_API_KEY', 'ENQUIRY_FROM', 'ENQUIRY_TO']) delete process.env[name];
  if (originalReceiver === undefined) delete process.env.ADVISORY_WEBHOOK_URL;
  else process.env.ADVISORY_WEBHOOK_URL = originalReceiver;
});

test('unconfigured or invalid briefs never leave the handler', async t => {
  const request = t.mock.method(global, 'fetch', () => assert.fail('Unexpected fetch'));
  delete process.env.ADVISORY_WEBHOOK_URL;
  assert.equal((await call(advisory, 'GET', {})).code, 405);
  assert.equal((await call(advisory, 'POST', { body: payload })).code, 503);
  process.env.ADVISORY_WEBHOOK_URL = 'https://receiver.example/';
  for (const invalid of [{ trapField: 'bot' }, { contact: 'not an email' }, { projectBrief: 'short' }, { activeMode: 'hybrid' }]) {
    const body = { ...payload, ...invalid };
    assert.equal((await call(advisory, 'POST', { body })).code, 400);
  }
  assert.equal(request.mock.callCount(), 0);
});

test('a brief only succeeds with a positive acknowledgment from the configured receiver', async t => {
  process.env.ADVISORY_WEBHOOK_URL = 'https://receiver.example/';
  let success = true;
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://receiver.example/');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), payload);
    return Response.json({ success });
  });
  const data = { body: { ...payload, extra: 'ignored' } };
  assert.equal((await call(advisory, 'POST', data)).result.success, true);
  success = false;
  assert.equal((await call(advisory, 'POST', data)).code, 502);
});

// A fresh copy of the function, as if it had just started.
function fresh() {
  for (const path of ['../api/advisory', '../server/guard']) delete require.cache[require.resolve(path)];
  process.env.ADVISORY_WEBHOOK_URL = 'https://receiver.example/';
  return require('../api/advisory');
}
const send = (handler, body = {}, headers = {}) =>
  call(handler, 'POST', { body: { ...payload, ...body }, headers: { 'content-type': 'application/json', ...headers } });

test('a very long contact is refused at once', async t => {
  const request = t.mock.method(global, 'fetch', () => assert.fail('Unexpected fetch'));
  const started = Date.now();
  assert.equal((await send(fresh(), { contact: `a@${'.'.repeat(500000)}@` })).code, 400);
  assert.ok(Date.now() - started < 1000);
  assert.equal(request.mock.callCount(), 0);
});

test('one address, or one contact, can only send so many enquiries', async t => {
  t.mock.method(global, 'fetch', async () => Response.json({ success: true }));
  const handler = fresh();
  for (let i = 0; i < 10; i++) assert.equal((await send(handler, { contact: `t${i}@example.com` }, { 'x-real-ip': '2001:db8::1' })).code, 200);
  assert.equal((await send(handler, { contact: 'new@example.com' }, { 'x-real-ip': '2001:db8:0:0:9::2' })).code, 429);
  assert.equal((await send(handler, { contact: 'new@example.com' }, { 'x-real-ip': '2001:db8:0:1::1' })).code, 200);
  for (let i = 0; i < 5; i++) assert.equal((await send(handler, {}, { 'x-real-ip': `192.0.2.${i}` })).code, 200);
  assert.equal((await send(handler, { contact: 'TEST@example.com' }, { 'x-real-ip': '192.0.2.99' })).code, 429);
});

test('a repeated enquiry is delivered once, and a failed one can be sent again', async t => {
  let success = false;
  const request = t.mock.method(global, 'fetch', async () => Response.json({ success }));
  const handler = fresh();
  const key = { 'idempotency-key': '3f0a4c7e-6a0b-4f6e-9a55-0d6f6c1b2a10' };
  assert.equal((await send(handler, {}, key)).code, 502);
  success = true;
  const together = await Promise.all([send(handler, {}, key), send(handler, {}, key)]);
  assert.deepEqual(together.map(res => res.code).sort(), [200, 409]);
  assert.equal((await send(handler, {}, key)).code, 200);
  assert.equal(request.mock.callCount(), 2);
  assert.equal((await send(handler, { projectBrief: 'A different message.' }, key)).code, 200);
  assert.equal(request.mock.callCount(), 3);
});

test('a failing receiver is left alone for a while', async t => {
  const request = t.mock.method(global, 'fetch', async () => { throw new Error('down'); });
  const handler = fresh();
  for (let i = 0; i < 5; i++) assert.equal((await send(handler, { contact: `t${i}@example.com` })).code, 502);
  assert.equal((await send(handler)).code, 503);
  assert.equal(request.mock.callCount(), 5);
});

test('with Redis every copy shares the counts, and enquiries still arrive when it fails', async t => {
  t.after(() => { delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; });
  process.env.KV_REST_API_URL = 'https://redis.example';
  process.env.KV_REST_API_TOKEN = 'test-token';
  const store = new Map();
  let working = true;
  t.mock.method(global, 'fetch', async (url, { body }) => {
    if (url === 'https://receiver.example/') return Response.json({ success: true });
    assert.equal(url, 'https://redis.example/pipeline');
    assert.doesNotMatch(body, /test@example|192\.0\.2/);
    if (!working) throw new Error('down');
    return Response.json(JSON.parse(body).map(([command, key, value, ...rest]) => {
      if (command === 'INCR') store.set(key, (store.get(key) ?? 0) + 1);
      if (command === 'DEL') store.delete(key);
      if (command === 'SET') {
        if (rest.includes('NX') && store.has(key)) return { result: null };
        store.set(key, value);
        return { result: 'OK' };
      }
      return { result: store.get(key) ?? null };
    }));
  });
  const headers = { 'x-real-ip': '192.0.2.1' };
  for (let i = 0; i < 10; i++) assert.equal((await send(fresh(), { contact: `t${i}@example.com` }, headers)).code, 200);
  assert.equal((await send(fresh(), {}, headers)).code, 429);
  working = false;
  assert.equal((await send(fresh(), {}, headers)).code, 200);
});

test('with a Resend key an enquiry becomes one email that can be replied to', async t => {
  const handler = fresh();
  process.env.RESEND_API_KEY = 'test-key';
  const emails = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    assert.ok(options.headers['User-Agent']);
    assert.doesNotMatch(options.body, /test-key/);
    emails.push({ key: options.headers['Idempotency-Key'], ...JSON.parse(options.body) });
    return Response.json({ id: '49a3999c-0ce1-4ea6-ab68-afcd6dc2e794' });
  });
  const key = { 'idempotency-key': '3f0a4c7e-6a0b-4f6e-9a55-0d6f6c1b2a10' };
  assert.equal((await send(handler, {}, key)).code, 200);
  assert.equal((await send(handler, {}, key)).code, 200);
  assert.equal(emails.length, 1);
  const [email] = emails;
  assert.deepEqual(email.to, ['contact@crystalsteed.in']);
  assert.match(email.from, /@crystalsteed\.in>$/);
  assert.equal(email.reply_to, payload.contact);
  assert.match(email.key, /^[\da-f]{64}$/);
  assert.equal(email.html, undefined);
  for (const value of [payload.name, payload.contact, payload.serviceScope, payload.projectBrief]) assert.ok(email.text.includes(value));

  // Another copy of the function makes the same email and key, so Resend can spot the repeat.
  const again = fresh();
  assert.equal((await send(again, {}, key)).code, 200);
  assert.deepEqual(emails[1], email);

  process.env.ENQUIRY_TO = 'sales@example.com';
  for (const contact of ['https://www.linkedin.com/in/example', 'a,b@example.com', '<x>@example.com']) {
    assert.equal((await send(handler, { contact })).code, 200);
    assert.equal(emails.at(-1).reply_to, undefined);
    assert.deepEqual(emails.at(-1).to, ['sales@example.com']);
  }
  const sent = emails.length;
  assert.equal((await send(handler, { name: 'Bad\r\nBcc: x@example.com' })).code, 400);
  assert.equal(emails.length, sent);
});

test('an email Resend refuses is reported as not sent, and only its status is logged', async t => {
  const handler = fresh();
  process.env.RESEND_API_KEY = 'test-key';
  const lines = [];
  t.mock.method(console, 'log', line => lines.push(line));
  let answer = () => Response.json({ message: 'The domain is not verified for test@example.com' }, { status: 403 });
  t.mock.method(global, 'fetch', async () => answer());
  assert.equal((await send(handler)).code, 502);
  assert.equal(JSON.parse(lines.at(-1)).receiverStatus, 403);
  answer = () => Response.json({});
  assert.equal((await send(handler)).code, 502);
  assert.doesNotMatch(lines.join('\n'), /test-key|test@example|not verified|Example Tester/);
});
