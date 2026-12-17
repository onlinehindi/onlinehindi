// Pure function (no JSON/Astro imports) so Node can test it. Used by every page and clean-news.
import { CATS, CAT_ALIAS } from '../cats.js';

const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const clean = s => String(s || '')
  .replace(/[\u0A00-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/g, '')
  .replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '')
  .replace(/(?:जानकारी\s*सामने\s*आई\s*है|बड़ी\s*खबर\s*सामने\s*आ\s*रही\s*है)[।.]?/g, '')
  .replace(/[ \t]+\n/g, '\n')
  .trim();
const wordCount = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export function endAtSentence(text, maxWords = 0) {
  const s = clean(text).replace(/\.\.\.+|…+$/g, '').trim();
  if (!s) return '';
  const words = s.split(/\s+/);
  const clipped = maxWords > 0 && words.length > maxWords ? words.slice(0, maxWords).join(' ') : s;
  const lastEnd = Math.max(clipped.lastIndexOf('।'), clipped.lastIndexOf('.'), clipped.lastIndexOf('?'), clipped.lastIndexOf('!'));
  if (lastEnd > 10) return clipped.slice(0, lastEnd + 1).trim();
  return /[.।?!]$/.test(s) ? s : s + '।';
}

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
    const safeTs = isNaN(d.getTime()) ? 0 : Math.min(d.getTime(), Date.now());
    const summary = endAtSentence(r.summary, 48);
    const body = clean(r.body);
    const impact = clean(r.impact);
    const faqs = Array.isArray(r.faqs)
      ? r.faqs.map(f => ({ q: clean(f?.q), a: clean(f?.a) })).filter(f => f.q && f.a).slice(0, 4)
      : [];
    const highlights = Array.isArray(r.highlights) ? r.highlights.map(clean).filter(Boolean).slice(0, 5) : [];
    const tags = Array.isArray(r.tags) ? r.tags.map(x => String(x || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 6) : [];
    const wc = wordCount(body || summary);
    const readTime = Math.max(1, Math.ceil(wc / 180));
    const rawImg = String(r.img || '');
    // Never hotlink pollinations.ai at page load; only keep self-hosted or valid stock URLs
    const img = rawImg.includes('pollinations.ai') ? '' : rawImg;
    out.push({
      id, slug, title, summary, highlights, body, impact, faqs, tags, wc, readTime, cat,
      date: new Date(safeTs).toISOString(),
      img, ai: !!r.ai, aiImg: !!r.aiImg, is_breaking: !!r.is_breaking,
      isManual: !!r.isManual, manualCat: r.manualCat || ''
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
