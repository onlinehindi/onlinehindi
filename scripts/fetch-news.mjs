// Multi-source Hindi RSS + full article extraction -> Gemini writes 300-450w Hindi article + highlights -> Watermark-free Wikimedia/Pexels image
import fs from 'fs';
import { CATS, CAT_ALIAS } from '../src/cats.js';

const AI = process.env.GEMINI_KEY;
const GROQ = process.env.GROQ_KEY || '';
const PEXELS = process.env.PEXELS_KEY || '';
const UNSPLASH = process.env.UNSPLASH_KEY || '';
const PER_CAT = 3;
const BACKFILL_MAX = 6;
const DEADLINE = Date.now() + 16 * 60 * 1000;
let aiFails = 0;

// Free-tier compatible Flash models (do NOT pass temperature/top_p for 3.6+/3.8 compatibility)
const MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];
const file = 'src/data/news.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const hidden = new Set(readJson('src/data/hidden.json', []));
const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const id = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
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

// Preserve old items cleanly
const old = readJson(file, []).map(n => {
  const { url, source, sourceUrl, ...rest } = n;
  const cat = CAT_ALIAS[rest.cat] || rest.cat;
  return { ...rest, cat, slug: rest.slug || rest.id };
}).filter(n => n.id && n.title && CATS.some(c => c.k === n.cat && c.k !== 'Latest'));

function classifyByUrlOrText(url, title) {
  const u = (url || '').toLowerCase();
  if (u.includes('/delhi') || u.includes('/ncr') || /दिल्ली|नोएडा|गाज़ियाबाद|गुरुग्राम|फरीदाबाद/.test(title)) return 'Delhi';
  if (u.includes('/world') || u.includes('/international')) return 'Duniya';
  if (u.includes('/jobs') || u.includes('/education') || /सरकारी योजना|भर्ती|नौकरी|रिजल्ट|एडमिट कार्ड/.test(title)) return 'Sarkari';
  if (u.includes('/technology') || u.includes('/tech')) return 'Tech';
  if (u.includes('/auto')) return 'Auto';
  if (u.includes('/business') || u.includes('/markets')) return 'Business';
  if (u.includes('/entertainment') || u.includes('/bollywood')) return 'Manoranjan';
  if (u.includes('/sports') || u.includes('/cricket')) return 'Khel';
  if (u.includes('/religion') || u.includes('/spirituality') || u.includes('/astrology')) return 'Dharm';
  if (u.includes('/india')) return 'Desh';
  return '';
}

async function fetchRss(u, limit = 15) {
  if (!u) return [];
  try {
    const x = await (await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) })).text();
    return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit).map(m => {
      const i = m[1];
      const src = i.match(/<source url="[^"]*"[^>]*>([\s\S]*?)<\/source>/);
      const sn = src ? dec(src[1]) : '';
      let t = tag(i, 'title');
      if (sn && t.endsWith(' - ' + sn)) t = t.slice(0, -(sn.length + 3));
      const d = new Date(tag(i, 'pubDate'));
      const rawDesc = tag(i, 'description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const link = tag(i, 'link');
      return { title: t, url: link, desc: rawDesc, date: (d.getTime() ? d : new Date()).toISOString() };
    }).filter(a => a.title && a.url);
  } catch (e) { console.log('feed error', u.slice(0, 50), e.message); return []; }
}

async function extractArticleText(url, fallbackDesc = '') {
  if (!url || url.includes('news.google.com')) return fallbackDesc;
  try {
    const html = await (await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'hi-IN,hi;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(12000) })).text();
    // 1. Try JSON-LD articleBody
    const ldMatches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1]);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          if (item?.articleBody && String(item.articleBody).length > 200) {
            return dec(String(item.articleBody).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 3200);
          }
        }
      } catch {}
    }
    // 2. Fallback: extract clean Hindi <p> tags
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(nav|header|footer|aside|noscript)[\s\S]*?<\/\1>/gi, ' ');
    const paras = [...cleaned.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(m => dec(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
      .filter(p => p.length > 45 && /[\u0900-\u097F]/.test(p) && !/कॉपीराइट|subscribe|सब्सक्राइब|ई-पेपर|ऐप डाउनलोड/i.test(p));
    if (paras.length >= 2) return paras.slice(0, 14).join('\n').slice(0, 3200);
  } catch {}
  return fallbackDesc;
}

function parseGeminiJson(txt) {
  const cleaned = String(txt || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned);
}

async function gemini(prompt, minWords = 150) {
  if (AI) {
    for (const m of MODELS) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${AI}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          }),
          signal: AbortSignal.timeout(45000)
        });
        if (res.status === 429 || res.status >= 500) { await sleep(6000); continue; }
        if (!res.ok) { console.log('gemini', m, 'status', res.status); continue; }
        const r = await res.json();
        const rawText = r?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) continue;
        const j = parseGeminiJson(rawText);
        if (j && typeof j.title === 'string' && typeof j.body === 'string' && words(j.body) >= minWords) return j;
        console.log('gemini', m, 'weak output words:', words(j?.body));
      } catch (e) { console.log('gemini', m, 'error', e.message); }
    }
  }
  // Optional zero-interference Groq free fallback if GROQ_KEY secret is configured
  if (GROQ) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ}` },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }]
        }),
        signal: AbortSignal.timeout(45000)
      });
      if (res.ok) {
        const r = await res.json();
        const j = parseGeminiJson(r?.choices?.[0]?.message?.content);
        if (j && typeof j.title === 'string' && typeof j.body === 'string' && words(j.body) >= minWords) return j;
      }
    } catch (e) { console.log('groq error', e.message); }
  }
  return null;
}

const rewrite = (a, c, contextText) => gemini(`तुम एक अनुभवी हिंदी समाचार संपादक हो। नीचे श्रेणी, खबर की हेडलाइन और वास्तविक समाचार तथ्य दिए गए हैं।
इन तथ्यों के आधार पर एक बिल्कुल नया, मौलिक, विस्तृत और पठनीय हिंदी समाचार लेख लिखो।

