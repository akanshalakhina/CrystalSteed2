// The receiver is set by the deployment owner, never by the visitor. Accept
// CrystalSteed's existing { success: true } response contract, not generic 2xx.
module.exports = async function advisory(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();
  if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).end();

  const body = req.body;
  const clean = key => typeof body?.[key] === 'string' ? body[key].trim() : '';
  const lead = {
    name: clean('name'),
    contact: clean('contact'),
    serviceScope: clean('serviceScope'),
    projectBrief: clean('projectBrief'),
    activeMode: clean('activeMode'),
    trapField: ''
  };
  const contact = lead.contact;
  const validContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
    || /^(https?:\/\/)?([a-z]+\.)?linkedin\.com\/(in|company)\/\S+$/i.test(contact);
  if (body?.trapField || !validContact || contact.length > 200 ||
      lead.name.length < 2 || lead.name.length > 100 ||
      lead.projectBrief.length < 10 || lead.projectBrief.length > 2000 ||
      !lead.serviceScope || lead.serviceScope.length > 100 ||
      !['machine', 'mind', 'hybrid'].includes(lead.activeMode)) {
    return res.status(400).json({ success: false });
  }

  const receiver = process.env.ADVISORY_WEBHOOK_URL;
  if (!receiver?.startsWith('https://')) return res.status(503).json({ success: false });
  try {
    const response = await fetch(receiver, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lead),
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok && (await response.json()).success === true) return res.json({ success: true });
  } catch {
    // Do not expose the endpoint, its responses, or any personal information.
  }
  return res.status(502).json({ success: false });
};
