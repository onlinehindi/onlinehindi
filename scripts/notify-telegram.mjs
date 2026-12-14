// Optional zero-interference Telegram Auto-Post Bot. Only posts if TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID secrets are set.
import fs from 'fs';
import { CATS } from '../src/cats.js';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT = process.env.TELEGRAM_CHAT_ID || '';
if (!TOKEN || !CHAT) {
  console.log('Telegram skip (optional secrets not set)');
  process.exit(0);
}

const SITE = (process.env.SITE_URL || 'https://onlinehindi-three.vercel.app').replace(/\/$/, '');
let slugs = [], news = [];
try { slugs = JSON.parse(fs.readFileSync('.fresh.json', 'utf8')); } catch {}
try { news = JSON.parse(fs.readFileSync('src/data/news.json', 'utf8')); } catch {}

const freshSet = new Set(slugs);
const toPost = news.filter(n => freshSet.has(n.slug)).slice(0, 6);
const lab = Object.fromEntries(CATS.map(c => [c.k, `${c.e} ${c.h}`]));

for (const n of toPost) {
  const link = `${SITE}/news/${n.slug}/`;
  const text = `${lab[n.cat] || '📰 ताज़ा खबर'}\n\n*${n.title.replace(/[*_`[\]()]/g, '')}*\n\n${n.summary || ''}\n\n🔗 पूरी खबर पढ़ें: ${link}`;
  try {
    await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT, text, parse_mode: 'Markdown', disable_web_page_preview: false }),
      signal: AbortSignal.timeout(10000)
    });
    await new Promise(r => setTimeout(r, 1200));
  } catch (e) { console.log('Telegram post error:', e.message); }
}
console.log('Telegram posted:', toPost.length);
