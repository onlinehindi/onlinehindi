import { verifySession, readJsonBody } from './_lib/auth.js';
import { readRepoJson, writeRepoJson, isGitHubConfigured } from './_lib/github.js';

const CATS_PATH = 'src/data/categories.json';
const cleanKey = s => String(s || '').trim().replace(/[^a-zA-Z0-9]/g, '');
const cleanSlug = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const loaded = await readRepoJson(CATS_PATH, []);
    return res.status(200).json({ ok: true, items: Array.isArray(loaded.data) ? loaded.data : [], source: loaded.source, githubConfigured: isGitHubConfigured() });
  }

  const sess = verifySession(req);
  if (!sess) return res.status(401).json({ ok: false, error: 'कृपया पहले लॉगिन करें।' });

  const body = await readJsonBody(req);
  const loaded = await readRepoJson(CATS_PATH, []);
  const list = Array.isArray(loaded.data) ? [...loaded.data] : [];

  if (req.method === 'POST') {
    const k = cleanKey(body.k || body.key || body.s);
    const s = cleanSlug(body.s || body.slug || k);
    const h = String(body.h || body.label || '').trim();
    if (!k || !s || !h) return res.status(400).json({ ok: false, error: 'Category key, slug और हिंदी नाम आवश्यक हैं।' });
    if (list.some(c => c.k === k || c.s === s)) {
      return res.status(409).json({ ok: false, error: 'यह श्रेणी पहले से मौजूद है।' });
    }
    const entry = {
      k,
      s,
      h,
      m: String(body.m || h).trim(),
      e: String(body.e || '📰').trim(),
      c: /^#[0-9a-f]{6}$/i.test(String(body.c || '')) ? String(body.c) : '#d90429',
    };
    list.push(entry);
    const saved = await writeRepoJson(CATS_PATH, list, `admin: add category ${s}`);
    return res.status(saved.ok ? 201 : 500).json({ ...saved, item: entry, items: list });
  }

  if (req.method === 'PUT') {
    const target = String(body.k || body.s || '').trim();
    const idx = list.findIndex(c => c.k === target || c.s === target);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'श्रेणी नहीं मिली।' });
    list[idx] = {
      ...list[idx],
      h: String(body.h || list[idx].h).trim(),
      m: String(body.m || list[idx].m || list[idx].h).trim(),
      e: String(body.e || list[idx].e || '📰').trim(),
      c: /^#[0-9a-f]{6}$/i.test(String(body.c || '')) ? String(body.c) : list[idx].c,
    };
    const saved = await writeRepoJson(CATS_PATH, list, `admin: update category ${list[idx].s}`);
    return res.status(saved.ok ? 200 : 500).json({ ...saved, item: list[idx], items: list });
  }

  if (req.method === 'DELETE') {
    const target = String(body.k || body.s || '').trim() || new URL(req.url || '/', 'http://localhost').searchParams.get('k') || '';
    if (target === 'Latest' || target === 'latest') return res.status(400).json({ ok: false, error: 'ताज़ा खबर (Latest) श्रेणी हटाई नहीं जा सकती।' });
    const idx = list.findIndex(c => c.k === target || c.s === target);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'श्रेणी नहीं मिली।' });
    list.splice(idx, 1);
    const saved = await writeRepoJson(CATS_PATH, list, `admin: delete category ${target}`);
    return res.status(saved.ok ? 200 : 500).json({ ...saved, items: list });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
