// Manual posts storage layer: safely merges bundled /data/manual-posts.json + Vercel KV
// Strictly isolated from automatic RSS news (src/data/news.json is NEVER touched or deleted).
import fs from 'fs';
import path from 'path';
import { kvGet, kvSet } from './kv.js';
import { stripJsonComments, slugifyManual, autoSummary, resolveManualCat } from '../../src/lib/manual.js';

const KV_POSTS_KEY = 'oh:manual:posts';
const KV_DELETED_KEY = 'oh:manual:deleted';

export const ALLOWED_MANUAL_CATS = ['राजनीति', 'खेल', 'मनोरंजन', 'तकनीक', 'व्यापार', 'अन्य'];

function readBundledManual() {
  const candidates = [
    path.join(process.cwd(), 'data', 'manual-posts.json'),
    path.resolve(process.cwd(), '..', 'data', 'manual-posts.json'),
  ];
  for (const fp of candidates) {
    try {
      if (!fs.existsSync(fp)) continue;
      const arr = JSON.parse(stripJsonComments(fs.readFileSync(fp, 'utf8')) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }
  return [];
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
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map(t => String(t || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 8)
    : String(raw.tags || '').split(',').map(t => t.replace(/^#/, '').trim()).filter(Boolean).slice(0, 8);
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
      updatedAt: new Date().toISOString(),
    },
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

export async function createOrUpdateManualPost(payload, isEdit = false) {
  const kvPosts = (await kvGet(KV_POSTS_KEY)) || [];
  const all = await listManualPosts({ includeDrafts: true });
  const existing = isEdit && payload.id ? all.find(p => p.id === payload.id || p.slug === payload.id) : null;

  if (isEdit && !existing) return { ok: false, error: 'यह मैनुअल लेख नहीं मिला।' };

  const { post, error } = normalizeManualRecord(payload, existing);
  if (error) return { ok: false, error };

  // Avoid duplicate slugs across different manual IDs
  const conflict = all.find(p => p.slug === post.slug && p.id !== post.id);
  if (conflict) {
    post.slug = `${post.slug}-${Date.now().toString(36).slice(-4)}`;
  }

  const nextKv = (Array.isArray(kvPosts) ? kvPosts : []).filter(p => p.id !== post.id);
  nextKv.unshift(post);
  await kvSet(KV_POSTS_KEY, nextKv);

  // If previously deleted ID was recreated, clear from tombstone
  const deleted = (await kvGet(KV_DELETED_KEY)) || [];
  if (Array.isArray(deleted) && (deleted.includes(post.id) || deleted.includes(post.slug))) {
    await kvSet(KV_DELETED_KEY, deleted.filter(x => x !== post.id && x !== post.slug));
  }

  return { ok: true, post };
}

export async function deleteManualPost(idOrSlug) {
  const key = String(idOrSlug || '').trim();
  if (!key) return { ok: false, error: 'Post ID आवश्यक है।' };

  const all = await listManualPosts({ includeDrafts: true });
  const target = all.find(p => p.id === key || p.slug === key);
  if (!target) return { ok: false, error: 'केवल मौजूदा मैनुअल लेख ही हटाए जा सकते हैं।' };

  const kvPosts = (await kvGet(KV_POSTS_KEY)) || [];
  const nextKv = (Array.isArray(kvPosts) ? kvPosts : []).filter(p => p.id !== target.id && p.slug !== target.slug);
  await kvSet(KV_POSTS_KEY, nextKv);

  const deleted = (await kvGet(KV_DELETED_KEY)) || [];
  const nextDel = [...new Set([...(Array.isArray(deleted) ? deleted : []), target.id, target.slug])];
  await kvSet(KV_DELETED_KEY, nextDel);

  return { ok: true, deletedId: target.id };
}
