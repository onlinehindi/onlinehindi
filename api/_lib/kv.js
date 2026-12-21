// Free Vercel KV / Upstash Redis REST wrapper with permanent GitHub Repo fallback (data/admin-state.json) + /tmp local fallback
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isGitHubConfigured, readRepoJson, writeRepoJson } from './github.js';

const FALLBACK_FILE = path.join(os.tmpdir(), 'onlinehindi-kv-fallback.json');
const GH_STATE_PATH = 'data/admin-state.json';
let ghCache = { data: null, ts: 0 };

async function readGhState() {
  if (ghCache.data && Date.now() - ghCache.ts < 30000) return ghCache.data;
  const { data } = await readRepoJson(GH_STATE_PATH, {});
  const obj = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  ghCache = { data: obj, ts: Date.now() };
  return obj;
}

function getKvCreds() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

export function isKvConfigured() {
  return !!getKvCreds();
}

async function upstashCmd(parts) {
  const creds = getKvCreds();
  if (!creds) return null;
  const resp = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(parts),
    signal: AbortSignal.timeout(6000),
  });
  if (!resp.ok) throw new Error(`KV HTTP ${resp.status}`);
  const data = await resp.json();
  return data?.result ?? null;
}

function readLocal() {
  try {
    const raw = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
    const now = Date.now();
    for (const [k, entry] of Object.entries(raw)) {
      if (entry?.exp && entry.exp <= now) delete raw[k];
    }
    return raw;
  } catch {
    return {};
  }
}

function writeLocal(db) {
  try {
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(db));
  } catch {}
}

export async function kvGet(key) {
  if (isKvConfigured()) {
    try {
      const res = await upstashCmd(['GET', key]);
      if (res === null || res === undefined) return null;
      if (typeof res === 'string') {
        try { return JSON.parse(res); } catch { return res; }
      }
      return res;
    } catch {}
  }
  if (isGitHubConfigured()) {
    try {
      const data = await readGhState();
      if (key in data) return data[key];
    } catch {}
  }
  const db = readLocal();
  const entry = db[key];
  return entry ? entry.val : null;
}

export async function kvSet(key, val, exSeconds = 0) {
  const payload = typeof val === 'string' ? val : JSON.stringify(val);
  if (isKvConfigured()) {
    const cmd = exSeconds > 0 ? ['SET', key, payload, 'EX', String(exSeconds)] : ['SET', key, payload];
    await upstashCmd(cmd);
    return true;
  }
  if (isGitHubConfigured() && exSeconds === 0) {
    try {
      ghCache.ts = 0;
      const data = await readGhState();
      const state = { ...data, [key]: val };
      const saved = await writeRepoJson(GH_STATE_PATH, state, `admin: save ${key}`);
      if (saved.ok) { ghCache = { data: state, ts: Date.now() }; return true; }
    } catch {}
  }
  const db = readLocal();
  db[key] = { val, exp: exSeconds > 0 ? Date.now() + exSeconds * 1000 : 0 };
  writeLocal(db);
  return true;
}

export async function kvSetNX(key, val, exSeconds = 30) {
  const payload = typeof val === 'string' ? val : JSON.stringify(val);
  if (isKvConfigured()) {
    const res = await upstashCmd(['SET', key, payload, 'NX', 'EX', String(exSeconds)]);
    return res === 'OK';
  }
  const db = readLocal();
  if (db[key]) return false;
  db[key] = { val, exp: exSeconds > 0 ? Date.now() + exSeconds * 1000 : 0 };
  writeLocal(db);
  return true;
}

export async function kvIncr(key, ttlSeconds = 120) {
  if (isKvConfigured()) {
    const count = Number(await upstashCmd(['INCR', key]));
    if (count === 1 && ttlSeconds > 0) {
      await upstashCmd(['EXPIRE', key, String(ttlSeconds)]).catch(() => {});
    }
    return count;
  }
  const db = readLocal();
  const cur = Number(db[key]?.val || 0) + 1;
  db[key] = { val: cur, exp: db[key]?.exp || (ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0) };
  writeLocal(db);
  return cur;
}

export async function kvDel(key) {
  if (isKvConfigured()) {
    await upstashCmd(['DEL', key]).catch(() => {});
    return true;
  }
  const db = readLocal();
  delete db[key];
  writeLocal(db);
  return true;
}
