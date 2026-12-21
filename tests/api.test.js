const test = require('node:test');
const assert = require('node:assert/strict');
const advisory = require('../api/advisory');
const scrape = require('../api/scrape');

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

const originalReceiver = process.env.ADVISORY_WEBHOOK_URL;
test.afterEach(() => {
  if (originalReceiver === undefined) delete process.env.ADVISORY_WEBHOOK_URL;
  else process.env.ADVISORY_WEBHOOK_URL = originalReceiver;
});

test('unconfigured or invalid briefs never leave the handler', async t => {
  const request = t.mock.method(global, 'fetch', () => assert.fail('Unexpected fetch'));
  delete process.env.ADVISORY_WEBHOOK_URL;
  assert.equal((await call(advisory, 'GET', {})).code, 405);
  assert.equal((await call(advisory, 'POST', { body: payload })).code, 503);
  process.env.ADVISORY_WEBHOOK_URL = 'https://receiver.example/';
  for (const invalid of [{ trapField: 'bot' }, { contact: 'not an email' }, { projectBrief: 'short' }]) {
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

test('only preset pages are fetched; response size, type and redirects are bounded', async t => {
  const request = t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://news.ycombinator.com/');
    assert.equal(options.redirect, 'error');
    return new Response('x'.repeat(1_100_000), { headers: { 'Content-Type': 'text/html' } });
  });
  const preset = { query: { url: 'https://news.ycombinator.com/' } };
  const other = { query: { url: 'https://unlisted.example/' } };
  assert.equal((await call(scrape, 'POST', preset)).code, 405);
  assert.equal((await call(scrape, 'GET', other)).code, 400);
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await call(scrape, 'GET', preset)).result.html.length, 1_000_000);
  request.mock.mockImplementation(async () => Response.json({}));
  assert.equal((await call(scrape, 'GET', preset)).code, 502);
});
