const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 4173;
const DATA_FILE = path.join(__dirname, 'data.json');
const STATIC_FILES = new Set(['/','/index.html','/styles.css','/app.js']);

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { links: [], createdAt: new Date().toISOString() };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
  }
}

function readData() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function sanitizeSlug(input = '') {
  return input.toLowerCase().trim().replace(/[^a-z0-9-_]/g, '').slice(0, 30);
}

function sanitizeDigits(input = '') {
  return String(input).replace(/\D/g, '');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function buildTarget(type, fullNumber, message) {
  if (type === 'catalog') return `https://wa.me/c/${fullNumber}`;
  if (!message) return `https://wa.me/${fullNumber}`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

function validateInput(payload) {
  const slug = sanitizeSlug(payload.slug);
  const countryCode = sanitizeDigits(payload.countryCode);
  const phone = sanitizeDigits(payload.phone);
  const type = payload.type === 'catalog' ? 'catalog' : 'chat';
  const message = String(payload.message || '').trim().slice(0, 500);

  if (slug.length < 3) return { error: 'Slug must be at least 3 characters.' };
  if (countryCode.length < 1 || countryCode.length > 4) return { error: 'Invalid country code.' };
  if (phone.length < 8 || phone.length > 15) return { error: 'Phone number must be 8-15 digits.' };

  return {
    value: {
      slug,
      countryCode,
      phone,
      type,
      message,
      targetUrl: buildTarget(type, `${countryCode}${phone}`, message)
    }
  };
}

function serveStatic(reqPath, res) {
  const map = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/styles.css': 'styles.css',
    '/app.js': 'app.js'
  };

  const file = map[reqPath];
  if (!file) return false;

  const fullPath = path.join(__dirname, file);
  if (!fs.existsSync(fullPath)) return false;

  const ext = path.extname(file);
  const contentType = ext === '.css'
    ? 'text/css; charset=utf-8'
    : ext === '.js'
      ? 'application/javascript; charset=utf-8'
      : 'text/html; charset=utf-8';

  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

function withCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

const server = http.createServer(async (req, res) => {
  withCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/links') {
      const data = readData();
      return json(res, 200, { links: data.links });
    }

    if (req.method === 'POST' && pathname === '/api/links') {
      const body = await parseBody(req);
      const validated = validateInput(body);
      if (validated.error) return json(res, 400, { error: validated.error });

      const data = readData();
      const exists = data.links.some((link) => link.slug === validated.value.slug);
      if (exists) return json(res, 409, { error: 'Slug is already taken.' });

      const now = new Date().toISOString();
      const newLink = {
        ...validated.value,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        clicks: 0,
        createdAt: now,
        updatedAt: now,
        clickLogs: []
      };
      data.links.unshift(newLink);
      writeData(data);
      return json(res, 201, { link: newLink });
    }

    if (req.method === 'PUT' && pathname.startsWith('/api/links/')) {
      const id = pathname.split('/').pop();
      const body = await parseBody(req);
      const validated = validateInput(body);
      if (validated.error) return json(res, 400, { error: validated.error });

      const data = readData();
      const index = data.links.findIndex((link) => link.id === id);
      if (index < 0) return json(res, 404, { error: 'Link not found.' });

      const duplicate = data.links.some((link) => link.slug === validated.value.slug && link.id !== id);
      if (duplicate) return json(res, 409, { error: 'Slug is already taken.' });

      data.links[index] = {
        ...data.links[index],
        ...validated.value,
        updatedAt: new Date().toISOString()
      };
      writeData(data);
      return json(res, 200, { link: data.links[index] });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/links/')) {
      const id = pathname.split('/').pop();
      const data = readData();
      const next = data.links.filter((link) => link.id !== id);
      if (next.length === data.links.length) return json(res, 404, { error: 'Link not found.' });
      data.links = next;
      writeData(data);
      return json(res, 200, { ok: true });
    }

    if (req.method === 'GET' && !pathname.startsWith('/api/') && !STATIC_FILES.has(pathname)) {
      const slug = sanitizeSlug(pathname.slice(1));
      if (slug) {
        const data = readData();
        const match = data.links.find((link) => link.slug === slug);
        if (match) {
          match.clicks += 1;
          match.clickLogs = match.clickLogs || [];
          match.clickLogs.unshift({
            at: new Date().toISOString(),
            referrer: req.headers.referer || 'direct',
            userAgent: req.headers['user-agent'] || 'unknown'
          });
          match.clickLogs = match.clickLogs.slice(0, 20);
          writeData(data);
          res.writeHead(302, { Location: match.targetUrl });
          res.end();
          return;
        }
      }
    }

    if (serveStatic(pathname, res)) return;

    json(res, 404, { error: 'Not found' });
  } catch (err) {
    json(res, 500, { error: err.message || 'Server error' });
  }
});

server.listen(PORT, () => {
  ensureDataFile();
  console.log(`WA Link server running on http://0.0.0.0:${PORT}`);
});
