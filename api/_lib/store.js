// Unified post store: merges /data/manual-posts.json + KV manual posts + existing src/data/news.json (with KV edit overrides & delete list)
import fs from 'fs';
import path from 'path';
import { kvGet, kvSet } from './kv.js';
import { CATS, CAT_ALIAS } from '../../src/cats.js';
import { stripJsonComments, slugifyManual, autoSummary, resolveManualCat, parseTags } from '../../src/lib/manual.js';

const KV_POSTS_KEY = 'oh:manual:posts';
const KV_DELETED_KEY = 'oh:manual:deleted';
const KV_SITE_OVERRIDES_KEY = 'oh:site:overrides';
const KV_SITE_DELETED_KEY = 'oh:site:deleted';

export const ALLOWED_MANUAL_CATS = ['राजनीति', 'खेल', 'मनोरंजन', 'तकनीक', 'व्यापार', 'अन्य'];

function readJsonFileSafe(relFromThisFile, relFromCwd, stripComments = false) {
  const candidates = [];
  try { candidates.push(new URL(relFromThisFile, import.meta.url)); } catch {}
  candidates.push(path.join(process.cwd(), ...relFromCwd));
  candidates.push(path.resolve(process.cwd(), '..', ...relFromCwd));

  for (const fp of candidates) {
    try {
      const raw = fs.readFileSync(fp, 'utf8');
      const txt = stripComments ? stripJsonComments(raw) : raw;
      const arr = JSON.parse(txt || '[]');
      if (Array.isArray(arr)) return arr;
    } catch {}
  }
  return [];
}

function readBundledManual() {
  return readJsonFileSafe('../../data/manual-posts.json', ['data', 'manual-posts.json'], true);
}

function readBundledSiteNews() {
  return readJsonFileSafe('../../src/data/news.json', ['src', 'data', 'news.json'], false);
}

function catDisplayName(catKeyOrLabel = '') {
  const s = String(catKeyOrLabel || '').trim();
  const c = CATS.find(x => x.k === s || x.k === CAT_ALIAS[s]);
  if (c) return c.h;
  return s || 'अन्य';
}

function normalizeManualRecord(raw, existing = null) {
  const title = String(raw.title || '').trim();
  const content = String(raw.content ?? raw.body ?? '').trim();
  if (title.length < 10) return { error: 'शीर्षक कम से कम 10 अक्षरों का होना चाहिए।' };
  if (!content) return { error: 'लेख की सामग्री (Content) खाली नहीं हो सकती।' };

  const id = existing?.id || String(raw.id || '').replace(/[^a-zA-Z0-9-]/g, '') || `m-${Date.now().toString(36)}`;
  const slug = slugifyManual(raw.slug || existing?.slug || '', title, id);
  const category = String(raw.category || existing?.category || 'अन्य').trim();
  const catKey = resolveManualCat(category);
  const status = String(raw.status || existing?.status || 'published').toLowerCase() === 'draft' ? 'draft' : 'published';
  const tags = parseTags(raw.tags);
  const image = String(raw.image ?? existing?.image ?? '').trim();
  const summary = autoSummary(content, raw.summary);
  const date = raw.date || existing?.date || new Date().toISOString();

  return {
    post: {
      id,
      title: title.slice(0, 220),
      slug,
      category,
      catKey,
      date,
      summary,
      content,
      image,
      tags,
      status,
      isManual: true,
      updatedAt: new Date().toISOString(),
    },
  };
}

function normalizeSiteRecord(raw, override = null) {
  const merged = override ? { ...raw, ...override } : raw;
  const id = String(merged.id || raw.id || '').replace(/[^a-zA-Z0-9-]/g, '');
  const slug = String(merged.slug || raw.slug || id).replace(/[^a-zA-Z0-9-]/g, '') || id;
  const title = String(merged.title || '').trim();
  const content = String(merged.content ?? merged.body ?? merged.summary ?? '').trim();
  if (!id || !title) return null;
  const catKey = resolveManualCat(merged.catKey || merged.category || merged.cat || 'Desh');
  const category = String(merged.category || catDisplayName(catKey));
  const status = String(merged.status || 'published').toLowerCase() === 'draft' ? 'draft' : 'published';
  return {
    id,
    slug,
    title: title.slice(0, 220),
    category,
    catKey,
    date: merged.date || new Date().toISOString(),
    summary: autoSummary(content, merged.summary),
    content: content || title,
    image: String(merged.image ?? merged.img ?? '').trim(),
    tags: parseTags(merged.tags),
    status,
    isManual: false,
    edited: !!override,
    updatedAt: merged.updatedAt || merged.date || '',
  };
}

