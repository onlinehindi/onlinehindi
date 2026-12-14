// Google News Hindi RSS (per category) -> Gemini writes full Hindi article (150-200 words) -> Pollinations image
import fs from 'fs';
import { CATS, CAT_ALIAS } from '../src/cats.js';
const AI = process.env.GEMINI_KEY, PER_CAT = 3;
const DEADLINE = Date.now() + 15 * 60 * 1000; // is se zyada time nahi: jo ho gaya wo save karke ruk jao
let aiFails = 0; // lagatar AI fail -> AI band (quota khatam / key galat)
const MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-flash-latest']; // last one = safety net if the first two are retired
const file = 'src/data/news.json';
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const hidden = new Set(readJson('src/data/hidden.json', []));
const norm = s => String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const id = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1]) : ''; };
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const strip = s => String(s || '').replace(/\s*(?:पूरी\s*)?खबर\s*स्रोत\s*पर\s*पढ\S*/g, '').trim();

// keep old items: migrate category names, drop any source fields, make sure slug exists
const old = readJson(file, []).map(n => {
  const { url, source, sourceUrl, ...rest } = n;
  const cat = CAT_ALIAS[rest.cat] || rest.cat;
  return { ...rest, cat, slug: rest.slug || rest.id };
}).filter(n => n.id && n.title && CATS.some(c => c.k === n.cat && c.k !== 'Latest'));

async function feed(u) {
  try {
    const x = await (await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) })).text();
    return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map(m => {
      const i = m[1], src = i.match(/<source url="[^"]*"[^>]*>([\s\S]*?)<\/source>/), sn = src ? dec(src[1]) : '';
      let t = tag(i, 'title'); if (sn && t.endsWith(' - ' + sn)) t = t.slice(0, -(sn.length + 3));
      const d = new Date(tag(i, 'pubDate'));
      return { title: t, url: tag(i, 'link'), date: (d.getTime() ? d : new Date()).toISOString() };
    });
  } catch (e) { console.log('feed error', e.message); return []; }
}

async function gemini(prompt) {
  for (const m of MODELS) {
    for (let a = 0; a < 1; a++) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${AI}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }), signal: AbortSignal.timeout(40000) });
        if (res.status === 429 || res.status >= 500) { await sleep(6000); break; } // quota/busy -> next model, no long waits
        if (!res.ok) { console.log('gemini', m, 'status', res.status); break; } // model missing/retired -> next model
        const r = await res.json();
        const j = JSON.parse(r.candidates[0].content.parts[0].text);
        if (j && typeof j.title === 'string' && typeof j.body === 'string' && words(j.body) >= 70) return j;
        console.log('gemini', m, 'weak output, retry');
      } catch (e) { console.log('gemini', m, 'error', e.message); }
    }
  }
  return null;
}
const rewrite = (a, c) => gemini(`तुम एक अनुभवी हिंदी समाचार संपादक हो। नीचे श्रेणी और खबर की हेडलाइन दी है। सिर्फ JSON दो:
{"title":"...","summary":"...","body":"...","img":"..."}
नियम:
- title: सरल हिंदी शीर्षक, 90 अक्षर तक। उसमें किसी वेबसाइट, चैनल या अखबार का नाम न हो।
- summary: 25-40 शब्द का सरल सारांश।
- body: 150-200 शब्दों का पूरा हिंदी समाचार लेख, 3 छोटे अनुच्छेद, अनुच्छेद एक खाली लाइन ("\\n\\n") से अलग।
- सिर्फ हेडलाइन में दी गई जानकारी और पक्की सामान्य पृष्ठभूमि लिखो। कोई नया नाम, आंकड़ा, तारीख, बयान या दावा खुद मत गढ़ो। जो पता न हो वह लिखो ही मत।
- किसी वेबसाइट, अखबार, चैनल, सोशल मीडिया या स्रोत का नाम/लिंक कभी मत लिखो। "स्रोत पर पढ़ें" जैसा कुछ भी नहीं।
- img: अंग्रेज़ी में प्रॉम्प्ट, एक यथार्थवादी न्यूज़ इलस्ट्रेशन के लिए; असली लोगों के नाम, लोगो या टेक्स्ट नहीं।
श्रेणी: ${c.h}
हेडलाइन: ${a.title}`);

const seenT = new Set(old.map(n => norm(n.title))), seenR = new Set(old.map(n => n.rk).filter(Boolean)), seenId = new Set(old.map(n => n.id)), fresh = [];
let stop = false;
for (const c of CATS.filter(c => c.u)) {
  if (stop) break;
  let n = 0;
  for (const a of await feed(c.u)) {
    if (n >= PER_CAT) break;
    if (Date.now() > DEADLINE) { console.log('time limit: ruk raha hoon, ab tak ka save hoga'); stop = true; break; }
    if (AI && aiFails >= 3) { console.log('Gemini lagatar fail (quota/key?) -> baaki khabrein agle run par'); stop = true; break; }
    const rk = norm(a.title), i = id(a.url || a.title);
    if (!a.title || seenId.has(i) || seenR.has(rk) || seenT.has(rk) || hidden.has(i)) continue;
    let t = a.title, s = '', b = '', ip = `${c.k} India news illustration`, ai = false;
    if (AI) {
      await sleep(4500);
      const r = await rewrite(a, c);
      if (!r) { aiFails++; console.log('skip (AI failed):', a.title.slice(0, 40)); continue; }
      aiFails = 0;
      t = r.title || a.title; s = strip(r.summary); b = strip(r.body); ip = r.img || ip; ai = true;
    }
    seenId.add(i); seenR.add(rk); seenT.add(norm(t)); n++;
    fresh.push({ id: i, slug: i, rk, title: t, summary: s, body: b, cat: c.k, date: a.date, ai,
      img: `https://image.pollinations.ai/prompt/${encodeURIComponent(ip + ', digital illustration, vibrant')}?width=600&height=340&nologo=true&seed=${parseInt(i, 36) % 9999}` });
  }
}
const out = [...fresh, ...old].filter(n => !hidden.has(n.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300);
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log('saved', out.length, 'new', fresh.length);
