// Server-side live Gold & Silver price endpoint (30-min CDN cache, free APIs only)
// Tries api.metals.live first as requested, with automatic free fallback to gold-api.com + open.er-api.com.

const OZ_TO_GRAM = 31.1034768;
// Approximate Indian landed bullion factor (6% customs duty + 3% GST ≈ 1.0918)
const IN_BULLION_FACTOR = 1.0918;

function formatInr(num) {
  return '₹' + Math.round(num).toLocaleString('en-IN');
}

async function fetchJson(url, timeoutMs = 6000) {
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'OnlineHindi/1.0' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
  return resp.json();
}

async function getUsdToInr() {
  try {
    const fx = await fetchJson('https://open.er-api.com/v6/latest/USD', 5000);
    if (fx?.rates?.INR > 0) return Number(fx.rates.INR);
  } catch {}
  return 86.5; // Safe static fallback only if FX API fails
}

async function fetchMetalsSpot() {
  // Primary: api.metals.live
  try {
    const data = await fetchJson('https://api.metals.live/v1/spot/gold', 4500);
    let goldUsd = 0;
    let silverUsd = 0;
    if (Array.isArray(data)) {
      for (const entry of data) {
        if (entry?.gold) goldUsd = Number(entry.gold);
        if (entry?.silver) silverUsd = Number(entry.silver);
        if (typeof entry?.price === 'number' && !goldUsd) goldUsd = entry.price;
      }
    } else if (data?.gold || data?.price) {
      goldUsd = Number(data.gold || data.price);
    }
    if (goldUsd > 0) return { goldUsd, silverUsd };
  } catch {}

  // Reliable free fallback: gold-api.com
  const [goldRes, silverRes] = await Promise.allSettled([
    fetchJson('https://api.gold-api.com/price/XAU', 6000),
    fetchJson('https://api.gold-api.com/price/XAG', 6000),
  ]);
  const goldUsd = goldRes.status === 'fulfilled' ? Number(goldRes.value?.price || 0) : 0;
  const silverUsd = silverRes.status === 'fulfilled' ? Number(silverRes.value?.price || 0) : 0;
  if (!goldUsd) throw new Error('All gold spot feeds failed');
  return { goldUsd, silverUsd };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const [{ goldUsd, silverUsd }, usdInr] = await Promise.all([
      fetchMetalsSpot(),
      getUsdToInr(),
    ]);

    const gold24Per10g = Math.round((goldUsd / OZ_TO_GRAM) * 10 * usdInr * IN_BULLION_FACTOR);
    const gold22Per10g = Math.round(gold24Per10g * 0.916);
    const silverPerKg = silverUsd > 0
      ? Math.round((silverUsd / OZ_TO_GRAM) * 1000 * usdInr * IN_BULLION_FACTOR)
      : 0;

    const items = [
      { n: '🥇 सोना 24K (10 ग्राम)', v: formatInr(gold24Per10g), raw: gold24Per10g, cat: 'bullion' },
      { n: '🏅 सोना 22K (10 ग्राम)', v: formatInr(gold22Per10g), raw: gold22Per10g, cat: 'bullion' },
    ];
    if (silverPerKg > 0) {
      items.push({ n: '🥈 चांदी (1 किलो)', v: formatInr(silverPerKg), raw: silverPerKg, cat: 'bullion' });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
    return res.status(200).json({
      ok: true,
      updated: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      currency: 'INR',
      goldUsdOz: goldUsd,
      silverUsdOz: silverUsd || null,
      usdInr,
      items,
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).json({
      ok: false,
      error: 'Gold rates temporarily unavailable',
      items: [],
    });
  }
}
