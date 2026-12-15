// Stateless HMAC-SHA256 admin session + scrypt KV password management (never hardcodes passwords)
import crypto from 'crypto';
import { kvGet, kvSet, isKvConfigured } from './kv.js';

const COOKIE_NAME = 'oh_admin';
const KV_PASS_KEY = 'oh:admin:passhash';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function getSecret() {
  const base = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || process.env.GEMINI_API_KEY || 'oh-default-session-seed';
  return crypto.createHash('sha256').update(`${base}::onlinehindi-admin-v1`).digest();
}

function sha256Buf(s) {
  return crypto.createHash('sha256').update(String(s || ''), 'utf8').digest();
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyHashedPassword(password, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(password), parts[1], 32);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function verifyAdminCredentials(username, password) {
  if (String(username || '').trim() !== 'admin' || !password) return false;
  const customHash = await kvGet(KV_PASS_KEY);
  if (customHash && typeof customHash === 'string' && customHash.startsWith('scrypt:')) {
    return verifyHashedPassword(password, customHash);
  }
  const envPass = String(process.env.ADMIN_PASSWORD || '');
  if (!envPass) return false;
  return crypto.timingSafeEqual(sha256Buf(password), sha256Buf(envPass));
}

export async function updateAdminPassword(oldPassword, newPassword) {
  const ok = await verifyAdminCredentials('admin', oldPassword);
  if (!ok) return { ok: false, error: 'पुराना पासवर्ड गलत है।' };
  if (String(newPassword || '').length < 8) {
    return { ok: false, error: 'नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।' };
  }
  const hashed = hashPassword(newPassword);
  await kvSet(KV_PASS_KEY, hashed);
  return { ok: true, kvPersisted: isKvConfigured() };
}

export function createSessionToken(username = 'admin') {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + SESSION_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function parseCookies(req) {
  const raw = String(req?.headers?.cookie || '');
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return map;
}

export function verifySession(req) {
  try {
    const cookies = parseCookies(req);
    const token = cookies[COOKIE_NAME];
    if (!token || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.u || !data?.exp || data.exp < Date.now()) return null;
    return { u: data.u };
  } catch {
    return null;
  }
}

export function setSessionCookie(req, res, token) {
  const isHttps = String(req?.headers?.['x-forwarded-proto'] || '').includes('https');
  const flags = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`];
  if (isHttps) flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
}

export function clearSessionCookie(req, res) {
  const isHttps = String(req?.headers?.['x-forwarded-proto'] || '').includes('https');
  const flags = [`${COOKIE_NAME}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
}

export async function readJsonBody(req, maxBytes = 6 * 1024 * 1024) {
  if (req?.body && typeof req.body === 'object') return req.body;
  if (typeof req?.body === 'string') return JSON.parse(req.body || '{}');
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}
