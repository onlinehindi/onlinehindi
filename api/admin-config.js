import { verifySession, readJsonBody } from './_lib/auth.js';
import { readRepoJson, writeRepoJson, isGitHubConfigured } from './_lib/github.js';

const AUTHORS_PATH = 'src/data/authors.json';
const CATS_PATH = 'src/data/categories.json';
const cleanSlug = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
const cleanKey = s => String(s || '').trim().replace(/[^a-zA-Z0-9]/g, '');

function getResource(req) {
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    const q = u.searchParams.get('resource') || req.query?.resource;
    if (q === 'categories' || u.pathname.includes('categories')) return 'categories';
  } catch {}
  return 'authors';
}

async function handleAuthors(req, res) {
  if (req.method === 'GET') {
    const loaded = await readRepoJson(AUTHORS_PATH, []);
    return res.status(200).json({ ok: true, items: Array.isArray(loaded.data) ? loaded.data : [], source: loaded.source, githubConfigured: isGitHubConfigured() });
  }

  const sess = verifySession(req);
  if (!sess) return res.status(401).json({ ok: false, error: 'कृपया पहले लॉगिन करें।' });

  const body = await readJsonBody(req);
  const loaded = await readRepoJson(AUTHORS_PATH, []);
  const list = Array.isArray(loaded.data) ? [...loaded.data] : [];

  if (req.method === 'POST') {
    const name = String(body.name || '').trim();
    const id = cleanSlug(body.id || body.slug || name);
    if (!name || !id) return res.status(400).json({ ok: false, error: 'लेखक का नाम और valid slug/id आवश्यक है।' });
    if (list.some(a => a.id === id || a.slug === id)) {
      return res.status(409).json({ ok: false, error: 'इस ID/slug वाला लेखक पहले से मौजूद है।' });
    }
    const cats = Array.isArray(body.categories) ? body.categories.map(x => String(x).trim()).filter(Boolean) : String(body.categories || '').split(',').map(x => x.trim()).filter(Boolean);
    const entry = {
      id,
      slug: cleanSlug(body.slug || id),
      name,
      nameHi: String(body.nameHi || name).trim(),
      role: String(body.role || 'संवाददाता').trim(),
      bio: String(body.bio || `${name} OnlineHindi की संपादकीय टीम के लेखक हैं।`).trim(),
      avatar: String(body.avatar || `/authors/${id}.svg`).trim(),
      categories: cats,
      expertise: Array.isArray(body.expertise) ? body.expertise : cats,
      email: String(body.email || 'contact@onlinehindi.in').trim(),
      social: { x: String(body.social?.x || 'https://x.com/onlinehindi').trim(), contact: '/contact/' },
      isDefault: Boolean(body.isDefault),
    };
    if (entry.isDefault) list.forEach(a => { a.isDefault = false; });
    list.push(entry);
    const saved = await writeRepoJson(AUTHORS_PATH, list, `admin: add author ${entry.id}`);
    return res.status(saved.ok ? 201 : 500).json({ ...saved, item: entry, items: list });
  }

  if (req.method === 'PUT') {
    const id = String(body.id || body.slug || '').trim();
    const idx = list.findIndex(a => a.id === id || a.slug === id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'लेखक नहीं मिला।' });
    const cats = body.categories !== undefined
      ? (Array.isArray(body.categories) ? body.categories.map(x => String(x).trim()).filter(Boolean) : String(body.categories || '').split(',').map(x => x.trim()).filter(Boolean))
      : list[idx].categories;
    const isDefault = body.isDefault !== undefined ? Boolean(body.isDefault) : Boolean(list[idx].isDefault);
    if (isDefault) list.forEach(a => { a.isDefault = false; });
    list[idx] = {
      ...list[idx],
      name: String(body.name || list[idx].name).trim(),
      nameHi: String(body.nameHi || list[idx].nameHi || list[idx].name).trim(),
      role: String(body.role || list[idx].role).trim(),
      bio: String(body.bio || list[idx].bio).trim(),
      avatar: String(body.avatar || list[idx].avatar).trim(),
      email: String(body.email || list[idx].email || 'contact@onlinehindi.in').trim(),
      categories: cats,
      isDefault,
    };
    if (!list.some(a => a.isDefault)) list[0].isDefault = true;
    const saved = await writeRepoJson(AUTHORS_PATH, list, `admin: update author ${id}`);
    return res.status(saved.ok ? 200 : 500).json({ ...saved, item: list[idx], items: list });
  }

  if (req.method === 'DELETE') {
    const id = String(body.id || '').trim() || new URL(req.url || '/', 'http://localhost').searchParams.get('id') || '';
    const idx = list.findIndex(a => a.id === id || a.slug === id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'लेखक नहीं मिला।' });
    if (list[idx].isDefault) return res.status(400).json({ ok: false, error: 'डिफ़ॉल्ट मुख्य संपादक को हटाया नहीं जा सकता।' });
    list.splice(idx, 1);
    const saved = await writeRepoJson(AUTHORS_PATH, list, `admin: delete author ${id}`);
    return res.status(saved.ok ? 200 : 500).json({ ...saved, items: list });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}

async function handleCategories(req, res) {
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

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (getResource(req) === 'categories') {
    return handleCategories(req, res);
  }
  return handleAuthors(req, res);
}
