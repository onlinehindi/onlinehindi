// Shared Hindi tokenization, Jaccard similarity (48h dedupe), sale/ad filter, and one-time cleanup for news.json
import fs from 'fs';
import { CATS, CAT_ALIAS } from '../src/cats.js';
import { endAtSentence, isSarkariJobOrScheme, titleSimilarity } from '../src/lib/normalize.js';
import { getAuthorById, resolveAuthorIdForCategory } from '../src/data/authors.js';

const STOP = new Set(['का','की','के','को','में','से','पर','ने','है','हैं','था','थे','थी','और','एक','इस','यह','वह','कि','भी','ही','कर','करने','किया','गया','गई','गए','हो','होगा','होगी','हुआ','हुई','हुए','लिए','साथ','बाद','पहले','दिया','कहा','बताया','अब','तक','तो','नहीं','रहा','रही','रहे','वालों','वाले','वाली']);

export function tokenizeHi(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOP.has(w));
}

export function jaccard(aText, bText) {
  const A = new Set(tokenizeHi(aText));
  const B = new Set(tokenizeHi(bText));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function isSaleOrAd(title, desc = '') {
  const t = `${title} ${desc}`.toLowerCase();
  const hasPrice = /(₹|rs\.?|रुपये|लाख|हज़ार)\s*\d+/i.test(t) || /\d+\s*(लाख|हजार)\s*(में\s*उपलब्ध|रुपये\s*में)/i.test(t);
  const saleTerms = /(में\s*उपलब्ध|बंपर\s*डिस्काउंट|भारी\s*छूट|ऑन\s*रोड\s*प्राइस|खरीदने\s*का\s*मौका|डील\s*ऑफ\s*द\s*डे|एक्स-शोरूम\s*कीमत\s*पर\s*बिक|emi\s*पर\s*घर\s*लाएं|amazon\s*sale|flipkart\s*sale|best\s*deal)/i.test(t);
  const adListing = /\b(for sale|buy now|limited offer|cashback offer|flat \d+% off)\b/i.test(t);
  // Filter obvious car/product promotional listings (e.g. "2024 Toyota Camry ₹31 लाख में उपलब्ध")
  if (adListing) return true;
  if (hasPrice && saleTerms && !/(बजट|सरकार|आरबीआई|जुर्माना|घोटाला|टैक्स|वेतन|महंगाई|योजना)/.test(t)) return true;
  return false;
}

export function cleanNewsArray(raw) {
  const sorted = [...(Array.isArray(raw) ? raw : [])]
    .map(n => {
      let cat = CAT_ALIAS[n.cat] || n.cat;
      if (cat === 'Sarkari' && !isSarkariJobOrScheme(n.title, `${n.summary || ''} ${n.body || ''}`)) {
        cat = 'Desh';
      }
      const author_id = getAuthorById(n.author_id)?.id || resolveAuthorIdForCategory(cat);
      return { ...n, cat, author_id };
    })
    .filter(n => n.id && n.title && CATS.some(c => c.k === n.cat && c.k !== 'Latest'))
    .filter(n => !isSaleOrAd(n.title, n.summary))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const kept = [];
  const seenIds = new Set();
  const seenUrlKeys = new Set();
  let dupesRemoved = 0;
  let summariesFixed = 0;

  for (const item of sorted) {
    const uKey = item.urlKey || item.id;
    if (seenIds.has(item.id) || (item.urlKey && seenUrlKeys.has(item.urlKey))) {
      dupesRemoved++; continue;
    }
    const itemTime = new Date(item.date).getTime() || 0;
    const isDup = kept.some(k => {
      const kTime = new Date(k.date).getTime() || 0;
      const within7d = Math.abs(itemTime - kTime) <= 7 * 24 * 3600 * 1000;
      return Math.max(jaccard(item.title, k.title), titleSimilarity(item.title, k.title)) >= (within7d ? 0.55 : 0.62);
    });
    if (isDup) { dupesRemoved++; continue; }

    const fixedSummary = endAtSentence(item.summary, 48);
    if (fixedSummary !== (item.summary || '')) summariesFixed++;

    seenIds.add(item.id);
    if (item.urlKey) seenUrlKeys.add(item.urlKey);
    kept.push({ ...item, summary: fixedSummary });
  }
  return { kept, dupesRemoved, summariesFixed };
}

// Run as CLI script (`node scripts/clean-news.mjs`)
if (process.argv[1] && process.argv[1].endsWith('clean-news.mjs')) {
  const file = 'src/data/news.json';
  let raw = [];
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const { kept, dupesRemoved, summariesFixed } = cleanNewsArray(raw);
  if (raw.length) fs.writeFileSync(file, JSON.stringify(kept, null, 1));
  console.log(`clean-news: kept=${kept.length}, dupesRemoved=${dupesRemoved}, summariesFixed=${summariesFixed}`);
}
