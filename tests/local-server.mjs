// Serves a built copy of the site the way Vercel does: clean URLs, the headers
// in vercel.json, a lazily parsed body, and the visitor's address set by the
// platform. Enquiries go to a pretend receiver; nothing leaves this computer.
// Usage: node local-server.mjs [site folder] [port]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const dist = join(root, 'dist');
const advisory = createRequire(join(root, 'package.json'))('./api/advisory.js');
const { headers: rules = [] } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain' };
const bodyLimit = 4.5 * 1024 * 1024;

// The pretend receiver counts what it is given and can be told to fail.
const received = [];
let receiver = 'ok';
delete process.env.RESEND_API_KEY;
process.env.ADVISORY_WEBHOOK_URL = 'https://receiver.example/';
globalThis.fetch = async (url, options) => {
  if (String(url) !== 'https://receiver.example/') throw new Error('Unexpected outside request.');
  received.push(JSON.parse(options.body));
  if (receiver === 'down') throw new Error('Receiver is down.');
  if (receiver === 'slow') await new Promise(done => setTimeout(done, 400));
  return Response.json({ success: true });
};

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  for (const { source, headers } of rules) {
    if (new RegExp(`^${source}$`).test(pathname)) for (const { key, value } of headers) res.setHeader(key, value);
  }
  res.status = code => { res.statusCode = code; return res; };
  res.json = value => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(value)); };

  if (pathname === '/__test') { // Test controls, only in this local server.
    const mode = new URL(req.url, 'http://localhost').searchParams.get('receiver');
    if (mode) receiver = mode;
    return res.json({ received });
  }
  if (pathname === '/api/advisory') {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) if ((size += chunk.length) <= bodyLimit) chunks.push(chunk);
    if (size > bodyLimit) return res.status(413).end();
    Object.defineProperty(req, 'body', { get() {
      const text = Buffer.concat(chunks).toString();
      if (!/^application\/json/i.test(req.headers['content-type'] ?? '')) return text;
      try { return JSON.parse(text); } catch { throw Object.assign(new Error('Invalid JSON'), { statusCode: 400 }); }
    } });
    // Vercel replaces these, so a visitor cannot choose their own address.
    const address = req.socket.remoteAddress.replace(/^::ffff:/, '');
    for (const name of ['x-real-ip', 'x-forwarded-for', 'x-vercel-forwarded-for']) req.headers[name] = address;
    try { await advisory(req, res); } catch (error) { if (!res.writableEnded) res.status(error.statusCode ?? 500).end(); }
    return;
  }
  const path = resolve(dist, `.${decodeURIComponent(pathname)}`);
  const file = [pathname === '/' ? join(dist, 'index.html') : path, `${path}.html`]
    .find(item => item.startsWith(dist + sep) && existsSync(item) && statSync(item).isFile());
  if (!file) return res.status(404).end('Not found');
  res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
server.listen(Number(process.argv[3] ?? 0), '127.0.0.1', () => console.log(`http://localhost:${server.address().port}`));
