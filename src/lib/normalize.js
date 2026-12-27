// Pure function (no JSON/Astro imports) so Node can test it. Used by every page, fetch-news and clean-news.
import { CATS, CAT_ALIAS } from '../cats.js';

const STOP = new Set(['का','की','के','को','में','से','पर','ने','है','हैं','था','थे','थी','और','एक','इस','यह','वह','कि','भी','ही','कर','करने','किया','गया','गई','गए','हो','होगा','होगी','हुआ','हुई','हुए','लिए','साथ','बाद','पहले','दिया','कहा','बताया','अब','तक','तो','नहीं','रहा','रही','रहे','वालों','वाले','वाली','तहत','दौरान','हुई','वाले']);

const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const clean = s => String(s || '')
  .replace(/[\u0A00-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/g, '')
  .replace(/https?:\/\/\S+|www\.\S+/gi, '')
  .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '')
  .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '')
  .replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '')
  .replace(/(?:जानकारी\s*सामने\s*आई\s*है|बड़ी\s*खबर\s*सामने\s*आ\s*रही\s*है)[।.]?/g, '')
  .replace(/[ \t]+\n/g, '\n')
  .trim();
const wordCount = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export function tokenizeHindiTitle(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
}

export function titleSimilarity(aText, bText) {
  const A = new Set(tokenizeHindiTitle(aText));
  const B = new Set(tokenizeHindiTitle(bText));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  const jaccard = union > 0 ? inter / union : 0;
  const overlap = inter / Math.min(A.size, B.size);
  return inter >= 4 ? Math.max(jaccard, overlap * 0.95) : jaccard;
}

const SARKARI_ALLOW = /(भर्त[िी]|नौकर[िी]|वैकेंस[िी]|वैकेन्स[िी]|vacancy|vacancies|recruitment|रिक्रूटमेंट|रिक्ति|रिज?ल्ट|परिणाम|result|एडमिट\s*कार्ड|admit\s*card|प्रवेश\s*पत्र|सरकारी\s*नौकर[िी]|सरकारी\s*जॉब|योजना|आवेदन|अंतिम\s*तिथि|पात्रता|पेंशन|मुफ्त\s*राशन|निः?शुल्क\s*राशन|राशन\s*कार्ड|राशन\s*वितरण|राशन\s*योजना|अंत्योदय|उज्ज्वला|लाड़ली\s*बहना|मनरेगा|ई-श्रम|सब्सिडी|किसान\s*(?:सम्मान|निधि|क्रेडिट)|पीएम\s*(?:किसान|आवास|सूर्य|विश्वकर्मा)|छात्रवृत्त[िी]|स्कॉलरशिप|वजीफा|scholarship|परीक्षा\s*तिथि|चयन\s*सूची|चयन\s*प्रक्रिया|नोटिफिकेशन|रोजगार|आंगनवाड़ी|अग्निवीर|अप्रेंटिस|एसएससी|यूपीएससी|रेलवे\s*भर्त[िी]|आयुष्मान|वेतनमान|बेसिक\s*पे|सैलरी|पे\s*स्केल|नियुक्ति|मानदेय|कट\s*ऑफ|मेरिट\s*लिस्ट|आंसर\s*की|काउंसलिंग|सिलेबस|ऑनलाइन\s*फॉर्म|\b(?:ssc|upsc|ibps|rrb|rpf|nda|cds|ctet|uptet|tet|neet|jee|cuet|dsssb|hssc|bpsc|uppsc|rpsc|mppsc|kvs|nvs|agniveer)\b)/i;
const SARKARI_BLOCK = /(दीक्षांत|convocation|रैली|चुनाव\s*प्रचार|गठबंधन|हत्या|मारपीट|बयानबाजी|संसद\s*हंगामा|क्रिकेट|बॉलीवुड|फिल्म)/i;

export function isSarkariJobOrScheme(title = '', desc = '') {
  const txt = `${title} ${desc}`;
  if (!SARKARI_ALLOW.test(txt)) return false;
  if (SARKARI_BLOCK.test(String(title)) && !/(भर्त[िी]|नौकर[िी]|वैकेंस[िी]|एडमिट|रिज?ल्ट|आवेदन|योजना|पेंशन|राशन|छात्रवृत्त[िी]|\bssc\b|\bupsc\b|\bibps\b|\brrb\b)/i.test(String(title))) {
    return false;
  }
  return true;
}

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

const FALLBACK_MAP = {
  Desh: 'desh',
  Duniya: 'duniya',
  Delhi: 'delhi-ncr',
  Sarkari: 'jobs',
  Tech: 'tech',
  Auto: 'auto',
  Business: 'business',
  Manoranjan: 'entertainment',
  Khel: 'sports',
  Dharm: 'dharm',
};

export function isFallbackImg(src) {
  const s = String(src || '').trim();
  return !s || s.startsWith('/images/fallback/') || s.startsWith('/cats/') || s === '/placeholder.svg';
}

