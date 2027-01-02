// Free Hindi News Pipeline: Source-mapped + Batch-AI categories -> 48h Jaccard dedupe -> Fact-checked AI rewrite (150-200w) -> Self-hosted WebP images
import fs from 'fs';
import { CATS, CAT_ALIAS } from '../src/cats.js';
import { endAtSentence, isSarkariJobOrScheme, titleSimilarity, catCover, isFallbackImg } from '../src/lib/normalize.js';
import { getAuthorById, resolveAuthorIdForCategory } from '../src/data/authors.js';
import { jaccard, isSaleOrAd } from './clean-news.mjs';

const GEMINI_KEYS = [...new Set(
  [process.env.GEMINI_KEY, process.env.GEMINI_KEY_2, process.env.GEMINI_KEY_3]
    .flatMap(v => String(v || '').split(/[\s,;]+/))
    .map(s => s.trim())
    .filter(Boolean)
)];
let geminiKeyIdx = 0;
const curGeminiKey = () => GEMINI_KEYS[geminiKeyIdx] || '';
const AI = GEMINI_KEYS.length > 0;
const GROQ = process.env.GROQ_KEY || '';
const PEXELS = process.env.PEXELS_KEY || '';
const UNSPLASH = process.env.UNSPLASH_KEY || '';
const PER_CAT = 3;
const DELHI_PER_CAT = 5;
const SARKARI_PER_CAT = 5;
const KHEL_PER_CAT = 4;
const DUNIYA_PER_CAT = 10;
const BACKFILL_MAX = 4;
const MAX_AI_CALLS = 32; // Hard per-run cap so free-tier quotas are never exceeded
const DEADLINE = Date.now() + 16 * 60 * 1000;
let aiCalls = 0;
let geminiBlocked = false;
let geminiConsecFails = 0;

const MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-3.1-flash-lite', 'gemini-2.0-flash'];
const file = 'src/data/news.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const SLUG_TO_CAT = Object.fromEntries(CATS.filter(c => c.k !== 'Latest').map(c => [c.s, c]));
const ALLOWED_SLUGS = Object.keys(SLUG_TO_CAT);

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const hidden = new Set(readJson('src/data/hidden.json', []));
const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const id = s => [...String(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => String(s || '')
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? dec(m[1]) : ''; };
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const stripSource = s => String(s || '')
  .replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '')
  .replace(/\b(amar\s*ujala|aaj\s*tak|bbc\s*hindi|ndtv\s*india|ndtv|live\s*hindustan|navbharat\s*times|zeenews|abp\s*news|dainik\s*bhaskar|jagran)\b/gi, '')
  .replace(/(अमर\s*उजाला|आज\s*तक|बीबीसी\s*हिंदी|एनडीटीवी|लाइव\s*हिंदुस्तान|नवभारत\s*टाइम्स|दैनिक\s*भास्कर|दैनिक\s*जागरण|जी\s*न्यूज़|एबीपी\s*न्यूज़)/g, '')
  .trim();

const old = readJson(file, []).map(n => {
  const { url, source, ...rest } = n;
  const cat = CAT_ALIAS[rest.cat] || rest.cat;
  return { ...rest, cat, slug: rest.slug || rest.id };
}).filter(n => n.id && n.title && CATS.some(c => c.k === n.cat && c.k !== 'Latest'));

const isGoodRemoteImg = u => {
  const s = String(u || '').trim();
  if (!/^https?:\/\//i.test(s) || BAD_IMG.test(s)) return false;
  // Skip tiny Google icons and competitor baked-text/logo graphic cards (Amar Ujala, Bhaskar, Jagran)
  if (/news\.google\.com|googleusercontent\.com\/.*=s(?:16|24|32|48|64)\b|gstatic\.com|amarujala\.com|bhaskarassets\.com|jagranimages\.com/i.test(s)) return false;
  return true;
};

function extractRssImage(itemXml) {
  const candidates = [
    itemXml.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1],
    itemXml.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1],
    itemXml.match(/<enclosure[^>]+type=["']image\/[^"']+["'][^>]+url=["']([^"']+)["']/i)?.[1],
    itemXml.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/i)?.[1],
    dec(tag(itemXml, 'description') + ' ' + tag(itemXml, 'content:encoded')).match(/<img[^>]+src=["']([^"']+)["']/i)?.[1],
  ];
  return candidates.find(isGoodRemoteImg) || '';
}

// Map source feed URL path or RSS <category> tag directly to the fixed 10 slugs (no brittle keyword guessing)
function mapSourceCategory(url, rssCats = []) {
  const joined = `${url || ''} ${rssCats.join(' ')}`.toLowerCase();
  if (/\/delhi(-ncr)?\/|delhi[\s-]*ncr|दिल्ली-एनसीआर/.test(joined)) return 'delhi-ncr';
  if (/\/world\/|\/international\/|\bworld\b|दुनिया|विदेश/.test(joined)) return 'duniya';
  if (/\/jobs\/|\/education\/|sarkari|सरकारी|नौकरी|जॉब्स|भर्ती/.test(joined)) return 'sarkari-yojana-jobs';
  if (/\/technology\/|\/tech\/|\btechnology\b|\btech\b|टेक्नोलॉजी|गैजेट/.test(joined)) return 'technology';
  if (/\/auto(mobiles)?\/|\bautomobile|\bauto\b|ऑटोमोबाइल/.test(joined)) return 'automobile';
  if (/\/business\/|\/markets\/|\bbusiness\b|\bmarkets?\b|बिज़नेस|कारोबार/.test(joined)) return 'business';
  if (/\/entertainment\/|\/bollywood\/|\bentertainment\b|मनोरंजन|बॉलीवुड/.test(joined)) return 'manoranjan';
  if (/\/sports\/|\/cricket\/|\bsports?\b|\bcricket\b|खेल|क्रिकेट/.test(joined)) return 'khel';
  if (/\/religion\/|\/spirituality\/|\/astrology\/|धर्म|राशिफल|ज्योतिष/.test(joined)) return 'dharm-rashifal';
  if (/\/india(-news)?\/|\/national\/|\bindia\b|\bnational\b|देश|भारत/.test(joined)) return 'desh';
  return '';
}

