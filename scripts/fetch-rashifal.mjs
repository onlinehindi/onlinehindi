// Daily rashifal via Gemini (1 request/day). Runs inside the same workflow; skips if today's already saved.
import fs from 'fs';
const K = process.env.GEMINI_KEY, f = 'src/data/rashifal.json';
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const old = JSON.parse(fs.readFileSync(f, 'utf8'));
if (!K || old.date === today) { console.log('skip'); process.exit(0); }
const R = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
const p = `आज की तारीख ${today} है। इन 12 राशियों (${R.join(', ')}) का सामान्य, सकारात्मक दैनिक राशिफल सरल हिंदी में लिखो, सिर्फ मनोरंजन के लिए। हर राशि 30-40 शब्द। स्वास्थ्य, मृत्यु, निवेश या कानूनी बात की कोई पक्की भविष्यवाणी मत करो। सिर्फ JSON array दो, इसी क्रम में: [{"rashi":"नाम","text":"राशिफल","color":"शुभ रंग","number":"शुभ अंक"}]`;
try {
  const r = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${K}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: p }] }], generationConfig: { responseMimeType: 'application/json' } }), signal: AbortSignal.timeout(40000) })).json();
  const items = JSON.parse(r.candidates[0].content.parts[0].text);
  if (Array.isArray(items) && items.length === 12) { fs.writeFileSync(f, JSON.stringify({ date: today, items }, null, 1)); console.log('saved'); }
} catch (e) { console.error(e.message); }
