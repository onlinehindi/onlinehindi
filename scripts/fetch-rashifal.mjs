// Daily rashifal + Panchang via Gemini (1 request/day). Runs inside the same workflow; skips if today's rich data already saved.
import fs from 'fs';

const K = process.env.GEMINI_KEY;
const f = 'src/data/rashifal.json';
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
let old = { date: '', items: [], panchang: null };
try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
if (!K || (old.date === today && old.items?.length === 12 && old.panchang)) {
  console.log('rashifal skip');
  process.exit(0);
}

const R = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
const MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];

const prompt = `आज की तारीख ${today} है।
1) इन 12 राशियों (${R.join(', ')}) का आज का सकारात्मक दैनिक राशिफल सरल हिंदी में लिखो (सिर्फ मनोरंजन के लिए)। हर राशि के लिए सामान्य राशिफल (35-45 शब्द), करियर, प्रेम/परिवार, स्वास्थ्य, शुभ रंग, शुभ अंक दो। स्वास्थ्य, मृत्यु, निवेश या कानूनी पक्की भविष्यवाणी मत करो।
2) आज का सरल सुविचार और भारतीय दिन/महीने की सामान्य जानकारी दो।
सिर्फ JSON object दो:
{
  "panchang": { "din": "...", "suvichar": "...", "tips": "..." },
  "items": [
    { "rashi": "मेष", "text": "...", "career": "...", "love": "...", "health": "...", "color": "...", "number": "..." }
  ]
}`;

for (const m of MODELS) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${K}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
      fs.writeFileSync(f, JSON.stringify({ date: today, panchang: j.panchang || null, items: j.items }, null, 1));
      console.log('rashifal saved via', m);
      process.exit(0);
    }
  } catch (e) { console.error('rashifal', m, e.message); }
}
