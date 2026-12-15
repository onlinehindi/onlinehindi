import { items, newsPath } from '../lib/news.js';
import { CATS } from '../cats.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const GET = ({ site }) => {
  const lab = Object.fromEntries(CATS.map(c => [c.k, c.h]));
  const it = items.slice(0, 50).map(n => {
    const l = new URL(newsPath(n), site).href;
    const paras = (n.body || n.summary || n.title).split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('').replace(/\]\]>/g, ']]]]><![CDATA[>');
    return `<item><title>${esc(n.title)}</title><link>${esc(l)}</link><guid isPermaLink="true">${esc(l)}</guid><pubDate>${new Date(n.date).toUTCString()}</pubDate><category>${esc(lab[n.cat] || '')}</category><description>${esc(n.summary || n.title)}</description><content:encoded><![CDATA[${paras}]]></content:encoded></item>`;
  }).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>OnlineHindi – तेज़ खबर, सीधी बात</title><link>${esc(site.href)}</link><description>देश, दुनिया, दिल्ली-NCR, सरकारी योजना, टेक, बिज़नेस, खेल और मनोरंजन की ताज़ा व विस्तृत हिंदी खबरें।</description><language>hi-IN</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate><atom:link href="${esc(new URL('/rss.xml', site).href)}" rel="self" type="application/rss+xml"/>\n${it}\n</channel></rss>\n`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
