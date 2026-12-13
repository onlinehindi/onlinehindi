// Google News Hindi RSS (free, no key) -> Gemini rewrite (from headline only) -> Pollinations AI image
import fs from 'fs';
import { CATS } from '../src/cats.js';
const AI = process.env.GEMINI_KEY, PER_CAT = 4;
const file = 'src/data/news.json';
const old = JSON.parse(fs.readFileSync(file, 'utf8')).filter(n => CATS.some(c => c.k === n.cat));
const hidden = new Set(JSON.parse(fs.readFileSync('src/data/hidden.json', 'utf8')));
const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const id = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1]) : ''; };
async function feed(u) {
  try {
    const x = await (await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
    return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map(m => {
      const i = m[1], src = i.match(/<source url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/), sn = src ? dec(src[2]) : '';
      let t = tag(i, 'title'); if (sn && t.endsWith(' - ' + sn)) t = t.slice(0, -(sn.length + 3));
      const d = new Date(tag(i, 'pubDate'));
      return { title: t, url: tag(i, 'link'), date: (d.getTime() ? d : new Date()).toISOString(), source: sn || 'Google News', sourceUrl: src ? src[1] : '' };
    });
  } catch { return []; }
}
async function rewrite(a) {
  const p = `तुम हिंदी समाचार संपादक हो। नीचे सिर्फ शीर्षक है। सिर्फ JSON दो: {"title":"सरल हिंदी शीर्षक, 90 अक्षर तक","summary":"25-40 शब्द का सरल सारांश, सिर्फ शीर्षक की जानकारी के आधार पर। कोई नया तथ्य, नाम, संख्या या अनुमान मत जोड़ो। अंत में लिखो: पूरी खबर स्रोत पर पढ़ें।","img":"English prompt for a realistic news illustration, no real person names, no logos, no text"}\nशीर्षक: ${a.title}`;
  try {
    const r = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${AI}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: p }] }], generationConfig: { responseMimeType: 'application/json' } }) })).json();
    return JSON.parse(r.candidates[0].content.parts[0].text);
  } catch { return null; }
}
const seen = new Set(old.map(n => norm(n.title))), fresh = [];
for (const c of CATS) {
  let n = 0;
  for (const a of await feed(c.u)) {
    if (n >= PER_CAT) break;
    const k = norm(a.title), i = id(a.url);
    if (!a.title || !a.url || seen.has(k) || hidden.has(i)) continue;
    let t = a.title, s = '', ip = `${c.k} India news illustration`, ai = false;
    if (AI) {
      await sleep(4500);
      const r = await rewrite(a);
      if (!r) continue;
      t = r.title; s = r.summary; ip = r.img || ip; ai = true;
    }
    seen.add(k); n++;
    fresh.push({ id: i, title: t, summary: s, url: a.url, source: a.source, sourceUrl: a.sourceUrl, cat: c.k, date: a.date, ai,
      img: `https://image.pollinations.ai/prompt/${encodeURIComponent(ip + ', digital illustration, vibrant')}?width=640&height=360&nologo=true&seed=${parseInt(i, 36) % 9999}` });
  }
}
const out = [...fresh, ...old].filter(n => !hidden.has(n.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300);
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log('saved', out.length, 'new', fresh.length);
