import { items, newsPath } from '../lib/news.js';
import { CATS } from '../cats.js';

// Lean search index (title, url, category, tags, date only — well under 60KB gzipped for 300 articles)
export const GET = () => {
  const lab = Object.fromEntries(CATS.map(c => [c.k, c.h]));
  const data = items.map(n => ({
    t: n.title,
    u: newsPath(n),
    c: lab[n.cat] || '',
    k: n.cat,
    g: (n.tags || []).slice(0, 3).join(' '),
    d: String(n.date || '').slice(0, 10)
  }));
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
};