async function fetchRss(u, limit = 15, forcedSlug = '') {
  if (!u) return [];
  try {
    const x = await (await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) })).text();
    return [...x.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, limit).map(m => {
      const i = m[1];
      const src = i.match(/<source url="[^"]*"[^>]*>([\s\S]*?)<\/source>/);
      const sn = src ? dec(src[1]) : '';
      let t = tag(i, 'title');
      if (sn && t.endsWith(' - ' + sn)) t = t.slice(0, -(sn.length + 3));
      const d = new Date(tag(i, 'pubDate') || tag(i, 'dc:date'));
      const rawDesc = tag(i, 'description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const link = tag(i, 'link');
      const rssImg = extractRssImage(i);
      const rssCats = [...i.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map(cm => dec(cm[1]));
      const catSlug = forcedSlug || mapSourceCategory(link, rssCats);
      const safeDate = new Date(d.getTime() ? Math.min(d.getTime(), Date.now()) : Date.now()).toISOString();
      return { title: t, url: link, desc: rawDesc, date: safeDate, catSlug, rssImg };
    }).filter(a => a.title && a.url && !isSaleOrAd(a.title, a.desc));
  } catch (e) { console.log('feed error', u.slice(0, 50), e.message); return []; }
}

async function extractArticleInfo(url, fallbackDesc = '') {
  if (!url || url.includes('news.google.com')) return { text: fallbackDesc, ogImg: '' };
  let ogImg = '';
  try {
    const html = await (await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'hi-IN,hi;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(12000) })).text();
    const rawOg = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i)?.[1];
    if (isGoodRemoteImg(rawOg)) ogImg = dec(rawOg);

    for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const parsed = JSON.parse(m[1]);
        for (const item of (Array.isArray(parsed) ? parsed : [parsed])) {
          if (item?.articleBody && String(item.articleBody).length > 200) {
            return { text: dec(String(item.articleBody).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 3200), ogImg };
          }
        }
      } catch {}
    }
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(nav|header|footer|aside|noscript)[\s\S]*?<\/\1>/gi, ' ');
    const allParas = [...cleaned.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(m => dec(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
      .filter(p => p.length > 45 && !/कॉपीराइट|subscribe|सब्सक्राइब|ई-पेपर|ऐप डाउनलोड|cookie|privacy policy/i.test(p));
    const hiParas = allParas.filter(p => /[\u0900-\u097F]/.test(p));
    const paras = hiParas.length >= 2 ? hiParas : allParas.filter(p => /[a-zA-Z]/.test(p));
    if (paras.length >= 2) return { text: paras.slice(0, 14).join('\n').slice(0, 3200), ogImg };
  } catch {}
  return { text: fallbackDesc, ogImg };
}

function parseAiJson(txt) {
  const cleaned = String(txt || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned);
}

// Unified free-tier AI caller with exponential backoff on 429, Groq fallback, and per-run cap
async function callAiJson(prompt, validator) {
  if (aiCalls >= MAX_AI_CALLS) return null;
  aiCalls++;

  while (AI && !geminiBlocked) {
    const key = curGeminiKey();
    if (!key) { geminiBlocked = true; break; }
    for (const m of MODELS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' }
            }),
            signal: AbortSignal.timeout(45000)
          });
          if (res.status === 429 || res.status >= 500) {
            const backoff = 3000 * Math.pow(2, attempt); // 3s, then 6s
            console.log('gemini', m, 'key#' + (geminiKeyIdx + 1), 'status', res.status, 'backoff', backoff);
            await sleep(backoff);
            continue;
          }
          if (!res.ok) { console.log('gemini', m, 'key#' + (geminiKeyIdx + 1), 'status', res.status); break; }
          const r = await res.json();
          const j = parseAiJson(r?.candidates?.[0]?.content?.parts?.[0]?.text);
          if (validator(j)) { geminiConsecFails = 0; return j; }
          break;
        } catch (e) { console.log('gemini', m, 'err', e.message); }
      }
    }
    geminiConsecFails++;
    if (geminiConsecFails >= 2) {
      if (geminiKeyIdx + 1 < GEMINI_KEYS.length) {
        geminiKeyIdx++;
        geminiConsecFails = 0;
        console.log(`Gemini key #${geminiKeyIdx} quota/fail -> switching to backup GEMINI_KEY #${geminiKeyIdx + 1}`);
        continue;
      }
      geminiBlocked = true;
    }
    break;
  }

  if (GROQ) {
    for (const gm of ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ}`, 'User-Agent': UA },
            body: JSON.stringify({
              model: gm,
              response_format: { type: 'json_object' },
              messages: [{ role: 'user', content: prompt }]
            }),
            signal: AbortSignal.timeout(45000)
          });
          if (res.status === 429 || res.status >= 500) { console.log('groq', gm, 'status', res.status); await sleep(3000 * Math.pow(2, attempt)); continue; }
          if (!res.ok) { console.log('groq', gm, 'status', res.status); break; }
          const r = await res.json();
          const j = parseAiJson(r?.choices?.[0]?.message?.content);
          if (validator(j)) return j;
          console.log('groq', gm, 'failed quality gate');
          break;
        } catch (e) { console.log('groq', gm, 'err', e.message); }
      }
    }
  }
  return null;
}

// Batch classify uncategorized headlines in ONE single request to save free quota
async function batchClassify(items) {
  if (!items.length || (!AI && !GROQ) || aiCalls >= MAX_AI_CALLS) return {};
  const list = items.slice(0, 30).map((it, idx) => `${idx}: ${it.title}`).join('\n');
  const res = await callAiJson(
    `Classify each Hindi news headline into EXACTLY ONE category slug from this fixed list:
${ALLOWED_SLUGS.join(', ')}
Note: automobile = cars/bikes/EVs/traffic; technology = phones/AI/apps/cyber; business = markets/economy/banks; sarkari-yojana-jobs = govt schemes/exams/jobs.
Return JSON object mapping index string to slug, e.g. {"0":"desh","1":"khel"}:
${list}`,
    j => j && typeof j === 'object'
  );
  const out = {};
  if (res) {
    for (const [k, v] of Object.entries(res)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && ALLOWED_SLUGS.includes(v) && items[idx]) out[items[idx].url] = v;
    }
  }
  return out;
}

const DANGLING_RE = /(?:^|[।.\n]\s*)(?:के डिजिटल प्लेटफॉर्म|जैसे प्रतिष्ठित समाचार माध्यम|अधिक जानकारी के लिए)/i;
const HAS_ENTITY_RE = /(?:\d+|[\u0900-\u097F]{2,}\s+(?:ने|में|को|पर|से|के|की|सरकार|मंत्रालय|बैंक|कोर्ट|पुलिस|रेलवे|टीम|कंपनी))/;

function passesQualityGate(j) {
  if (!j || typeof j.title !== 'string' || typeof j.body !== 'string') return false;
  if (words(j.body) < 55) return false;
  if (DANGLING_RE.test(j.body) || DANGLING_RE.test(j.title)) return false;
  if (!HAS_ENTITY_RE.test(`${j.title} ${j.body}`)) return false;
  return true;
}

const rewrite = (a, c, contextText) => callAiJson(`तुम एक अनुभवी हिंदी समाचार संपादक हो। नीचे श्रेणी, हेडलाइन और समाचार तथ्य दिए गए हैं।
केवल JSON दो:
{
  "title": "...",
  "summary": "...",
  "highlights": ["...", "...", "..."],
  "body": "...",
  "impact": "...",
  "faqs": [
    { "q": "...", "a": "..." },
    { "q": "...", "a": "..." },
    { "q": "...", "a": "..." }
  ],
  "tags": ["...", "...", "..."],
  "deadline": { "scheme": "...", "lastDate": "...", "eligibility": "..." },
  "explainer": { "changed": "...", "impact": "...", "action": "..." },
  "jobInfo": { "org": "...", "post": "...", "vacancies": "...", "eligibility": "...", "age": "...", "fee": "...", "dates": "...", "selection": "...", "officialDomain": "..." },
  "techInfo": { "brand": "...", "price": "...", "launch": "...", "specs": "...", "benefit": "..." },
  "matchInfo": { "series": "...", "teams": "...", "venueDate": "...", "highlight": "...", "upcoming": "..." },
  "imgQuery": "...",
  "isRealEvent": true,
  "isBreaking": false
}

कड़े नियम:
- शुद्ध, स्वाभाविक भारतीय पत्रकारिता वाली हिंदी (दैनिक भास्कर / आज तक शैली) में लिखो — चाहे स्रोत हिंदी में हो या अंग्रेज़ी में (केवल देवनागरी लिपि, तमिल/गुरुमुखी/थाई अक्षर कभी मत मिलाओ)।
- मशीनी अनुवाद से सख्ती से बचो ("सुविधाजनक तरीके से", "दिलचस्प रूप से", या अजीब passive वाक्य बिल्कुल मत लिखो)।
- title: 70 अक्षरों से छोटा (लगभग 8 से 12 शब्द), सीधा, तथ्यपरक और स्पष्ट शीर्षक (Google Discover के लिए—बिना झूठे clickbait या अधूरे सस्पेंस के)। शीर्षक में संख्याएँ हमेशा अंकों में लिखो (जैसे "55 साल", "70 हजार", "10,000mAh"), शब्दों में ("पचपन साल") कभी नहीं। किसी वेबसाइट/चैनल/अखबार का नाम न हो।
- summary: 2 पूर्ण वाक्य (30-45 शब्द), हमेशा पूर्ण विराम (।) पर समाप्त हो, बीच में "..." न हो।
- highlights: 3 सटीक मुख्य बिंदु (प्रत्येक में ठोस तथ्य)।
- body: 150-200 शब्दों का सरल हिंदी समाचार लेख, अनुच्छेद ("\\n\\n" से अलग)। शुरुआत में 2 साफ़ वाक्यों की लीड लिखो जिसमें कौन, क्या, कहाँ और कब स्पष्ट हो। कम से कम 3 ठोस तथ्य शामिल करो और अंत में "खास बातें" शीर्षक के साथ 3 संक्षिप्त बुलेट बिंदु (- ...) जोड़ो।
- impact: 2 वाक्यों का स्पष्ट विश्लेषण ("इसका आप पर क्या असर होगा") — केवल दिए गए तथ्यों पर आधारित। अगर श्रेणी "दुनिया" है, तो भारत, भारतीय बाज़ार/ईंधन या आम भारतीय पर संभावित असर जरूर बताएं (बिना नया तथ्य गढ़े)।
- faqs: पाठकों के लिए 3 छोटे सवाल-जवाब (People Also Ask के लिए, 1-2 वाक्य प्रति उत्तर)।
- "जानकारी सामने आई है", "चर्चा का विषय बना है", "देखें पूरी जानकारी" जैसे खाली/अस्पष्ट वाक्य बिल्कुल मत लिखो।
- मूल शब्दों में दोबारा लिखो (कॉपी-पेस्ट नहीं), कोई नया तथ्य मत गढ़ो, और किसी स्रोत वेबसाइट/अखबार का नाम या लिंक कभी मत लिखो।
- tags: 3 छोटे हिंदी टैग (बिना # के)।
- isRealEvent: true अगर यह किसी असली व्यक्ति, स्थान या वास्तविक घटना की खबर है; false केवल अगर यह कोई सामान्य/काल्पनिक विषय है।
- isBreaking: true केवल बड़ी राष्ट्रीय/अंतरराष्ट्रीय ब्रेकिंग या आपातकालीन खबर हो, वरना false।
- deadline (वैकल्पिक): केवल सरकारी योजना/भर्ती/फॉर्म/तारीख वाली खबर हो और तथ्य में तारीख/पात्रता हो तो भरें, वरना null लिखें।
- explainer (वैकल्पिक): मुख्य नीति/नियम/बदलाव वाली खबर के लिए 3 छोटे बिंदु (changed, impact, action) भरें, वरना null लिखें।
- jobInfo (वैकल्पिक): केवल सरकारी नौकरी/भर्ती/परीक्षा/एडमिट कार्ड/रिज़ल्ट वाली खबर हो तो भरें (केवल दिए गए तथ्यों से; officialDomain जैसे ssc.gov.in, upsc.gov.in, rrbapply.gov.in), वरना null लिखें।
- techInfo (वैकल्पिक): केवल टेक्नोलॉजी/स्मार्टफोन/गैजेट/ऐप वाली खबर हो तो दिए गए तथ्यों से भरें (brand, price, launch, specs, benefit), वरना null लिखें; कोई कीमत या स्पेक्स अपनी तरफ से न गढ़ें।
- matchInfo (वैकल्पिक): केवल खेल/मैच/सीरीज/IPL/वर्ल्ड कप वाली खबर हो तो दिए गए तथ्यों से भरें (series, teams, venueDate, highlight, upcoming), वरना null लिखें; कोई स्कोर या शेड्यूल अपनी तरफ से न गढ़ें।
- imgQuery: मुख्य विषय/व्यक्ति/स्थान के 2-4 सरल अंग्रेज़ी शब्द (फोटो खोजने के लिए)।

श्रेणी: ${c.h}
हेडलाइन: ${a.title}
तथ्य:
${contextText}`, passesQualityGate);

const BAD_IMG = /\.svg|flag|logo|icon|map|emblem|seal|locator|blank|coat_of_arms|signature|diagram|chart|graph|screenshot|ui_|arrow|cartoon|pony|clipart|vector|wallpaper|banner|avatar|promo|infographic|x-ray|xray/i;

let sharpMod = undefined;
async function getSharp() {
  if (sharpMod !== undefined) return sharpMod;
  try { sharpMod = (await import('sharp')).default; } catch { sharpMod = null; }
  return sharpMod;
}

async function make16x9Webp(sh, buf, w, h, quality, isPortrait) {
  if (isPortrait) {
    const bg = await sh(buf).rotate().resize(w, h, { fit: 'cover', position: 'center' }).blur(22).modulate({ brightness: 0.45 }).toBuffer();
    const fg = await sh(buf).rotate().resize(w, h, { fit: 'inside' }).toBuffer();
    return sh(bg).composite([{ input: fg, gravity: 'center' }]).webp({ quality }).toBuffer();
  }
  return sh(buf).rotate().resize(w, h, { fit: 'cover', position: 'north' }).webp({ quality }).toBuffer();
}

async function selfHostWebp(remoteUrl, slug) {
  try {
    const res = await fetch(remoteUrl, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(15000) });
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2500) return '';
    fs.mkdirSync('public/img', { recursive: true });
    const sh = await getSharp();
    if (sh) {
      const meta = await sh(buf).rotate().metadata();
      const isPortrait = (meta.width || 0) < (meta.height || 0) * 1.15;
      // Compress under 60KB WebP at 1200x675 (Google Discover >=1200px); never crop portrait faces (blurred 16:9 frame)
      let outBuf = null;
      for (const q of [70, 58, 46, 38]) {
        outBuf = await make16x9Webp(sh, buf, 1200, 675, q, isPortrait);
        if (outBuf.length <= 60 * 1024) break;
      }
      fs.writeFileSync(`public/img/${slug}.webp`, outBuf);
      // Responsive 400w WebP variant for fast mobile srcset delivery
      try {
        const mobBuf = await make16x9Webp(sh, buf, 400, 225, 68, isPortrait);
        if (mobBuf.length > 500) fs.writeFileSync(`public/img/${slug}-400.webp`, mobBuf);
      } catch {}
      return `/img/${slug}.webp`;
    }
    const ext = /png/i.test(res.headers.get('content-type') || '') ? 'png' : 'jpg';
    fs.writeFileSync(`public/img/${slug}.${ext}`, buf);
    return `/img/${slug}.${ext}`;
  } catch { return ''; }
}

function smartWikiQuery(hintText, catKey) {
  const s = String(hintText || '').toLowerCase();
  const hasIn = /भारत|india|मोदी|modi/.test(s);
  if (hasIn && /अमेरिका|usa|trump|ट्रंप|व्हाइट हाउस/.test(s)) return 'Donald Trump';
  if (hasIn && /रूस|russia|पुतिन|putin/.test(s)) return 'Vladimir Putin';
  if (hasIn && /चीन|china|जिनपिंग/.test(s)) return 'Xi Jinping';
  if (/रूस|russia|पुतिन/.test(s) && /यूक्रेन|ukraine|जेलेंस्की/.test(s)) return 'Volodymyr Zelenskyy';
  if (/अमेरिका|usa|ट्रंप|trump/.test(s) && /चीन|china/.test(s)) return 'White House';
  if (/भाजपा|bjp|भारतीय जनता पार्टी/.test(s)) return 'Narendra Modi';
  if (/कांग्रेस|congress/.test(s)) return 'Rahul Gandhi';
  if (/सपा|समाजवादी|samajwadi/.test(s)) return 'Akhilesh Yadav';
  if (/बसपा|बहुजन|mayawati|मायावती/.test(s)) return 'Mayawati';
  if (/आम आदमी पार्टी|केजरीवाल|kejriwal/.test(s)) return 'Arvind Kejriwal';
  if (/उत्तर प्रदेश|यूपी|लखनऊ|योगी/.test(s)) return 'Lucknow';
  if (/बिहार|पटना|नीतीश/.test(s)) return 'Patna';
  if (/राजस्थान|जयपुर/.test(s)) return 'Hawa Mahal Jaipur';
  if (/बंगाल|कोलकाता|आसनसोल|ममता/.test(s)) return 'Howrah Bridge Kolkata';
  if (/महाराष्ट्र|मुंबई/.test(s)) return 'Gateway of India Mumbai';
  if (/दिल्ली|नोएडा|गाजियाबाद|गुरुग्राम|delhi/.test(s)) return 'India Gate New Delhi';
  if (/संसद|लोकसभा|राज्यसभा|सुप्रीम कोर्ट/.test(s)) return 'Parliament of India New Delhi';
  return '';
}

function buildAiPrompt(q, catKey, hintText) {
  const s = String(hintText || '').toLowerCase();
  if (/साइबर|फ्रॉड|स्कैम|रैनसमवेयर|हैक|ओटीपी|पासवर्ड|cyber|scam|hack|fraud/.test(s)) {
    return 'glowing digital padlock and cybersecurity shield over dark circuit board, clean minimalist 3D editorial graphic, no text, no faces, no logos';
  }
  if (/मुठभेड़|गोली|हत्या|वारदात|हादसा|दुर्घटना|खदान|हमला|धमाका|आतंकी|विस्फोट/.test(s)) {
    return 'police patrol car lights and security barricade at night, calm realistic documentary wide-angle scene, no people, no faces, no blood, no text';
  }
  const safeQ = String(q || 'India news').replace(/shooting|murder|killed|blood|dead|terror|attack|suicide|bomb/gi, '').trim() || 'India city skyline';
  if (catKey === 'Tech') return `${safeQ}, sleek minimalist 3D studio render, indigo tech lighting, clean gadget or AI glow, no text, no faces, no logos`;
  if (catKey === 'Auto') return `${safeQ}, modern car on clean highway, automotive studio lighting, no number plate text, no people, no logos`;
  if (catKey === 'Business') return `${safeQ}, clean financial glass desk and Indian rupee growth concept, minimal 3D editorial graphic, no text, no faces`;
  if (catKey === 'Sarkari') return 'clean Indian study desk with laptop, notebook and pen in warm daylight, realistic editorial photography style, no text, no faces';
  if (catKey === 'Khel') return `${safeQ}, cricket stadium floodlights and green pitch, wide-angle sports photography style, no recognizable faces, no text, no logos`;
  if (catKey === 'Dharm') return `${safeQ}, serene Indian temple architecture in warm golden morning light, peaceful photography style, no people, no text`;
  return `${safeQ}, realistic wide-angle architectural or symbolic documentary scene, natural lighting, no people, no recognizable faces, no text, no logos`;
}

async function resolveImage(imgQuery, slug, isRealEvent = true, catKey = '', hintText = '') {
  const q = String(imgQuery || '').trim();
  const wikiBackupQ = smartWikiQuery(hintText, catKey);
  let remoteUrl = '';
  let aiImg = false;
  let imageSource = '';
  let imageLicense = '';

  if (q) {
    // 1. Copyright-free stock & public-domain sources ONLY (Pexels / Unsplash / Wikipedia / Wikimedia Commons)
    const stockQueries = [...new Set([q, wikiBackupQ].filter(Boolean))];
    if (PEXELS) {
      for (const sq of stockQueries) {
        try {
          const j = await (await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(sq)}&orientation=landscape&per_page=1`, {
            headers: { Authorization: PEXELS }, signal: AbortSignal.timeout(8000)
          })).json();
          remoteUrl = j?.photos?.[0]?.src?.large || '';
          if (remoteUrl) { imageSource = 'Pexels'; imageLicense = 'Pexels Free License'; break; }
        } catch {}
      }
    }
    if (!remoteUrl && UNSPLASH) {
      for (const sq of stockQueries) {
        try {
          const j = await (await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(sq)}&orientation=landscape&per_page=1`, {
            headers: { Authorization: `Client-ID ${UNSPLASH}` }, signal: AbortSignal.timeout(8000)
          })).json();
          remoteUrl = j?.results?.[0]?.urls?.regular || '';
          if (remoteUrl) { imageSource = 'Unsplash'; imageLicense = 'Unsplash License'; break; }
        } catch {}
      }
    }
    const ARCHIVE_NOISE = /(?:19[0-8]\d|18\d\d|johnson|kennedy|nixon|reagan|swearing[_ -]?in|oath[_ -]?of[_ -]?office|assassination|signature|coat[_ -]?of[_ -]?arms|emblem|flag[_ -]?of|map[_ -]?of)/i;
    const qWords = q.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    const isWikiFreeLicense = async (lang, fileName) => {
      if (!fileName) return '';
      try {
        const lu = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=File:${encodeURIComponent(fileName)}&prop=imageinfo&iiprop=extmetadata&format=json`;
        const lj = await (await fetch(lu, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(6000) })).json();
        const fp = Object.values(lj?.query?.pages || {})[0];
        const lic = String(fp?.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || '').trim();
        if (/non-free|fair use|all rights reserved/i.test(lic)) return '';
        if (fp?.imagerepository === 'local' && !/^(cc|pd|public domain|cc0|gfdl|mit|bsd|attribution)/i.test(lic)) return '';
        return lic || 'CC / Public Domain';
      } catch { return ''; }
    };
    if (!remoteUrl) {
      const wikiQueries = [...new Set([q, wikiBackupQ].filter(Boolean))];
      for (const wq of wikiQueries) {
        for (const lang of ['en', 'hi']) {
          try {
            const u = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(wq)}&gsrlimit=4&prop=pageimages&piprop=thumbnail|name&pithumbsize=900&format=json`;
            const j = await (await fetch(u, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(8000) })).json();
            const pages = Object.values(j?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
            let fallbackSrc = '', fallbackLic = '';
            const wqWords = wq.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
            for (const p of pages) {
              const src = p?.thumbnail?.source || '';
              const pTitle = String(p?.title || '');
              if (ARCHIVE_NOISE.test(src) || ARCHIVE_NOISE.test(pTitle)) continue;
              if (lang === 'en' && wqWords.length && !wqWords.some(w => pTitle.toLowerCase().includes(w) || src.toLowerCase().includes(w))) continue;
              const w = p?.thumbnail?.width || 0;
              const h = p?.thumbnail?.height || 1;
              const ratio = w / h;
              if (src && !BAD_IMG.test(src) && w >= 420) {
                const lic = await isWikiFreeLicense(lang, p?.pageimage || '');
                if (!lic) continue;
                if (ratio >= 1.15) { remoteUrl = src; imageLicense = lic; break; }
                if (!fallbackSrc && ratio >= 0.75) { fallbackSrc = src; fallbackLic = lic; }
              }
            }
            if (!remoteUrl && fallbackSrc) { remoteUrl = fallbackSrc; imageLicense = fallbackLic; }
            if (remoteUrl) { imageSource = 'Wikipedia'; if (!imageLicense) imageLicense = 'CC / Public Domain'; break; }
          } catch {}
        }
        if (remoteUrl) break;
      }
    }
    if (!remoteUrl) {
      for (const wq of stockQueries) {
        try {
          const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(wq)}&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=900&format=json`;
          const j = await (await fetch(u, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(8000) })).json();
          let fallbackWm = '', fallbackLic = '';
          for (const p of Object.values(j?.query?.pages || {})) {
            const ii = p?.imageinfo?.[0];
            const uStr = ii?.url || '';
            const lic = String(ii?.extmetadata?.LicenseShortName?.value || '').trim();
            if (/non-free|fair use|all rights reserved|copyrighted/i.test(lic)) continue;
            if (ARCHIVE_NOISE.test(uStr) || ARCHIVE_NOISE.test(String(p?.title || ''))) continue;
            if (ii && /^image\/(jpeg|png|webp)$/i.test(ii.mime || '') && (ii.width || 0) >= 400 && !BAD_IMG.test(uStr)) {
              const ratio = (ii.width || 0) / (ii.height || 1);
              if (ratio >= 1.15) { remoteUrl = ii.thumburl || uStr; imageLicense = lic || 'CC / Public Domain'; break; }
              if (!fallbackWm && ratio >= 0.75) { fallbackWm = ii.thumburl || uStr; fallbackLic = lic || 'CC / Public Domain'; }
            }
          }
          if (!remoteUrl && fallbackWm) { remoteUrl = fallbackWm; imageLicense = fallbackLic; }
          if (remoteUrl) { imageSource = 'Wikimedia Commons'; if (!imageLicense) imageLicense = 'CC / Public Domain'; break; }
        } catch {}
      }
    }
    // 2. Pollinations AI fallback (category-wise clean editorial/3D/symbolic style, never depicts real faces/people)
    if (!remoteUrl) {
      const aiPrompt = buildAiPrompt(q, catKey, hintText);
      remoteUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(aiPrompt)}?width=1200&height=675&nologo=true&seed=${parseInt(slug, 36) % 9999}`;
      aiImg = true;
      imageSource = 'AI-generated illustration';
      imageLicense = 'AI-generated';
    }
  }

  if (remoteUrl && slug) {
    const localPath = await selfHostWebp(remoteUrl, slug);
    if (localPath) {
      return {
        img: localPath,
        aiImg,
        imageSource,
        imageLicense,
        imageCredit: aiImg ? 'AI-generated illustration' : (imageSource ? `📷 फ़ोटो: ${imageSource}` : ''),
      };
    }
  }
  return { img: catCover(catKey), aiImg: false, imageSource: 'OnlineHindi', imageLicense: 'Original', imageCredit: '' };
}

// 1. Fetch source-mapped category feeds + shared direct feeds
const directFeeds = await Promise.all(
  CATS.filter(c => c.au).map(c => fetchRss(c.au, 12, c.s))
);
const [bbcItems, aajtakItems, ndtvItems, pibItems] = await Promise.all([
  fetchRss('https://feeds.bbci.co.uk/hindi/rss.xml', 25),
  fetchRss('https://www.aajtak.in/rssfeeds/?id=home', 50),
  fetchRss('https://feeds.feedburner.com/ndtvkhabar-latest', 40),
  fetchRss('https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3', 8)
]);
for (const pa of pibItems) {
  pa.catSlug = isSarkariJobOrScheme(pa.title, pa.desc) ? 'sarkari-yojana-jobs' : 'desh';
}

const allShared = [...pibItems, ...bbcItems, ...aajtakItems, ...ndtvItems];
const needClassify = allShared.filter(a => !a.catSlug).slice(0, 25);
const batchMap = await batchClassify(needClassify);

const bySlug = {};
for (const c of ALLOWED_SLUGS) bySlug[c] = [];
for (const a of [...directFeeds.flat(), ...allShared]) {
  let s = a.catSlug || batchMap[a.url] || '';
  if (s === 'sarkari-yojana-jobs' && !isSarkariJobOrScheme(a.title, a.desc)) {
    s = batchMap[a.url] && batchMap[a.url] !== 'sarkari-yojana-jobs' ? batchMap[a.url] : 'desh';
  }
  if (s && bySlug[s]) bySlug[s].push(a);
}

// Reputed global agencies (BBC, DW, France24, NPR, UN News, Reuters/AP India-World + Key Powers & Neighbours) -> rewritten in neutral Hindi
const INDIA_WORLD_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(site:reuters.com OR site:apnews.com OR site:bbc.com OR site:dw.com OR site:france24.com) India (US OR Russia OR France OR Japan OR UK OR UAE OR UN) when:2d')}&hl=en-IN&gl=IN&ceid=IN:en`;
const INDIA_STRATEGIC_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(site:reuters.com OR site:apnews.com OR site:bbc.com OR site:dw.com) India (China OR Pakistan OR Bangladesh OR border OR diplomacy) when:2d')}&hl=en-IN&gl=IN&ceid=IN:en`;
const [duniyaBbcIn, duniyaReutAp, duniyaStrat, duniyaG, duniyaBbc, duniyaDw, duniyaF24, duniyaNpr, duniyaUn] = await Promise.all([
  fetchRss('https://feeds.bbci.co.uk/news/world/asia/india/rss.xml', 8, 'duniya'),
  fetchRss(INDIA_WORLD_RSS, 8, 'duniya'),
  fetchRss(INDIA_STRATEGIC_RSS, 8, 'duniya'),
  fetchRss('https://news.google.com/rss/headlines/section/topic/WORLD?hl=hi&gl=IN&ceid=IN:hi', 10, 'duniya'),
  fetchRss('https://feeds.bbci.co.uk/news/world/rss.xml', 10, 'duniya'),
  fetchRss('https://rss.dw.com/rdf/rss-en-top', 10, 'duniya'),
  fetchRss('https://www.france24.com/en/rss', 8, 'duniya'),
  fetchRss('https://feeds.npr.org/1004/rss.xml', 8, 'duniya'),
  fetchRss('https://news.un.org/feed/subscribe/en/news/all/rss.xml', 8, 'duniya')
]);
const indiaWorldItems = [...duniyaBbcIn, ...duniyaReutAp, ...duniyaStrat].map(x => ({ ...x, indiaWorld: true }));
const globalWorldItems = [...duniyaBbc, ...duniyaDw, ...duniyaF24, ...duniyaNpr, ...duniyaUn, ...duniyaG];
const mixedDuniya = [];
for (let i = 0; i < Math.max(indiaWorldItems.length, globalWorldItems.length); i++) {
  if (indiaWorldItems[i]) mixedDuniya.push(indiaWorldItems[i]);
  if (globalWorldItems[i]) mixedDuniya.push(globalWorldItems[i]);
}
bySlug['duniya'].push(...mixedDuniya);

