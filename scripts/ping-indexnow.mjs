// Zero-setup IndexNow SEO Bot: pings Bing/Search Engines immediately when new articles are pushed.
import fs from 'fs';

const SITE = (process.env.SITE_URL || 'https://onlinehindi-three.vercel.app').replace(/\/$/, '');
const HOST = new URL(SITE).hostname;
const KEY = '8f3a9c2e1b4d7a6f0e5c2b9a4d1e7c3f';

let slugs = [];
try { slugs = JSON.parse(fs.readFileSync('.fresh.json', 'utf8')); } catch {}
const urlList = [
  `${SITE}/`,
  `${SITE}/rashifal/`,
  `${SITE}/rates/`,
  `${SITE}/quiz/`,
  `${SITE}/stories/`,
  ...slugs.slice(0, 30).map(s => `${SITE}/news/${s}/`)
];

try {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: `${SITE}/${KEY}.txt`,
      urlList
    }),
    signal: AbortSignal.timeout(15000)
  });
  console.log('IndexNow ping status:', res.status, 'urls:', urlList.length);
} catch (e) {
  console.log('IndexNow skip:', e.message);
}