export function catCover(catKey) {
  const name = FALLBACK_MAP[catKey] || 'default';
  return `/images/fallback/${name}.svg`;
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
    // Deduplicate near-identical headlines across sources (0.55 similarity threshold)
    if (out.some(ex => titleSimilarity(title, ex.title) >= 0.55)) continue;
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
    const rawImg = String(r.img || r.image_url || '');
    const img = rawImg.includes('pollinations.ai') ? '' : rawImg;
    const isAiImg = !!r.aiImg || r.image_type === 'ai';
    const isOwn = !img || isFallbackImg(img);
    const imgType = isAiImg ? 'ai' : (isOwn ? 'own' : (r.image_type === 'free-stock' ? 'free-stock' : 'free-stock'));
    const imgSrc = isAiImg ? 'AI Image' : (clean(r.image_source || r.imageSource || '') || (isOwn ? 'OnlineHindi' : 'OnlineHindi'));
    const LOC_DEF = { Delhi: 'दिल्ली-NCR', Desh: 'भारत', Duniya: 'विदेश', Sarkari: 'भारत', Tech: 'टेक डेस्क', Auto: 'ऑटो डेस्क', Business: 'बाज़ार', Manoranjan: 'मुंबई', Khel: 'खेल डेस्क', Dharm: 'भारत' };
    const location = clean(r.location || '') || LOC_DEF[cat] || 'भारत';
    const deadline = (r.deadline && typeof r.deadline === 'object' && (r.deadline.scheme || r.deadline.lastDate || r.deadline.eligibility))
      ? { scheme: clean(r.deadline.scheme || ''), lastDate: clean(r.deadline.lastDate || ''), eligibility: clean(r.deadline.eligibility || '') }
      : null;
    const explainer = (r.explainer && typeof r.explainer === 'object' && (r.explainer.changed || r.explainer.impact || r.explainer.action))
      ? { changed: clean(r.explainer.changed || ''), impact: clean(r.explainer.impact || ''), action: clean(r.explainer.action || '') }
      : null;
    const rawOffUrl = String(r.jobInfo?.officialUrl || '').trim();
    const safeGovUrl = /^https:\/\/[a-z0-9.-]+\.(?:gov\.in|nic\.in|ac\.in|org\.in|ibps\.in|sbi\.co\.in)(?:\/.*)?$/i.test(rawOffUrl) ? rawOffUrl : '';
    const jobInfo = (r.jobInfo && typeof r.jobInfo === 'object' && (r.jobInfo.org || r.jobInfo.post || r.jobInfo.eligibility || r.jobInfo.dates))
      ? {
          org: clean(r.jobInfo.org || ''),
          post: clean(r.jobInfo.post || ''),
          vacancies: clean(r.jobInfo.vacancies || ''),
          eligibility: clean(r.jobInfo.eligibility || ''),
          age: clean(r.jobInfo.age || ''),
          fee: clean(r.jobInfo.fee || ''),
          dates: clean(r.jobInfo.dates || ''),
          selection: clean(r.jobInfo.selection || ''),
          officialUrl: safeGovUrl
        }
      : null;
    const techInfo = (r.techInfo && typeof r.techInfo === 'object' && (r.techInfo.brand || r.techInfo.price || r.techInfo.launch || r.techInfo.specs || r.techInfo.benefit))
      ? {
          brand: clean(r.techInfo.brand || ''),
          price: clean(r.techInfo.price || ''),
          launch: clean(r.techInfo.launch || ''),
          specs: clean(r.techInfo.specs || ''),
          benefit: clean(r.techInfo.benefit || '')
        }
      : null;
    const matchInfo = (r.matchInfo && typeof r.matchInfo === 'object' && (r.matchInfo.series || r.matchInfo.teams || r.matchInfo.venueDate || r.matchInfo.highlight || r.matchInfo.upcoming))
      ? {
          series: clean(r.matchInfo.series || ''),
          teams: clean(r.matchInfo.teams || ''),
          venueDate: clean(r.matchInfo.venueDate || ''),
          highlight: clean(r.matchInfo.highlight || ''),
          upcoming: clean(r.matchInfo.upcoming || '')
        }
      : null;
    out.push({
      id, slug, title, summary, highlights, body, impact, faqs, tags, wc, readTime, cat,
      location, deadline, explainer, jobInfo, techInfo, matchInfo,
      date: new Date(safeTs).toISOString(),
      published_at: new Date(safeTs).toISOString(),
      img, image_url: img || catCover(cat), ai: !!r.ai, aiImg: isAiImg,
      image_type: imgType,
      image_source: imgSrc,
      is_breaking: !!r.is_breaking,
      imageCredit: clean(r.imageCredit || '').replace(/^स्रोत:\s*/i, '📷 फ़ोटो: '),
      imageSource: clean(r.imageSource || ''),
      imageLicense: clean(r.imageLicense || ''),
      source: clean(r.source || ''),
      author_id: String(r.author_id || r.authorId || '').trim(),
      isManual: !!r.isManual, manualCat: r.manualCat || ''
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
