import { items, newsPath, coverImg } from '../lib/news.js';
import { CATS } from '../cats.js';

export const GET = () => {
  const lab = Object.fromEntries(CATS.map(c => [c.k, c.h]));
  const ico = Object.fromEntries(CATS.map(c => [c.k, c.e]));
  const col = Object.fromEntries(CATS.map(c => [c.k, c.c || '#d90429']));
  const data = items.map(n => ({
    t: n.title,
    s: n.summary || '',
    u: newsPath(n),
    c: lab[n.cat] || '',
    e: ico[n.cat] || '📰',
    k: n.cat,
    cc: col[n.cat] || '#d90429',
    g: (n.tags || []).join(' '),
    d: n.date,
    r: n.readTime || 1,
    i: n.img ? coverImg(n, 600, 340) : '',
    a: n.aiImg ? 1 : 0
  }));
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
};
