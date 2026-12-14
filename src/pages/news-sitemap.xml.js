import { items, newsPath } from '../lib/news.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const GET = ({ site }) => {
  const cutoff = Date.now() - 48 * 3600 * 1000;
  const recent = items.filter(n => new Date(n.date).getTime() >= cutoff);
  const list = (recent.length ? recent : items.slice(0, 20)).slice(0, 100);
  const urls = list.map(n => {
    const loc = esc(new URL(newsPath(n), site).href);
    const pub = new Date(n.date).toISOString();
    return `<url><loc>${loc}</loc><news:news><news:publication><news:name>OnlineHindi</news:name><news:language>hi</news:language></news:publication><news:publication_date>${pub}</news:publication_date><news:title>${esc(n.title)}</news:title></news:news></url>`;
  }).join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
};