const HIGH_SEARCH_JOBS_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(SSC OR RRB OR रेलवे OR UPSC OR IBPS OR SBI OR "दिल्ली पुलिस" OR DSSSB OR "UP पुलिस" OR CTET OR अग्निवीर) (भर्ती OR वैकेंसी OR "एडमिट कार्ड" OR रिज़ल्ट OR नोटिफिकेशन) when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
const DELHI_NCR_HYPER_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(नोएडा OR "ग्रेटर नोएडा" OR गुरुग्राम OR गाज़ियाबाद OR फरीदाबाद OR "दिल्ली मेट्रो" OR DDA) when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
const TECH_BOOST_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(AI OR "5G स्मार्टफोन" OR सैमसंग OR आईफोन OR साइबर फ्रॉड OR ISRO OR "PIB टेक्नोलॉजी") when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
const KHEL_BOOST_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('("टीम इंडिया" OR "टीम इंडिया शेड्यूल" OR "आगामी सीरीज" OR "वर्ल्ड कप" OR IPL OR BCCI OR "रोहित शर्मा" OR "विराट कोहली" OR हॉकी OR बैडमिंटन) when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
const KHEL_INTL_RSS = `https://news.google.com/rss/search?q=${encodeURIComponent('(EPL OR "Champions League" OR FIFA OR "Grand Slam" OR Wimbledon OR "Formula 1" OR Ashes OR ICC) when:2d')}&hl=en-IN&gl=IN&ceid=IN:en`;
const [highJobs, delhiHyper, techBoost, khelNat, khelBbc, khelIntl] = await Promise.all([
  fetchRss(HIGH_SEARCH_JOBS_RSS, 12, 'sarkari-yojana-jobs'),
  fetchRss(DELHI_NCR_HYPER_RSS, 10, 'delhi-ncr'),
  fetchRss(TECH_BOOST_RSS, 8, 'technology'),
  fetchRss(KHEL_BOOST_RSS, 10, 'khel'),
  fetchRss('https://feeds.bbci.co.uk/sport/rss.xml', 8, 'khel'),
  fetchRss(KHEL_INTL_RSS, 6, 'khel')
]);
bySlug['sarkari-yojana-jobs'].unshift(...highJobs.filter(a => isSarkariJobOrScheme(a.title, a.desc)));
bySlug['delhi-ncr'].unshift(...delhiHyper);
bySlug['technology'].unshift(...techBoost);
const mixedKhel = [];
const intlPool = [...khelBbc, ...khelIntl];
for (let i = 0; i < Math.max(khelNat.length, intlPool.length); i++) {
  if (khelNat[i]) mixedKhel.push(khelNat[i]);
  if (intlPool[i]) mixedKhel.push(intlPool[i]);
}
bySlug['khel'].unshift(...mixedKhel);
const HIGH_JOB_RE = /(ssc|rrb|रेलवे|upsc|ibps|sbi|पुलिस|dsssb|ctet|agniveer|अग्निवीर|ग्रुप\s*d|ntpc|cgl|chsl|mts|gd|constable|कांस्टेबल)/i;
const SUCCESS_STORY_RE = /(हासिल की.*रैंक|ऑल इंडिया रैंक|AIR\s*\d+|टॉपर|सफलता की कहानी|success story|मोटिवेशन|प्रेरणादायक|हाई कोर्ट|सुप्रीम कोर्ट|मांग|विवाद|धांधली|पेपर लीक)/i;
const jobScore = t => (HIGH_JOB_RE.test(t) ? 1 : 0) - (SUCCESS_STORY_RE.test(t) ? 2 : 0);
bySlug['sarkari-yojana-jobs'].sort((a, b) => jobScore(b.title) - jobScore(a.title));

for (const c of CATS.filter(x => x.u && bySlug[x.s].length < 4)) {
  const g = await fetchRss(c.u, 8, c.s);
  for (const a of g) {
    if (c.s === 'sarkari-yojana-jobs' && !isSarkariJobOrScheme(a.title, a.desc)) continue;
    bySlug[c.s].push(a);
  }
}

const cutoff7d = Date.now() - 7 * 24 * 3600 * 1000;
const recent7d = old.filter(n => (new Date(n.date).getTime() || 0) >= cutoff7d);
const seenUrlKey = new Set(old.map(n => n.urlKey || n.id));
const seenSourceUrl = new Set(old.map(n => n.sourceUrl).filter(Boolean));
const seenT = new Set(old.map(n => norm(n.title)));
const fresh = [];
let stop = false;

const FETCH_ORDER = ['desh', 'duniya', 'delhi-ncr', 'sarkari-yojana-jobs', 'khel', 'technology', 'automobile', 'business', 'manoranjan', 'dharm-rashifal'];
const orderedCats = CATS.filter(x => x.k !== 'Latest').sort((a, b) => {
  const ia = FETCH_ORDER.indexOf(a.s), ib = FETCH_ORDER.indexOf(b.s);
  return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
});
for (const c of orderedCats) {
  if (stop) break;
  const catQuota = c.s === 'duniya' ? DUNIYA_PER_CAT : (c.s === 'delhi-ncr' ? DELHI_PER_CAT : (c.s === 'sarkari-yojana-jobs' ? SARKARI_PER_CAT : (c.s === 'khel' ? KHEL_PER_CAT : PER_CAT)));
  let n = 0;
  for (const a of (bySlug[c.s] || [])) {
    if (n >= catQuota) break;
    if (Date.now() > DEADLINE || aiCalls >= MAX_AI_CALLS) { stop = true; break; }
    const uKey = id(a.url);
    const rk = norm(a.title);
    if (!a.title || seenUrlKey.has(uKey) || seenSourceUrl.has(a.url) || seenT.has(rk) || hidden.has(uKey)) continue;

    // Cross-category 7-day duplicate check BEFORE calling Gemini (>= 0.55 overlap)
    const isFuzzyDup = [...recent7d, ...fresh].some(ex => Math.max(jaccard(a.title, ex.title), titleSimilarity(a.title, ex.title)) >= 0.55);
    if (isFuzzyDup) continue;

    if ((!AI || geminiBlocked) && !GROQ) { stop = true; break; }
    const { text: contextText } = await extractArticleInfo(a.url, a.desc);
    const fullContext = String(contextText || a.desc || a.title || '').trim();
    if (fullContext.length < 90) continue;

    await sleep(3500);
    const r = await rewrite(a, c, fullContext);
    if (!r) { console.log('skip (AI failed):', a.title.slice(0, 40)); continue; }

    const t = stripSource(r.title || a.title);
    const s = endAtSentence(stripSource(r.summary), 48);
    const b = stripSource(r.body);
    const impact = stripSource(r.impact || '');
    const faqs = Array.isArray(r.faqs)
      ? r.faqs.map(x => ({ q: stripSource(x?.q || ''), a: stripSource(x?.a || '') })).filter(x => x.q && x.a).slice(0, 3)
      : [];
    const hl = Array.isArray(r.highlights) ? r.highlights.map(stripSource).filter(Boolean).slice(0, 4) : [];
    const tags = Array.isArray(r.tags) ? r.tags.map(x => String(x || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 5) : [];
    if (a.indiaWorld && !tags.includes('भारत-विदेश')) tags.unshift('भारत-विदेश');
    const deadline = (r.deadline && typeof r.deadline === 'object' && (r.deadline.scheme || r.deadline.lastDate || r.deadline.eligibility))
      ? { scheme: stripSource(r.deadline.scheme || ''), lastDate: stripSource(r.deadline.lastDate || ''), eligibility: stripSource(r.deadline.eligibility || '') }
      : null;
    const explainer = (r.explainer && typeof r.explainer === 'object' && (r.explainer.changed || r.explainer.impact || r.explainer.action))
      ? { changed: stripSource(r.explainer.changed || ''), impact: stripSource(r.explainer.impact || ''), action: stripSource(r.explainer.action || '') }
      : null;
    const rawDom = String(r.jobInfo?.officialDomain || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim().toLowerCase();
    const safeGovUrl = /^[a-z0-9.-]+\.(?:gov\.in|nic\.in|ac\.in|org\.in|ibps\.in|sbi\.co\.in)$/.test(rawDom) ? `https://${rawDom}/` : '';
    const jobInfo = (r.jobInfo && typeof r.jobInfo === 'object' && (r.jobInfo.org || r.jobInfo.post || r.jobInfo.eligibility || r.jobInfo.dates))
      ? {
          org: stripSource(r.jobInfo.org || ''),
          post: stripSource(r.jobInfo.post || ''),
          vacancies: stripSource(r.jobInfo.vacancies || ''),
          eligibility: stripSource(r.jobInfo.eligibility || ''),
          age: stripSource(r.jobInfo.age || ''),
          fee: stripSource(r.jobInfo.fee || ''),
          dates: stripSource(r.jobInfo.dates || ''),
          selection: stripSource(r.jobInfo.selection || ''),
          officialUrl: safeGovUrl
        }
      : null;
    const techInfo = (r.techInfo && typeof r.techInfo === 'object' && (r.techInfo.brand || r.techInfo.price || r.techInfo.launch || r.techInfo.specs || r.techInfo.benefit))
      ? {
          brand: stripSource(r.techInfo.brand || ''),
          price: stripSource(r.techInfo.price || ''),
          launch: stripSource(r.techInfo.launch || ''),
          specs: stripSource(r.techInfo.specs || ''),
          benefit: stripSource(r.techInfo.benefit || '')
        }
      : null;
    const matchInfo = (r.matchInfo && typeof r.matchInfo === 'object' && (r.matchInfo.series || r.matchInfo.teams || r.matchInfo.venueDate || r.matchInfo.highlight || r.matchInfo.upcoming))
      ? {
          series: stripSource(r.matchInfo.series || ''),
          teams: stripSource(r.matchInfo.teams || ''),
          venueDate: stripSource(r.matchInfo.venueDate || ''),
          highlight: stripSource(r.matchInfo.highlight || ''),
          upcoming: stripSource(r.matchInfo.upcoming || '')
        }
      : null;
    const { img, aiImg, imageCredit, imageSource, imageLicense } = await resolveImage(r.imgQuery || c.k, uKey, r.isRealEvent !== false, c.k, `${a.title} ${t}`);

    seenUrlKey.add(uKey); seenSourceUrl.add(a.url); seenT.add(rk); seenT.add(norm(t)); n++;
    const finalCat = (c.k === 'Sarkari' && !isSarkariJobOrScheme(t, `${s} ${b}`)) ? 'Desh' : c.k;
    fresh.push({
      id: uKey, slug: uKey, urlKey: uKey, sourceUrl: a.url, rk, title: t, summary: s, highlights: hl, body: b, impact, faqs, tags,
      ...(deadline ? { deadline } : {}),
      ...(explainer ? { explainer } : {}),
      ...(jobInfo ? { jobInfo } : {}),
      ...(techInfo ? { techInfo } : {}),
      ...(matchInfo ? { matchInfo } : {}),
      cat: finalCat, author_id: resolveAuthorIdForCategory(finalCat), date: a.date, published_at: a.date, ai: true,
      img, image_url: img || catCover(finalCat), aiImg,
      image_type: aiImg ? 'ai' : (isFallbackImg(img) ? 'own' : 'free-stock'),
      image_source: aiImg ? 'AI Image' : (imageSource || 'OnlineHindi'),
      imageCredit: aiImg ? 'AI Image' : imageCredit, imageSource, imageLicense, is_breaking: !!r.isBreaking
    });
    console.log(`+ [${c.s}] (${words(b)}w) ${t.slice(0, 50)}`);
  }
}

// Self-host legacy remote images without touching valid content
let backfilled = 0;
const upgradedOld = [];
for (const item of old) {
  const validAuthorId = getAuthorById(item.author_id)?.id || resolveAuthorIdForCategory(item.cat);
  if (backfilled < BACKFILL_MAX && item.img && item.img.startsWith('http') && !item.img.includes('pollinations.ai')) {
    const localPath = await selfHostWebp(item.img, item.slug);
    backfilled++;
    upgradedOld.push({ ...item, author_id: validAuthorId, img: localPath || '' });
  } else {
    upgradedOld.push({ ...item, author_id: validAuthorId, summary: endAtSentence(item.summary, 48) });
  }
}

const out = [...fresh, ...upgradedOld]
  .filter(n => !hidden.has(n.id))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 300);

fs.writeFileSync(file, JSON.stringify(out, null, 1));
try { fs.writeFileSync('.fresh.json', JSON.stringify(fresh.map(x => x.slug))); } catch {}
try {
  if (fs.existsSync('public/img')) {
    const activeSlugs = new Set(out.map(x => x.slug));
    for (const fn of fs.readdirSync('public/img')) {
      if (fn.startsWith('upload-') || fn.startsWith('manual-')) continue;
      if (!activeSlugs.has(fn.replace(/(?:-400)?\.[^.]+$/, ''))) fs.unlinkSync(`public/img/${fn}`);
    }
  }
} catch {}
console.log('saved', out.length, 'new', fresh.length, 'aiCalls', aiCalls);