export async function listManualPosts({ includeDrafts = false } = {}) {
  const bundled = readBundledManual();
  const kvPosts = (await kvGet(KV_POSTS_KEY)) || [];
  const deleted = new Set((await kvGet(KV_DELETED_KEY)) || []);

  const byId = new Map();
  for (const p of [...bundled, ...(Array.isArray(kvPosts) ? kvPosts : [])]) {
    if (!p || typeof p !== 'object') continue;
    const id = String(p.id || p.slug || '');
    if (!id || deleted.has(id)) continue;
    const { post } = normalizeManualRecord(p);
    if (post && !deleted.has(post.id) && !deleted.has(post.slug)) {
      byId.set(post.id, post);
    }
  }

  let list = [...byId.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!includeDrafts) list = list.filter(p => p.status === 'published');
  return list;
}

export async function listAllAdminPosts() {
  const [manual, overridesRaw, siteDeletedRaw] = await Promise.all([
    listManualPosts({ includeDrafts: true }),
    kvGet(KV_SITE_OVERRIDES_KEY),
    kvGet(KV_SITE_DELETED_KEY),
  ]);
  const overrides = overridesRaw && typeof overridesRaw === 'object' ? overridesRaw : {};
  const siteDeleted = new Set(Array.isArray(siteDeletedRaw) ? siteDeletedRaw : []);

  const siteNews = readBundledSiteNews();
  const sitePosts = [];
  const seenSite = new Set();
  for (const r of siteNews) {
    const id = String(r.id || '').replace(/[^a-zA-Z0-9-]/g, '');
    const slug = String(r.slug || id).replace(/[^a-zA-Z0-9-]/g, '') || id;
    if (!slug || seenSite.has(slug) || siteDeleted.has(id) || siteDeleted.has(slug)) continue;
    seenSite.add(slug);
    const ov = overrides[slug] || overrides[id] || null;
    const rec = normalizeSiteRecord(r, ov);
    if (rec) sitePosts.push(rec);
  }

  // Include any overridden post saved only via search.json fallback (if bundled news.json wasn't present)
  for (const [slug, ov] of Object.entries(overrides)) {
    if (seenSite.has(slug) || siteDeleted.has(slug)) continue;
    const rec = normalizeSiteRecord({ id: ov.id || slug, slug }, ov);
    if (rec) sitePosts.push(rec);
  }

  return [...manual, ...sitePosts].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export async function getAnyPostBySlug(slugOrId) {
  const key = String(slugOrId || '').trim();
  if (!key) return { post: null, deleted: false };

  const manual = await listManualPosts({ includeDrafts: false });
  const m = manual.find(p => p.slug === key || p.id === key);
  if (m) return { post: m, deleted: false };

  const [overridesRaw, siteDeletedRaw] = await Promise.all([
    kvGet(KV_SITE_OVERRIDES_KEY),
    kvGet(KV_SITE_DELETED_KEY),
  ]);
  const siteDeleted = new Set(Array.isArray(siteDeletedRaw) ? siteDeletedRaw : []);
  const manDeleted = new Set((await kvGet(KV_DELETED_KEY)) || []);
  if (siteDeleted.has(key) || manDeleted.has(key)) {
    return { post: null, deleted: true };
  }

  const overrides = overridesRaw && typeof overridesRaw === 'object' ? overridesRaw : {};
  const ov = overrides[key] || null;
  const siteNews = readBundledSiteNews();
  const raw = siteNews.find(r => (r.slug || r.id) === key || r.id === key);
  if (!raw && !ov) return { post: null, deleted: false };
  const rec = normalizeSiteRecord(raw || { id: key, slug: key }, ov);
  if (!rec || rec.status === 'draft') return { post: null, deleted: rec?.status === 'draft' };
  return { post: rec, deleted: false };
}

export async function getPublicOverlay() {
  const [manDelRaw, siteDelRaw, overridesRaw] = await Promise.all([
    kvGet(KV_DELETED_KEY),
    kvGet(KV_SITE_DELETED_KEY),
    kvGet(KV_SITE_OVERRIDES_KEY),
  ]);
  const deleted = [...new Set([
    ...(Array.isArray(manDelRaw) ? manDelRaw : []),
    ...(Array.isArray(siteDelRaw) ? siteDelRaw : []),
  ])];
  const overrides = {};
  if (overridesRaw && typeof overridesRaw === 'object') {
    for (const [slug, ov] of Object.entries(overridesRaw)) {
      if (ov?.status === 'draft') deleted.push(slug);
      else if (ov) {
        overrides[slug] = {
          title: ov.title,
          summary: ov.summary,
          image: ov.image,
          category: ov.category,
        };
      }
    }
  }
  return { deleted: [...new Set(deleted)], overrides };
}

export async function createOrUpdateManualPost(payload, isEdit = false) {
  const title = String(payload.title || '').trim();
  const content = String(payload.content ?? payload.body ?? '').trim();
  if (title.length < 10) return { ok: false, error: 'शीर्षक कम से कम 10 अक्षरों का होना चाहिए।' };
  if (!content) return { ok: false, error: 'लेख की सामग्री (Content) खाली नहीं हो सकती।' };

  // Handle editing an existing website / RSS post -> save safe KV override without modifying RSS pipeline
  if (isEdit && (payload.isSitePost || (payload.id && !String(payload.slug || '').startsWith('manual-')))) {
    const targetSlug = String(payload.slug || payload.id || '').replace(/[^a-zA-Z0-9-]/g, '');
    const allManual = await listManualPosts({ includeDrafts: true });
    const isActuallyManual = allManual.some(p => p.id === payload.id || p.slug === targetSlug);
    if (!isActuallyManual) {
      if (!targetSlug) return { ok: false, error: 'लेख की पहचान (Slug/ID) नहीं मिली।' };
      const overridesRaw = (await kvGet(KV_SITE_OVERRIDES_KEY)) || {};
      const overrides = overridesRaw && typeof overridesRaw === 'object' ? overridesRaw : {};
      const prev = overrides[targetSlug] || {};
      const updated = {
        id: String(payload.id || prev.id || targetSlug),
        slug: targetSlug,
        title: title.slice(0, 220),
        category: String(payload.category || prev.category || 'अन्य').trim(),
        catKey: resolveManualCat(payload.category || prev.category || 'Desh'),
        summary: autoSummary(content, payload.summary),
        content,
        image: String(payload.image ?? prev.image ?? '').trim(),
        tags: parseTags(payload.tags),
        status: String(payload.status || prev.status || 'published').toLowerCase() === 'draft' ? 'draft' : 'published',
        date: payload.date || prev.date || new Date().toISOString(),
        isManual: false,
        updatedAt: new Date().toISOString(),
      };
      overrides[targetSlug] = updated;
      await kvSet(KV_SITE_OVERRIDES_KEY, overrides);
      return { ok: true, post: updated };
    }
  }

  const kvPosts = (await kvGet(KV_POSTS_KEY)) || [];
  const all = await listManualPosts({ includeDrafts: true });
  const existing = isEdit && payload.id ? all.find(p => p.id === payload.id || p.slug === payload.id) : null;

  if (isEdit && !existing) return { ok: false, error: 'यह लेख संपादन के लिए नहीं मिला।' };

  const { post, error } = normalizeManualRecord(payload, existing);
  if (error) return { ok: false, error };

  const conflict = all.find(p => p.slug === post.slug && p.id !== post.id);
  if (conflict) {
    post.slug = `${post.slug}-${Date.now().toString(36).slice(-4)}`;
  }

  const nextKv = (Array.isArray(kvPosts) ? kvPosts : []).filter(p => p.id !== post.id);
  nextKv.unshift(post);
  await kvSet(KV_POSTS_KEY, nextKv);

  const deleted = (await kvGet(KV_DELETED_KEY)) || [];
  if (Array.isArray(deleted) && (deleted.includes(post.id) || deleted.includes(post.slug))) {
    await kvSet(KV_DELETED_KEY, deleted.filter(x => x !== post.id && x !== post.slug));
  }

  return { ok: true, post };
}

export async function deleteManualPost(idOrSlug, scope = '') {
  const key = String(idOrSlug || '').trim();
  if (!key) return { ok: false, error: 'Post ID आवश्यक है।' };

  const allManual = await listManualPosts({ includeDrafts: true });
  const manualTarget = allManual.find(p => p.id === key || p.slug === key);

  if (manualTarget) {
    const kvPosts = (await kvGet(KV_POSTS_KEY)) || [];
    const nextKv = (Array.isArray(kvPosts) ? kvPosts : []).filter(p => p.id !== manualTarget.id && p.slug !== manualTarget.slug);
    await kvSet(KV_POSTS_KEY, nextKv);

    const deleted = (await kvGet(KV_DELETED_KEY)) || [];
    const nextDel = [...new Set([...(Array.isArray(deleted) ? deleted : []), manualTarget.id, manualTarget.slug])];
    await kvSet(KV_DELETED_KEY, nextDel);
    return { ok: true, deletedId: manualTarget.id, deletedSlug: manualTarget.slug };
  }

  // Delete / hide an existing website (RSS) post via KV tombstone when requested from Admin
  const siteNews = readBundledSiteNews();
  const siteTarget = siteNews.find(r => r.id === key || r.slug === key);
  const overridesRaw = (await kvGet(KV_SITE_OVERRIDES_KEY)) || {};
  const overrides = overridesRaw && typeof overridesRaw === 'object' ? overridesRaw : {};
  const hasOverride = !!overrides[key];

  if (!siteTarget && !hasOverride && scope !== 'site') {
    return { ok: false, error: 'यह लेख नहीं मिला।' };
  }

  const delSlug = String(siteTarget?.slug || siteTarget?.id || key);
  const delId = String(siteTarget?.id || key);
  const siteDelRaw = (await kvGet(KV_SITE_DELETED_KEY)) || [];
  const nextSiteDel = [...new Set([...(Array.isArray(siteDelRaw) ? siteDelRaw : []), delId, delSlug])];
  await kvSet(KV_SITE_DELETED_KEY, nextSiteDel);

  if (overrides[delSlug] || overrides[delId]) {
    delete overrides[delSlug];
    delete overrides[delId];
    await kvSet(KV_SITE_OVERRIDES_KEY, overrides);
  }

  return { ok: true, deletedId: delId, deletedSlug: delSlug };
}
