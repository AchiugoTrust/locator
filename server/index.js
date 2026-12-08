import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { db } from './db.js';
import {
  clearSession,
  createSession,
  currentUser,
  hashPassword,
  requireUser,
  verifyPassword,
} from './auth.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const prod = process.argv.includes('--prod');
const port = Number(process.env.PORT) || 8787;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const app = express();
app.disable('x-powered-by');
app.use(cookieParser());
app.use(express.json({ limit: '16kb' }));

function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function cleanUsername(value) {
  return String(value ?? '').trim();
}

function usernameError(username) {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return 'Use 3–20 letters, numbers, or underscores.';
  }
  return null;
}

function passwordError(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Use a password of at least 8 characters.';
  }
  return null;
}

function parsePosition(body) {
  const lat = body?.lat;
  const lng = body?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function makeCode() {
  const bytes = randomBytes(6);
  let code = '';
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

function allocateCode() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeCode();
    const taken = db.prepare('SELECT 1 AS ok FROM captains WHERE code = ?').get(code);
    if (!taken) return code;
  }
  throw new Error('Could not allocate a share code');
}

function ensureCaptain(userId) {
  const existing = db.prepare('SELECT code, lat, lng, updated_at FROM captains WHERE user_id = ?').get(userId);
  if (existing) return existing;
  const code = allocateCode();
  db.prepare('INSERT INTO captains (user_id, code, lat, lng, updated_at) VALUES (?, ?, NULL, NULL, NULL)').run(userId, code);
  return db.prepare('SELECT code, lat, lng, updated_at FROM captains WHERE user_id = ?').get(userId);
}

function captainPayload(user, row) {
  return {
    username: user.username,
    code: row.code,
    lat: row.lat,
    lng: row.lng,
    updatedAt: row.updated_at,
  };
}

const lookups = new Map();

function lookupLimited(ip) {
  const now = Date.now();
  if (lookups.size > 5000) {
    for (const [key, row] of lookups) {
      if (now > row.reset) lookups.delete(key);
    }
  }
  const row = lookups.get(ip);
  if (!row || now > row.reset) {
    lookups.set(ip, { count: 1, reset: now + 60_000 });
    return false;
  }
  row.count += 1;
  return row.count > 60;
}

app.get('/api/auth/me', (req, res) => {
  res.json({ user: currentUser(req) });
});

app.post('/api/auth/signup', asyncRoute(async (req, res) => {
  const username = cleanUsername(req.body?.username);
  const password = req.body?.password;
  const nameProblem = usernameError(username);
  if (nameProblem) {
    res.status(400).json({ error: nameProblem });
    return;
  }
  const passProblem = passwordError(password);
  if (passProblem) {
    res.status(400).json({ error: passProblem });
    return;
  }
  const existing = db.prepare('SELECT 1 AS ok FROM users WHERE username = ?').get(username);
  if (existing) {
    res.status(409).json({ error: 'That Captain name is already taken.' });
    return;
  }
  const passwordHash = await hashPassword(password);
  const result = db.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(
    username,
    passwordHash,
    new Date().toISOString(),
  );
  createSession(Number(result.lastInsertRowid), res);
  res.status(201).json({ user: { id: Number(result.lastInsertRowid), username } });
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const username = cleanUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const row = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username);
  const matches = row ? await verifyPassword(password, row.password_hash) : false;
  if (!row || !matches) {
    res.status(401).json({ error: 'Those details do not match a Captain.' });
    return;
  }
  createSession(row.id, res);
  res.json({ user: { id: row.id, username: row.username } });
}));

app.post('/api/auth/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

app.get('/api/captain', requireUser, (req, res) => {
  const row = ensureCaptain(req.user.id);
  res.json(captainPayload(req.user, row));
});

app.post('/api/captain/location', requireUser, (req, res) => {
  const position = parsePosition(req.body);
  if (!position) {
    res.status(400).json({ error: 'A latitude and longitude are required.' });
    return;
  }
  ensureCaptain(req.user.id);
  const updatedAt = new Date().toISOString();
  db.prepare('UPDATE captains SET lat = ?, lng = ?, updated_at = ? WHERE user_id = ?').run(
    position.lat,
    position.lng,
    updatedAt,
    req.user.id,
  );
  const row = db.prepare('SELECT code, lat, lng, updated_at FROM captains WHERE user_id = ?').get(req.user.id);
  res.json(captainPayload(req.user, row));
});

app.post('/api/captain/code', requireUser, (req, res) => {
  ensureCaptain(req.user.id);
  const code = allocateCode();
  db.prepare('UPDATE captains SET code = ? WHERE user_id = ?').run(code, req.user.id);
  const row = db.prepare('SELECT code, lat, lng, updated_at FROM captains WHERE user_id = ?').get(req.user.id);
  res.json(captainPayload(req.user, row));
});

app.get('/api/find/:code', (req, res) => {
  if (lookupLimited(req.ip || 'unknown')) {
    res.status(429).json({ error: 'Too many lookups. Wait a moment and try again.' });
    return;
  }
  const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    res.status(404).json({ error: 'That code does not match a Captain.' });
    return;
  }
  const row = db.prepare(`
    SELECT c.code AS code, c.lat AS lat, c.lng AS lng, c.updated_at AS updated_at, u.username AS username
    FROM captains c
    JOIN users u ON u.id = c.user_id
    WHERE c.code = ?
  `).get(code);
  if (!row) {
    res.status(404).json({ error: 'That code does not match a Captain.' });
    return;
  }
  res.json({
    code: row.code,
    captain: row.username,
    lat: row.lat,
    lng: row.lng,
    updatedAt: row.updated_at,
  });
});

if (prod) {
  const dist = path.join(root, 'dist');
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'The request was not valid.' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Locator API http://127.0.0.1:${port}`);
  if (prod) {
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const entry of entries ?? []) {
        if (entry.family === 'IPv4' && !entry.internal) {
          console.log(`Locator http://${entry.address}:${port}`);
        }
      }
    }
  }
});
