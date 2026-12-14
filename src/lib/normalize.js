// Pure function (no JSON/Astro imports) so Node can test it. Used by every page.
import { CATS, CAT_ALIAS } from '../cats.js';
const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
// removes leftovers like "पूरी खबर स्रोत पर पढ़ें।" from old saved items
const clean = s => String(s || '').replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '').replace(/[ \t]+\n/g, '\n').trim();
export const sized = (u, w, h) => !u ? '' : String(u).replace(/width=\d+/, 'width=' + w).replace(/height=\d+/, 'height=' + h);
export function normalize(raw) {
  const seenSlug = new Set(), seenTitle = new Set(), out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const cat = CAT_ALIAS[r.cat] || r.cat;
    const id = String(r.id || '').replace(/[^a-zA-Z0-9]/g, '');
    if (!r.title || !id || !CATS.some(c => c.k === cat && c.k !== 'Latest')) continue;
    const slug = String(r.slug || id).replace(/[^a-zA-Z0-9-]/g, '') || id;
    const tk = norm(r.title);
    if (seenSlug.has(slug) || seenTitle.has(tk)) continue;
    seenSlug.add(slug); seenTitle.add(tk);
    const d = new Date(r.date);
    out.push({ id, slug, title: clean(r.title), summary: clean(r.summary), body: clean(r.body), cat,
      date: (isNaN(d.getTime()) ? new Date(0) : d).toISOString(), img: r.img || '', ai: !!r.ai });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
