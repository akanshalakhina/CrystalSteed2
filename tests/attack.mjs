// Attacks a local copy of the site and says which attacks get through.
// It starts its own server and never touches the live site.
// Usage: node attack.mjs [site folder]
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv[2] ?? join(here, '..'));
const good = { name: 'Local Test', contact: 'test@example.com', serviceScope: 'Automation Services', projectBrief: 'This is a simulated test.', activeMode: 'machine', trapField: '' };

// Each attack gets a fresh server, so they can run at the same time.
async function withServer(run) {
  const child = spawn(process.execPath, [join(here, 'local-server.mjs'), root], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stderr.on('data', chunk => { output += chunk; });
  const port = await new Promise((found, failed) => {
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/^http:\/\/localhost:(\d+)/m);
      if (match) found(Number(match[1]));
    });
    child.on('exit', () => failed(new Error(output)));
  });
  let turn = 1;
  const call = (path, { method = 'GET', headers = {}, body, from = '127.0.0.1', timeout = 5000 } = {}) => new Promise((done, failed) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers, localAddress: from, timeout }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; }).on('end', () => done({ code: res.statusCode, headers: res.headers, text }));
    });
    req.on('timeout', () => { req.destroy(); done({ code: 'TIMEOUT', headers: {}, text: '' }); });
    req.on('error', error => req.destroyed && error.code === 'ECONNRESET' ? done({ code: 'RESET', headers: {}, text: '' }) : failed(error));
    req.end(body);
  });
  // Every post comes from another loopback address unless the attack says otherwise.
  const post = (data, { headers, ...options } = {}) => call('/api/advisory', {
    method: 'POST', from: `127.0.0.${++turn}`, body: typeof data === 'string' ? data : JSON.stringify(data),
    headers: { 'Content-Type': 'application/json', ...headers }, ...options
  });
  const control = mode => call(`/__test${mode ? `?receiver=${mode}` : ''}`).then(res => JSON.parse(res.text).received);
  try { return await run({ call, post, control, port, log: () => output }); } finally { child.kill(); }
}

