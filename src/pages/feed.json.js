import { items, newsPath, coverImg } from '../lib/news.js';
import { authorForArticle } from '../data/authors.js';
import { CATS } from '../cats.js';

// Rich card feed subset for homepage "Load more" & category tabs (keeps /search.json lean)
export const GET = () => {
  const lab = Object.fromEntries(CATS.map(c => [c.k, c.h]));
  const ico = Object.fromEntries(CATS.map(c => [c.k, c.e]));
  const col = Object.fromEntries(CATS.map(c => [c.k, c.c || '#d90429']));
  const data = items.slice(0, 80).map(n => {
    const au = authorForArticle(n);
    return {
      t: n.title,
      s: n.summary || '',
      u: newsPath(n),
      c: lab[n.cat] || '',
      e: ico[n.cat] || '📰',
      k: n.cat,
      cc: col[n.cat] || '#d90429',
      d: n.date,
      r: n.readTime || 1,
      i: coverImg(n, 600, 340),
      a: (n.aiImg || n.image_type === 'ai') ? 1 : 0,
      ic: n.imageCredit || '',
      au: au.nameHi || au.name,
      aus: au.slug
    };
  });
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
};