सिर्फ JSON दो (कोई अतिरिक्त टेक्स्ट नहीं):
{
  "title": "...",
  "summary": "...",
  "highlights": ["...", "...", "..."],
  "body": "...",
  "tags": ["...", "...", "..."],
  "imgQuery": "..."
}

नियम:
- title: आकर्षक और सरल हिंदी शीर्षक (90 अक्षर तक)। किसी वेबसाइट, चैनल या अखबार का नाम न हो।
- summary: 30-45 शब्दों का सटीक सारांश (होमपेज कार्ड के लिए)।
- highlights: 3 या 4 छोटे, सटीक बुलेट पॉइंट (प्रत्येक 10-18 शब्द) जो खबर की मुख्य बातें बताएं।
- body: **300 से 450 शब्दों** का पूरा, विस्तृत हिंदी समाचार लेख। 4 से 5 छोटे अनुच्छेदों में लिखो, प्रत्येक अनुच्छेद एक खाली लाइन ("\\n\\n") से अलग हो। इसमें घटना का पूरा विवरण, प्रमुख बिंदु, पृष्ठभूमि और आम लोगों/क्षेत्र पर इसका असर स्पष्ट लिखो।
- भाषा सरल, स्वाभाविक और पत्रकारिता की शैली में हो; किसी स्रोत के वाक्य हूबहू कॉपी मत करो।
- कोई नया नाम, आंकड़ा, तारीख या दावा खुद मत गढ़ो — केवल दिए गए विवरण और पक्की सामान्य पृष्ठभूमि का उपयोग करो।
- किसी वेबसाइट, अखबार, चैनल या स्रोत का नाम/लिंक कभी मत लिखो।
- tags: 3-4 छोटे हिंदी टैग (बिना # के), जैसे ["क्रिकेट", "टीम इंडिया", "बीसीसीआई"]।
- imgQuery: मुख्य व्यक्ति, स्थान, कंपनी या विषय के 2-4 सरल अंग्रेज़ी शब्द (Wikipedia/फोटो खोजने के लिए), जैसे "IndiGo Airbus A320" या "Govinda Indian actor" या "Reserve Bank of India".

श्रेणी: ${c.h}
हेडलाइन: ${a.title}
समाचार तथ्य:
${contextText || a.desc || a.title}`, 150);

const backfillPrompt = (n, catName) => gemini(`तुम एक अनुभवी हिंदी समाचार संपादक हो। नीचे एक प्रकाशित खबर का शीर्षक और संक्षिप्त सारांश दिया है। पाठकों के लिए इसे एक पूर्ण, संदर्भ-समृद्ध 220-320 शब्दों के हिंदी समाचार लेख में विस्तारित करो।
केवल JSON दो:
{"title":"...","summary":"...","highlights":["...","...","..."],"body":"...","tags":["...","..."],"imgQuery":"..."}
नियम:
- title: मूल शीर्षक जैसा ही स्पष्ट हिंदी शीर्षक (90 अक्षर तक)।
- summary: 30-45 शब्दों का सारांश।
- highlights: 3 मुख्य बुलेट पॉइंट।
- body: 220-320 शब्दों का 3-4 अनुच्छेदों का पूरा लेख ("\\n\\n" से अलग)। इसमें दी गई जानकारी का स्पष्ट विश्लेषण, विश्वसनीय सामान्य पृष्ठभूमि और संदर्भ जोड़ो। कोई झूठा आंकड़ा, तारीख या मनगढ़ंत बयान न जोड़ो। किसी स्रोत/वेबसाइट का नाम न लिखो।
- tags: 3 हिंदी टैग (बिना # के)।
- imgQuery: मुख्य विषय/व्यक्ति/स्थान के 2-4 अंग्रेज़ी कीवर्ड (जैसे "Govinda actor" या "Delhi Metro")।
श्रेणी: ${catName}
शीर्षक: ${n.title}
सारांश: ${n.summary || n.title}`, 120);

const BAD_IMG = /\.svg|flag|logo|icon|map|emblem|seal|locator|blank|coat_of_arms|signature|diagram|chart|graph/i;
async function resolveImage(imgQuery, slug, catFallback = '') {
  const queries = [String(imgQuery || '').trim(), String(catFallback || '').trim()].filter(Boolean);
  let remoteUrl = '';
  for (const q of queries) {
    // 1. Wikipedia (English then Hindi) pageimages - free, no key, watermark-free
    for (const lang of ['en', 'hi']) {
      try {
        const u = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages&pithumbsize=900&format=json`;
        const j = await (await fetch(u, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(8000) })).json();
        const pages = Object.values(j?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
        for (const p of pages) {
          const src = p?.thumbnail?.source || '';
          const w = p?.thumbnail?.width || 0;
          if (src && !BAD_IMG.test(src) && w >= 350) { remoteUrl = src; break; }
        }
        if (remoteUrl) break;
      } catch {}
    }
    // 2. Wikimedia Commons fallback
    if (!remoteUrl) {
      try {
        const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json`;
        const j = await (await fetch(u, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(8000) })).json();
        const pages = Object.values(j?.query?.pages || {});
        for (const p of pages) {
          const ii = p?.imageinfo?.[0];
          if (!ii) continue;
          if (/^image\/(jpeg|png|webp)$/i.test(ii.mime || '') && (ii.width || 0) >= 400 && !BAD_IMG.test(ii.url || '')) {
            remoteUrl = ii.thumburl || ii.url; break;
          }
        }
      } catch {}
    }
    // 3. Optional free Pexels / Unsplash API if keys provided
    if (!remoteUrl && PEXELS) {
      try {
        const j = await (await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=landscape&per_page=1`, {
          headers: { Authorization: PEXELS }, signal: AbortSignal.timeout(8000)
        })).json();
        remoteUrl = j?.photos?.[0]?.src?.large || '';
      } catch {}
    }
    if (!remoteUrl && UNSPLASH) {
      try {
        const j = await (await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&orientation=landscape&per_page=1`, {
          headers: { Authorization: `Client-ID ${UNSPLASH}` }, signal: AbortSignal.timeout(8000)
        })).json();
        remoteUrl = j?.results?.[0]?.urls?.regular || '';
      } catch {}
    }
    if (remoteUrl) break;
  }
  if (remoteUrl && slug) {
    const localPath = await selfHostWebp(remoteUrl, slug);
    if (localPath) return localPath;
  }
  return ''; // Frontend cleanly uses watermark-free category SVG cover
}

let sharpMod = undefined;
async function getSharp() {
  if (sharpMod !== undefined) return sharpMod;
  try { sharpMod = (await import('sharp')).default; } catch { sharpMod = null; }
  return sharpMod;
}

async function selfHostWebp(remoteUrl, slug) {
  try {
    const res = await fetch(remoteUrl, { headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2000) return '';
    fs.mkdirSync('public/img', { recursive: true });
    const sh = await getSharp();
    if (sh) {
      await sh(buf).resize(800, 450, { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toFile(`public/img/${slug}.webp`);
      return `/img/${slug}.webp`;
    }
    const ext = /png/i.test(res.headers.get('content-type') || '') ? 'png' : 'jpg';
    fs.writeFileSync(`public/img/${slug}.${ext}`, buf);
    return `/img/${slug}.${ext}`;
  } catch {
    return '';
  }
}

// Fetch shared direct feeds once
const [bbcItems, aajtakItems, ndtvItems] = await Promise.all([
  fetchRss('https://feeds.bbci.co.uk/hindi/rss.xml', 25),
  fetchRss('https://www.aajtak.in/rssfeeds/?id=home', 50),
  fetchRss('https://feeds.feedburner.com/ndtvkhabar-latest', 40)
]);
const sharedByCat = {};
for (const a of [...bbcItems, ...aajtakItems, ...ndtvItems]) {
  const k = classifyByUrlOrText(a.url, a.title) || 'Desh';
  (sharedByCat[k] ||= []).push(a);
}

const seenT = new Set(old.map(n => norm(n.title)));
const seenR = new Set(old.map(n => n.rk).filter(Boolean));
const seenId = new Set(old.map(n => n.id));
const fresh = [];
let stop = false;

for (const c of CATS.filter(x => x.k !== 'Latest')) {
  if (stop) break;
  const direct = await fetchRss(c.au, 12);
  const shared = sharedByCat[c.k] || [];
  const gnews = await fetchRss(c.u, 8);
  // Prefer rich direct-article sources first, then Google News fallback
  const candidates = [...direct, ...shared, ...gnews];
  let n = 0;

  for (const a of candidates) {
    if (n >= PER_CAT) break;
    if (Date.now() > DEADLINE) { console.log('time limit reached, saving progress'); stop = true; break; }
    if (AI && aiFails >= 4) { console.log('Gemini quota/failures reached, stopping new fetches'); stop = true; break; }
    const rk = norm(a.title), i = id(a.url || a.title);
    if (!a.title || seenId.has(i) || seenR.has(rk) || seenT.has(rk) || hidden.has(i)) continue;

    if (AI || GROQ) { /* ok */ } else continue; // Do not publish raw unrewritten scrapes without AI
    const contextText = await extractArticleText(a.url, a.desc);
    await sleep(4200);
    const r = await rewrite(a, c, contextText);
    if (!r) { aiFails++; console.log('skip (AI failed):', a.title.slice(0, 40)); continue; }
    aiFails = 0;

    const t = stripSource(r.title || a.title);
    const s = stripSource(r.summary);
    const b = stripSource(r.body);
    const hl = Array.isArray(r.highlights) ? r.highlights.map(stripSource).filter(Boolean).slice(0, 4) : [];
    const tags = Array.isArray(r.tags) ? r.tags.map(x => String(x || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 5) : [];
    const img = await resolveImage(r.imgQuery || c.k, i, `${c.k} India`);

    seenId.add(i); seenR.add(rk); seenT.add(norm(t)); n++;
    fresh.push({
      id: i, slug: i, rk, title: t, summary: s, highlights: hl, body: b, tags,
      cat: c.k, date: a.date, ai: true, img
    });
    console.log(`+ [${c.k}] (${words(b)}w) ${t.slice(0, 50)}`);
  }
}

// Backfill legacy short articles or pollinations-watermarked images so existing homepage articles also become rich
let backfilled = 0;
const catLabel = Object.fromEntries(CATS.map(c => [c.k, c.h]));
const upgradedOld = [];
for (const item of old) {
  const needsBody = !item.body || words(item.body) < 100;
  const needsImg = item.img && (item.img.includes('pollinations.ai') || item.img.startsWith('http'));
  if ((AI || GROQ) && !stop && backfilled < BACKFILL_MAX && Date.now() < DEADLINE && aiFails < 4 && (needsBody || needsImg)) {
    if (needsBody) {
      await sleep(4200);
      const r = await backfillPrompt(item, catLabel[item.cat] || item.cat);
      if (r) {
        aiFails = 0;
        backfilled++;
        const img = needsImg
          ? (item.img.startsWith('http') && !item.img.includes('pollinations.ai')
              ? (await selfHostWebp(item.img, item.slug) || await resolveImage(r.imgQuery || item.title, item.slug))
              : await resolveImage(r.imgQuery || item.title, item.slug))
          : item.img;
        upgradedOld.push({
          ...item,
          title: stripSource(r.title || item.title),
          summary: stripSource(r.summary || item.summary),
          highlights: Array.isArray(r.highlights) ? r.highlights.map(stripSource).filter(Boolean).slice(0, 4) : (item.highlights || []),
          body: stripSource(r.body),
          tags: Array.isArray(r.tags) ? r.tags.map(x => String(x || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 5) : (item.tags || []),
          img, ai: true
        });
        console.log(`~ backfilled (${words(r.body)}w): ${item.title.slice(0, 45)}`);
        continue;
      } else {
        aiFails++;
      }
    } else if (needsImg) {
      const img = (item.img.startsWith('http') && !item.img.includes('pollinations.ai'))
        ? (await selfHostWebp(item.img, item.slug) || '')
        : await resolveImage(item.title, item.slug);
      backfilled++;
      upgradedOld.push({ ...item, img });
      continue;
    }
  }
  upgradedOld.push(item);
}

const out = [...fresh, ...upgradedOld]
  .filter(n => !hidden.has(n.id))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 300);

fs.writeFileSync(file, JSON.stringify(out, null, 1));
try { fs.writeFileSync('.fresh.json', JSON.stringify(fresh.map(x => x.slug))); } catch {}
// Prune orphaned self-hosted images for evicted articles
try {
  if (fs.existsSync('public/img')) {
    const activeSlugs = new Set(out.map(x => x.slug));
    for (const fn of fs.readdirSync('public/img')) {
      const base = fn.replace(/\.[^.]+$/, '');
      if (!activeSlugs.has(base)) fs.unlinkSync(`public/img/${fn}`);
    }
  }
} catch {}
console.log('saved', out.length, 'new', fresh.length, 'backfilled', backfilled);
