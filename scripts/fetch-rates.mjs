// Free, no-key APIs: open.er-api.com (FX), api.gold-api.com (Gold/Silver/BTC), Yahoo Finance (Sensex/Nifty/Crude), Open-Meteo (Weather + AQI), Cricinfo RSS (Cricket Scores)
import fs from 'fs';

const j = async u => {
  try { return await (await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) })).json(); }
  catch { return null; }
};

const [fx, au, ag, btc] = await Promise.all([
  'https://open.er-api.com/v6/latest/USD',
  'https://api.gold-api.com/price/XAU',
  'https://api.gold-api.com/price/XAG',
  'https://api.gold-api.com/price/BTC'
].map(j));

const r = fx?.rates, u = r?.INR, items = [];
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');

// India landed bullion factor: ~6% customs/import duty + 3% GST = 1.0918
const INDIA_BULLION_TAX = 1.06 * 1.03;
if (u && au?.price) {
  const g24 = (au.price * u / 31.1035 * 10) * INDIA_BULLION_TAX;
  items.push({ n: '🥇 सोना 24K (10 ग्राम)', v: inr(g24), raw: Math.round(g24), cat: 'bullion' });
  items.push({ n: '🏅 सोना 22K (10 ग्राम)', v: inr(g24 * 0.916), raw: Math.round(g24 * 0.916), cat: 'bullion' });
}
if (u && ag?.price) {
  const s1k = (ag.price * u / 31.1035 * 1000) * INDIA_BULLION_TAX;
  items.push({ n: '🥈 चांदी (1 किलो)', v: inr(s1k), raw: Math.round(s1k), cat: 'bullion' });
}
if (u) {
  items.push({ n: '💵 USD → INR', v: '₹' + u.toFixed(2), cat: 'fx' });
  for (const [c, e] of [['EUR', '💶'], ['GBP', '💷'], ['AED', '🇦🇪']]) {
    if (r[c]) items.push({ n: `${e} ${c} → INR`, v: '₹' + (u / r[c]).toFixed(2), cat: 'fx' });
  }
}
if (u && btc?.price) items.push({ n: '₿ बिटकॉइन', v: inr(btc.price * u), cat: 'market' });

for (const [s, n, p] of [['^BSESN', '📈 सेंसेक्स', ''], ['^NSEI', '📈 निफ्टी 50', ''], ['BZ=F', '🛢️ ब्रेंट क्रूड ऑयल', '$'], ['CL=F', '🛢️ WTI क्रूड ऑयल', '$']]) {
  const d = await j(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=1d`);
  const p0 = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
  if (p0) {
    const val = p === '$'
      ? `$${p0.toLocaleString('en-IN', { maximumFractionDigits: 2 })}${u ? ` (~${inr(p0 * u)})` : '/bbl'}`
      : p + p0.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    items.push({ n, v: val, cat: 'market' });
  }
}

// Live Weather + AQI for 6 major Indian cities via Open-Meteo (100% free, no key)
const CITIES = [
  ['दिल्ली', 28.6139, 77.2090],
  ['मुंबई', 19.0760, 72.8777],
  ['लखनऊ', 26.8467, 80.9462],
  ['पटना', 25.5941, 85.1376],
  ['जयपुर', 26.9124, 75.7873],
  ['भोपाल', 23.2599, 77.4126]
];
const lats = CITIES.map(c => c[1]).join(',');
const lons = CITIES.map(c => c[2]).join(',');
const WMO = c => c === 0 ? ['☀️', 'साफ़'] : c <= 3 ? ['⛅', 'हल्के बादल'] : c <= 48 ? ['🌫️', 'कोहरा/धुंध'] : c <= 67 ? ['🌧️', 'बारिश'] : c <= 82 ? ['🌦️', 'बौछारें'] : ['⛈️', 'आंधी/गरज'];
const aqiLabel = a => a <= 50 ? 'अच्छा' : a <= 100 ? 'संतोषजनक' : a <= 150 ? 'मध्यम' : a <= 200 ? 'खराब' : 'बेहद खराब';

const [wRes, aqRes] = await Promise.all([
  j(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,weather_code`),
  j(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}&current=us_aqi,pm2_5`)
]);

const weather = [];
if (Array.isArray(wRes)) {
  wRes.forEach((w, idx) => {
    const temp = w?.current?.temperature_2m;
    const code = w?.current?.weather_code ?? 0;
    const aqi = aqRes?.[idx]?.current?.us_aqi;
    if (typeof temp === 'number') {
      const [icon, label] = WMO(code);
      weather.push({
        city: CITIES[idx][0],
        temp: Math.round(temp),
        icon,
        label,
        aqi: typeof aqi === 'number' ? Math.round(aqi) : null,
        aqiText: typeof aqi === 'number' ? aqiLabel(aqi) : ''
      });
    }
  });
}

// Live Cricket Scores via free no-key Cricinfo RSS (only real matches with scores/status)
const dec = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
const cricket = [];
try {
  const rss = await (await fetch('https://static.cricinfo.com/rss/livescores.xml', { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) })).text();
  const matches = [...rss.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)]
    .map(m => dec(m[1]))
    .filter(t => t && !/cricinfo|preview|fixtures|schedule|points table/i.test(t) && (/\b(v|vs)\b/i.test(t) || /\d+\/\d+|\*/.test(t)));
  const sorted = [
    ...matches.filter(t => /\b(India|IND|Mumbai|Delhi|Chennai|Bengaluru|Kolkata|Rajasthan|Hyderabad|Punjab|Gujarat|Lucknow|Uttar Pradesh|Bihar|Maharashtra|Karnataka|Bengal)\b/i.test(t)),
    ...matches.filter(t => !/\b(India|IND|Mumbai|Delhi|Chennai|Bengaluru|Kolkata|Rajasthan|Hyderabad|Punjab|Gujarat|Lucknow|Uttar Pradesh|Bihar|Maharashtra|Karnataka|Bengal)\b/i.test(t))
  ];
  for (const s of sorted.slice(0, 5)) {
    const tag = /\*|live|trail|lead|need|opt|day\s+\d/i.test(s) ? 'Live' : 'Result';
    cricket.push(`[${tag}] ${s}`);
  }
} catch {}

const updated = new Date().toLocaleString('hi-IN', { timeZone: 'Asia/Kolkata' });
let prev = {};
try { prev = JSON.parse(fs.readFileSync('src/data/rates.json', 'utf8')); } catch {}
fs.writeFileSync('src/data/rates.json', JSON.stringify({
  updated,
  items: items.length ? items : (prev.items || []),
  weather: weather.length ? weather : (prev.weather || []),
  cricket: cricket.length ? cricket : (prev.cricket || [])
}, null, 1));

console.log('rates', items.length, 'weather', weather.length, 'cricket', cricket.length);