// Each returns true when the attack is stopped, and a short note.
const attacks = {
  'One long email address freezes the server (ReDoS)': async ({ post }) => {
    const started = Date.now();
    const { code } = await post({ ...good, contact: `a@${'.'.repeat(120000)}@` }, { timeout: 6000 });
    return [code !== 'TIMEOUT' && Date.now() - started < 1000, `${code} after ${Date.now() - started} ms`];
  },
  'Flood of enquiries from one address': async ({ post, control }) => {
    const codes = [];
    for (let i = 0; i < 60; i++) codes.push((await post({ ...good, contact: `t${i}@example.com` }, { from: '127.0.0.9' })).code);
    return [codes.includes(429), `${(await control()).length} of 60 delivered`];
  },
  'Flood with a forged X-Forwarded-For': async ({ post, control }) => {
    for (let i = 0; i < 60; i++) await post({ ...good, contact: `t${i}@example.com` }, { from: '127.0.0.9', headers: { 'X-Forwarded-For': `10.0.0.${i}`, 'X-Real-IP': `10.0.0.${i}` } });
    const count = (await control()).length;
    return [count < 60, `${count} of 60 delivered`];
  },
  'Flood for one contact from many addresses': async ({ post, control }) => {
    for (let i = 0; i < 40; i++) await post({ ...good, projectBrief: `Simulated message ${i}` });
    const count = (await control()).length;
    return [count < 40, `${count} of 40 delivered`];
  },
  'Same enquiry sent twice at once': async ({ post, control }) => {
    await control('slow');
    const headers = { 'Idempotency-Key': '3f0a4c7e-6a0b-4f6e-9a55-0d6f6c1b2a10' };
    await Promise.all([post(good, { headers }), post(good, { headers })]);
    await post(good, { headers });
    const count = (await control()).length;
    return [count === 1, `delivered ${count} times`];
  },
  'Line breaks in the name (email header injection)': async ({ post, control }) => {
    const { code } = await post({ ...good, name: 'Eve\r\nBcc: victim@example.com' });
    return [(await control()).length === 0, `answered ${code}`];
  },
  'Spreadsheet formula in the enquiry': async ({ post, control }) => {
    await post({ ...good, name: '=HYPERLINK("https://evil.example","Open")' });
    const lead = (await control())[0];
    return [!lead || !/^[=+\-@]/.test(lead.name), lead ? `receiver gets: ${lead.name.slice(0, 14)}…` : 'refused'];
  },
  'Post from another website (CSRF)': async ({ post, control, port }) => {
    const codes = [];
    for (const headers of [{ 'Sec-Fetch-Site': 'cross-site' }, { Origin: 'https://evil.example' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'same-site', Origin: `http://evil.localhost:${port}` }]) codes.push((await post(good, { headers })).code);
    return [(await control()).length === 0, codes.join(', ')];
  },
  'Oversized request (1 MB)': async ({ post }) => {
    const { code } = await post({ ...good, extra: 'x'.repeat(1024 * 1024) });
    return [code === 413, `answered ${code}`];
  },
  'Broken JSON and wrong types': async ({ post, control }) => {
    const codes = [];
    for (const body of ['{', 'null', '[]', '"text"', '{"name":{"$gt":""}}', '{"__proto__":{"contact":"a@b.co"}}']) codes.push((await post(body)).code);
    return [codes.every(code => code === 400) && (await control()).length === 0, codes.join(', ')];
  },
  'Other methods and form posts': async ({ call, post }) => {
    const codes = [];
    for (const method of ['GET', 'PUT', 'DELETE', 'TRACE']) codes.push((await call('/api/advisory', { method })).code);
    codes.push((await post('name=x', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).code);
    return [codes.every(code => code === 405 || code === 415), codes.join(', ')];
  },
  'Failing receiver is called again and again': async ({ post, control }) => {
    await control('down');
    const answers = [];
    for (let i = 0; i < 20; i++) answers.push(await post({ ...good, contact: `t${i}@example.com` }));
    const count = (await control()).length;
    return [count < 20, `${count} of 20 calls reached it`];
  },
  'Errors or logs reveal secrets or personal data': async ({ post, control, log }) => {
    await control('down');
    const { text, headers } = await post(good);
    await new Promise(done => setTimeout(done, 100));
    return [!/receiver\.example|stack|Error:/i.test(text + JSON.stringify(headers)) && !/test@example|Local Test|simulated|receiver\.example/.test(log()), 'checked the answer and the log'];
  },
  'Reading files outside the site': async ({ call }) => {
    const codes = [];
    for (const path of ['/../vercel.json', '/..%2f..%2fapi/advisory.js', '/%2e%2e/build.mjs', '/.env', '/.git/config', '/src/studio.json']) codes.push((await call(path)).code);
    return [codes.every(code => code === 404), codes.join(', ')];
  },
  'Site shown inside another site (clickjacking)': async ({ call }) => {
    const { headers } = await call('/contact');
    return [headers['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(headers['content-security-policy']), headers['x-frame-options'] ?? 'no protection header'];
  },
  'Injected script may run (no script policy)': async ({ call }) => {
    const policy = (await call('/')).headers['content-security-policy'] ?? '';
    const scripts = policy.match(/script-src ([^;]*)/)?.[1] ?? '';
    return [Boolean(scripts) && !/unsafe-inline|unsafe-eval|\*|https:/.test(scripts), scripts ? 'strict script policy' : 'no Content-Security-Policy'];
  },
  'Other browser protection headers': async ({ call }) => {
    const { headers } = await call('/');
    const missing = ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy'].filter(name => !headers[name]);
    return [!missing.length, missing.length ? `missing ${missing.join(', ')}` : 'all present'];
  },
  'Keys or cookies in the published files': async ({ call }) => {
    const files = readdirSync(join(root, 'dist'), { recursive: true }).map(String).filter(name => /\.(html|js|css)$/.test(name));
    const leaks = files.filter(name => /ADVISORY_WEBHOOK|REDIS|gsk_\w{20}|sk-\w{20}|AIza[\w-]{30}|-----BEGIN|document\.cookie/.test(readFileSync(join(root, 'dist', name), 'utf8')));
    return [!leaks.length && !(await call('/')).headers['set-cookie'], leaks.join(', ') || `${files.length} files clean`];
  }
};

const results = await Promise.all(Object.entries(attacks).map(async ([name, attack]) => {
  try { return [name, ...await withServer(attack)]; } catch (error) { return [name, false, `ERROR ${error.message}`]; }
}));
for (const [name, stopped, note] of results) console.log(`${stopped ? 'STOPPED     ' : 'GOT THROUGH '} ${name}: ${note}`);
const through = results.filter(([, stopped]) => !stopped).length;
console.log(`\n${results.length - through} stopped, ${through} got through.`);
process.exitCode = through ? 1 : 0;
