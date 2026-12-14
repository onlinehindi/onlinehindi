// Pure function (no JSON/Astro imports) so Node can test it. Used by every page.
import { CATS, CAT_ALIAS } from '../cats.js';

const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const clean = s => String(s || '')
  .replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '')
  .replace(/[ \t]+\n/g, '\n')
  .trim();
const wordCount = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export const sized = (u, w, h) => !u ? '' : String(u).replace(/width=\d+/, 'width=' + w).replace(/height=\d+/, 'height=' + h);

export function catCover(catKey) {
  const c = CATS.find(x => x.k === catKey);
  return c ? `/cats/${c.s}.svg` : '/placeholder.svg';
}

export function normalize(raw) {
  const seenSlug = new Set(), seenTitle = new Set(), out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const cat = CAT_ALIAS[r.cat] || r.cat;
    const id = String(r.id || '').replace(/[^a-zA-Z0-9]/g, '');
    if (!r.title || !id || !CATS.some(c => c.k === cat && c.k !== 'Latest')) continue;
    const slug = String(r.slug || id).replace(/[^a-zA-Z0-9-]/g, '') || id;
    const title = clean(r.title);
    const tk = norm(title);
    if (!title || seenSlug.has(slug) || seenTitle.has(tk)) continue;
    seenSlug.add(slug); seenTitle.add(tk);
    const d = new Date(r.date);
    const summary = clean(r.summary);
    const body = clean(r.body);
    const highlights = Array.isArray(r.highlights) ? r.highlights.map(clean).filter(Boolean).slice(0, 5) : [];
    const tags = Array.isArray(r.tags) ? r.tags.map(x => String(x || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 6) : [];
    const wc = wordCount(body || summary);
    const readTime = Math.max(1, Math.ceil(wc / 180));
    const rawImg = String(r.img || '');
    // Ignore legacy watermarked pollinations URLs in favor of clean category cover if needed, or keep valid photos
    const img = rawImg.includes('pollinations.ai') ? '' : rawImg;
    out.push({
      id, slug, title, summary, highlights, body, tags, wc, readTime, cat,
      date: (isNaN(d.getTime()) ? new Date(0) : d).toISOString(),
      img, ai: !!r.ai
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
