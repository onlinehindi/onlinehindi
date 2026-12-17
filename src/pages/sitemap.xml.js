import { items, newsPath, catPath } from '../lib/news.js';
import { CATS } from '../cats.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const GET = ({ site }) => {
  const u = (p, last, f, pr) => `<url><loc>${esc(new URL(p, site).href)}</loc>${last ? `<lastmod>${last}</lastmod>` : ''}<changefreq>${f}</changefreq><priority>${pr}</priority></url>`;
  const now = new Date().toISOString();
  const urls = [
    u('/', now, 'hourly', '1.0'),
    u('/stories/', now, 'hourly', '0.8'),
    u('/quiz/', now, 'daily', '0.8'),
    u('/quiz/daily/', now, 'daily', '0.7'),
    u('/rashifal/', now, 'daily', '0.8'),
    u('/rates/', now, 'hourly', '0.8'),
    u('/archive/', now, 'hourly', '0.7'),
    ...CATS.filter(c => c.s !== 'latest').map(c => u(catPath(c), now, 'hourly', '0.8')),
    ...['about', 'contact', 'editorial-policy', 'privacy', 'disclaimer', 'dmca', 'terms'].map(p => u(`/${p}/`, '', 'yearly', '0.3')),
    ...items.map(n => u(newsPath(n), n.date, 'weekly', '0.7'))
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
