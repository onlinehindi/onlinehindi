import { items, newsPath } from '../lib/news.js';
import { CATS } from '../cats.js';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const GET = ({ site }) => {
  const lab = Object.fromEntries(CATS.map(c => [c.k, c.h]));
  const it = items.slice(0, 50).map(n => { const l = new URL(newsPath(n), site).href;
    return `<item><title>${esc(n.title)}</title><link>${esc(l)}</link><guid isPermaLink="true">${esc(l)}</guid><pubDate>${new Date(n.date).toUTCString()}</pubDate><category>${esc(lab[n.cat] || '')}</category><description>${esc(n.summary || n.title)}</description></item>`; }).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>OnlineHindi – तेज़ खबर, सीधी बात</title><link>${esc(site.href)}</link><description>देश, दुनिया, दिल्ली-NCR, टेक, बिज़नेस, खेल और मनोरंजन की ताज़ा हिंदी खबरें।</description><language>hi-IN</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate><atom:link href="${esc(new URL('/rss.xml', site).href)}" rel="self" type="application/rss+xml"/>\n${it}\n</channel></rss>\n`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
