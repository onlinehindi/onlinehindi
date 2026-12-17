// Server-side proxy for Google Trends India RSS (avoids browser CORS, 30-min CDN cache)

const TRENDS_RSS = 'https://trends.google.com/trending/rss?geo=IN';

function decodeXml(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

export function parseTrendsRss(xml = '') {
  const all = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches.slice(0, 25)) {
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const trafficMatch = block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i);
    const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const title = decodeXml(titleMatch?.[1] || '');
    const traffic = decodeXml(trafficMatch?.[1] || '');
    if (title) {
      all.push({
        title,
        traffic: traffic || 'Trending',
        pubDate: decodeXml(pubMatch?.[1] || ''),
      });
    }
  }
  // Prefer Hindi (Devanagari) and English/Latin scripts cleanly on a Hindi portal
  const hiEn = all.filter(it => /^[\u0900-\u097FA-Za-z0-9\s.,:&'"()+-]+$/.test(it.title));
  return (hiEn.length >= 3 ? hiEn : all).slice(0, 10);
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const resp = await fetch(TRENDS_RSS, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OnlineHindiBot/1.0)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const xml = await resp.text();
    const items = parseTrendsRss(xml);
    if (!items.length) throw new Error('Empty trends feed');

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
    return res.status(200).json({
      ok: true,
      updated: new Date().toISOString(),
      items,
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).json({
      ok: false,
      error: 'Trends temporarily unavailable',
      items: [],
    });
  }
}
