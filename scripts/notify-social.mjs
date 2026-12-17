// Optional 100% Free Social Media Auto-Poster (Webhook for Buffer/Make/IFTTT + Mastodon).
// Skips silently if optional secrets are not configured.
import fs from 'fs';

const WEBHOOK = process.env.SOCIAL_WEBHOOK_URL || '';
const MASTODON_URL = (process.env.MASTODON_INSTANCE || '').replace(/\/$/, '');
const MASTODON_TOKEN = process.env.MASTODON_TOKEN || '';

if (!WEBHOOK && !(MASTODON_URL && MASTODON_TOKEN)) {
  console.log('Social auto-post skip (optional SOCIAL_WEBHOOK_URL / MASTODON_TOKEN not set)');
  process.exit(0);
}

const SITE = (process.env.SITE_URL || 'https://onlinehindi-three.vercel.app').replace(/\/$/, '');
let slugs = [], news = [];
try { slugs = JSON.parse(fs.readFileSync('.fresh.json', 'utf8')); } catch {}
try { news = JSON.parse(fs.readFileSync('src/data/news.json', 'utf8')); } catch {}

const freshSet = new Set(slugs);
const toPost = news.filter(n => freshSet.has(n.slug)).slice(0, 3);

for (const n of toPost) {
  const url = `${SITE}/news/${n.slug}/`;
  const tags = (n.tags || []).slice(0, 3).map(t => '#' + String(t).replace(/\s+/g, '')).join(' ');
  const message = `${n.title}\n\n${n.summary || ''}\n\nपूरी खबर पढ़ें: ${url}\n#OnlineHindi #HindiNews ${tags}`.trim();

  if (WEBHOOK) {
    try {
      await fetch(WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: n.title, summary: n.summary || '', url, image: n.img ? `${SITE}${n.img}` : '', text: message, tags: n.tags || [] }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (e) { console.log('Social webhook err:', e.message); }
  }

  if (MASTODON_URL && MASTODON_TOKEN) {
    try {
      await fetch(`${MASTODON_URL}/api/v1/statuses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${MASTODON_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: message.slice(0, 480), visibility: 'public' }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (e) { console.log('Mastodon err:', e.message); }
  }
}
console.log('Social auto-post completed for', toPost.length, 'articles');
