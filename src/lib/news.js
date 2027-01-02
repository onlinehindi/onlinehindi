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

import { resolveManualCat } from './manual.js';

function loadAdminState() {
  try {
    const p = path.join(process.cwd(), 'data', 'admin-state.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')) || {};
  } catch {}
  return {};
}

const adminState = loadAdminState();
const manDeleted = new Set(Array.isArray(adminState['oh:manual:deleted']) ? adminState['oh:manual:deleted'] : []);
const siteDeleted = new Set(Array.isArray(adminState['oh:site:deleted']) ? adminState['oh:site:deleted'] : []);
const siteOverrides = (adminState['oh:site:overrides'] && typeof adminState['oh:site:overrides'] === 'object') ? adminState['oh:site:overrides'] : {};
const kvManualPosts = (Array.isArray(adminState['oh:manual:posts']) ? adminState['oh:manual:posts'] : [])
  .filter(p => p && p.status !== 'draft' && !manDeleted.has(p.id) && !manDeleted.has(p.slug))
  .map(p => ({ ...p, cat: p.catKey || resolveManualCat(p.category || p.cat), body: p.content || p.body || '', img: p.image || p.img || '', isManual: true }));

const manualItems = loadManualPosts();
const mergedSite = (Array.isArray(raw) ? raw : [])
  .filter(n => !siteDeleted.has(n.slug || n.id) && !siteDeleted.has(n.id))
  .map(n => {
    const ov = siteOverrides[n.slug || n.id] || siteOverrides[n.id];
    if (!ov) return n;
    if (ov.status === 'draft') return null;
    return { ...n, title: ov.title || n.title, summary: ov.summary || n.summary, body: ov.content || n.body, img: ov.image !== undefined ? ov.image : n.img, cat: ov.catKey || n.cat, tags: Array.isArray(ov.tags) && ov.tags.length ? ov.tags : n.tags };
  })
  .filter(Boolean);

export const items = dedupeArticles(normalize([...kvManualPosts, ...manualItems, ...mergedSite]));
export const newsPath = n => `/news/${n.slug}/`;
export const catPath = c => `/category/${c.s}/`;
export const imgSized = sized;
export const coverImg = (n, w = 600, h = 340) => (n?.img ? sized(n.img, w, h) : catCover(n?.cat));

export const CARD_IMG_SIZES = '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 380px';
export const HERO_IMG_SIZES = '(max-width: 900px) 100vw, 760px';

/** Build zero-404 responsive srcset (400w, 800w, 1200w) for local WebP or resizable remote images. */
export function imgSrcSet(n, preferSmall = false) {
  const src = String(n?.img || '').trim();
  if (!src || isFallbackImg(src)) return undefined;
  if (/^\/img\/[^/]+\.webp$/i.test(src)) {
    const src400 = src.replace(/\.webp$/i, '-400.webp');
    const has400 = fs.existsSync(path.join(process.cwd(), 'public', src400.slice(1)));
    if (preferSmall && has400) return `${src400} 600w, ${src} 1200w`;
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

const MEGA_TOPICS = [
  { label: 'ईरान-इज़राइल-अमेरिका संकट', re: /(ईरान|तेहरान|इज़राइल|इजराइल|नेतन्याहू|हिज़्बुल्लाह|हमास|होर्मुज|खामेनेई|मोजतबा|b-1b|मदर ऑफ ऑल|ऑपरेशन.*ट्रू)/i },
  { label: 'रूस-यूक्रेन युद्ध अपडेट', re: /(रूस|यूक्रेन|पुतिन|जेलेंस्की|कीव|मॉस्को)/i },
  { label: 'केंद्रीय बजट व टैक्स अपडेट', re: /(बजट|निर्मला सीतारमण|इनकम टैक्स|आयकर स्लैब|वित्त मंत्री)/i },
  { label: 'चुनाव लाइव अपडेट्स', re: /(विधानसभा चुनाव|लोकसभा चुनाव|मतदान|चुनाव आयोग|एग्ज़िट पोल|मतगणना)/i }
];

/**
 * Group a dominant breaking mega-topic (>=3 recent stories) so only 1 main story
 * stays in the primary feed and all related updates appear in a separate Live Updates box.
 * Also caps any other repeated topic on the homepage to max 2 cards.
 */
export function clusterLiveTopic(list = []) {
  const full = Array.isArray(list) ? list : [];
  const recent = full.slice(0, 40);
  let live = null;
  let allTopicSlugs = new Set();
  for (const t of MEGA_TOPICS) {
    const recentHits = recent.filter(n => t.re.test(`${n.title || ''} ${(n.tags || []).join(' ')}`));
    if (recentHits.length >= 3) {
      const allHits = full.filter(n => t.re.test(`${n.title || ''} ${(n.tags || []).join(' ')}`));
      const main = recentHits.find(hasRealPhoto) || recentHits[0];
      const others = allHits.filter(n => n.slug !== main.slug);
      if (others.length >= 2) {
        live = { label: t.label, main, updates: others.slice(0, 8) };
        allTopicSlugs = new Set(others.map(u => u.slug));
        break;
      }
    }
  }
  const feed = [];
  for (const cand of full) {
    if (allTopicSlugs.has(cand.slug)) continue;
    const simCount = feed.slice(0, 24).filter(ex => titleSimilarity(ex.title, cand.title) >= 0.35).length;
    if (simCount >= 2 && feed.length < 24) continue;
    feed.push(cand);
  }
  return { live, feed };
}
