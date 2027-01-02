// Daily Rashifal + Panchang + On This Day History (Wikipedia) + 5 Hindi GK Quiz questions (1 Gemini request/day).
import fs from 'fs';

const KEYS = [process.env.GEMINI_KEY, process.env.GEMINI_KEY_2, process.env.GEMINI_KEY_3].filter(Boolean);
const f = 'src/data/rashifal.json';
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
let old = { date: '', items: [], panchang: null, history: [], quiz: [] };
try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
if (!KEYS.length || (old.date === today && old.items?.length === 12 && old.panchang && old.quiz?.length >= 3)) {
  console.log('rashifal skip');
  process.exit(0);
}

// Fetch free no-key Wikipedia "On This Day" events for today's date
let wikiEvents = [];
try {
  const [, mm, dd] = today.split('-');
  const w = await (await fetch(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`, {
    headers: { 'User-Agent': 'OnlineHindiBot/2.0 (contact@onlinehindi.in)' },
    signal: AbortSignal.timeout(10000)
  })).json();
  wikiEvents = (w?.selected || []).slice(0, 6).map(e => `${e.year}: ${e.text}`);
} catch {}

const R = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
const MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];

const prompt = `आज की तारीख ${today} है।
1) इन 12 राशियों (${R.join(', ')}) का सकारात्मक दैनिक राशिफल सरल हिंदी में लिखो (सिर्फ मनोरंजन के लिए)। हर राशि: सामान्य (35-45 शब्द), करियर, प्रेम/परिवार, स्वास्थ्य, actionTip (आज क्या करें - 1 व्यावहारिक वाक्य), moneyTip (धन/खर्च सलाह - 1 वाक्य, पक्की भविष्यवाणी नहीं), शुभ रंग, शुभ अंक। स्वास्थ्य/मृत्यु/निवेश की पक्की भविष्यवाणी मत करो।
2) आज का पंचांग/दिन और एक प्रेरक सुविचार लिखो।
3) नीचे दी गई ऐतिहासिक घटनाओं में से 3 प्रमुख घटनाएं सरल हिंदी में "history" में लिखो (साल सहित)।
4) भारत और विश्व से जुड़े 5 नए, रोचक सामान्य ज्ञान (GK) बहुविकल्पीय प्रश्न सरल हिंदी में बनाओ (विज्ञान, भूगोल, खेल, संविधान, संस्कृति या करंट अफेयर्स से—हर दिन अलग सवाल हों; "पहली महिला राष्ट्रपति/प्रधानमंत्री" जैसे बार-बार दोहराए जाने वाले घिसे-पिटे सवाल मत दो)।

ऐतिहासिक तथ्य (${today}):
${wikiEvents.join('\n') || 'आज का सामान्य इतिहास'}

सिर्फ JSON object दो:
{
  "panchang": { "din": "...", "suvichar": "...", "tips": "..." },
  "items": [
    { "rashi": "मेष", "text": "...", "career": "...", "love": "...", "health": "...", "actionTip": "...", "moneyTip": "...", "color": "...", "number": "..." }
  ],
  "history": [
    { "year": "19XX", "event": "..." }
  ],
  "quiz": [
    { "q": "...", "opts": ["क", "ख", "ग", "घ"], "ans": 0, "exp": "..." }
  ]
}`;

const san = s => String(s || '').replace(/[\u0A00-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/g, '').trim();
const sanObj = o => Array.isArray(o) ? o.map(sanObj) : (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? san(v) : sanObj(v)])) : o);

for (const K of KEYS) {
  for (const m of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': K },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        }),
        signal: AbortSignal.timeout(45000)
      });
      if (!res.ok) { console.log('rashifal', m, res.status); continue; }
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
      const j = JSON.parse(cleaned);
      if (j && Array.isArray(j.items) && j.items.length === 12) {
        fs.writeFileSync(f, JSON.stringify(sanObj({
          date: today,
          panchang: j.panchang || null,
          items: j.items,
          history: Array.isArray(j.history) ? j.history.slice(0, 4) : [],
          quiz: Array.isArray(j.quiz) ? j.quiz.slice(0, 5) : []
        }), null, 1));
        console.log('rashifal+quiz+history saved via', m);
        process.exit(0);
      }
    } catch (e) { console.error('rashifal', m, e.message); }
  }
}
