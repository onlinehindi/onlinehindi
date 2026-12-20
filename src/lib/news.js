import fs from 'node:fs';
import path from 'node:path';
import raw from '../data/news.json';
import { normalize, sized, catCover, isFallbackImg, titleSimilarity } from './normalize.js';
import { loadManualPosts } from './manual.js';

export { isFallbackImg };
export const hasRealPhoto = n => Boolean(n?.img) && !isFallbackImg(n.img);

export function dedupeArticles(list = []) {
  const out = [];
  for (const cand of Array.isArray(list) ? list : []) {
    if (!cand || !cand.title) continue;
    const matchIdx = out.findIndex(
      ex => ex.slug === cand.slug || titleSimilarity(ex.title, cand.title) >= 0.55
    );
    if (matchIdx === -1) {
      out.push(cand);
    } else if (!hasRealPhoto(out[matchIdx]) && hasRealPhoto(cand)) {
      out[matchIdx] = cand;
    }
  }
  return out;
}

const manualItems = loadManualPosts();
export const items = dedupeArticles(normalize([...manualItems, ...(Array.isArray(raw) ? raw : [])]));
export const newsPath = n => `/news/${n.slug}/`;
export const catPath = c => `/category/${c.s}/`;
export const imgSized = sized;
export const coverImg = (n, w = 600, h = 340) => (n?.img ? sized(n.img, w, h) : catCover(n?.cat));

export const CARD_IMG_SIZES = '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 380px';
export const HERO_IMG_SIZES = '(max-width: 900px) 100vw, 760px';

/** Build zero-404 responsive srcset (400w, 800w, 1200w) for local WebP or resizable remote images. */
export function imgSrcSet(n) {
  const src = String(n?.img || '').trim();
  if (!src || isFallbackImg(src)) return undefined;
  if (/^\/img\/[^/]+\.webp$/i.test(src)) {
    const src400 = src.replace(/\.webp$/i, '-400.webp');
    const has400 = fs.existsSync(path.join(process.cwd(), 'public', src400.slice(1)));
    return `${has400 ? src400 : src} 400w, ${src} 800w, ${src} 1200w`;
  }
  const s400 = sized(src, 400, 225);
  const s800 = sized(src, 800, 450);
  const s1200 = sized(src, 1200, 675);
  return `${s400} 400w, ${s800} 800w, ${s1200} 1200w`;
}

export const tickerItems = (n = 6) => {
  const breaking = items.filter(x => x.is_breaking);
  const pool = dedupeArticles(breaking.length ? [...breaking, ...items] : items);
  const uniq = [];
  for (const cand of pool) {
    if (uniq.some(u => u.slug === cand.slug || titleSimilarity(u.title, cand.title) >= 0.55)) continue;
    uniq.push(cand);
    if (uniq.length >= n) break;
  }
  return uniq;
};
