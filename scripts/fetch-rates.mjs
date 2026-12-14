// Free, no-key APIs: open.er-api.com (currency), api.gold-api.com (gold/silver/BTC), Yahoo chart (Sensex/Nifty/Crude - unofficial, optional)
import fs from 'fs';
const j = async u => { try { return await (await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) })).json(); } catch { return null; } };
const [fx, au, ag, btc] = await Promise.all(['https://open.er-api.com/v6/latest/USD', 'https://api.gold-api.com/price/XAU', 'https://api.gold-api.com/price/XAG', 'https://api.gold-api.com/price/BTC'].map(j));
const r = fx?.rates, u = r?.INR, items = [];
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
if (u && au?.price) items.push({ n: '🥇 सोना (10 ग्राम)', v: inr(au.price * u / 31.1035 * 10) });
if (u && ag?.price) items.push({ n: '🥈 चांदी (1 किलो)', v: inr(ag.price * u / 31.1035 * 1000) });
if (u) {
  items.push({ n: '💵 USD → INR', v: '₹' + u.toFixed(2) });
  for (const [c, e] of [['EUR', '💶'], ['GBP', '💷'], ['AED', '🇦🇪']]) if (r[c]) items.push({ n: `${e} ${c} → INR`, v: '₹' + (u / r[c]).toFixed(2) });
}
if (u && btc?.price) items.push({ n: '₿ बिटकॉइन', v: inr(btc.price * u) });
for (const [s, n, p] of [['^BSESN', '📈 सेंसेक्स', ''], ['^NSEI', '📈 निफ्टी 50', ''], ['CL=F', '🛢️ क्रूड ऑयल', '$']]) {
  const d = await j(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=1d`);
  const p0 = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
  if (p0) items.push({ n, v: p + p0.toLocaleString('en-IN', { maximumFractionDigits: 2 }) });
}
if (items.length) fs.writeFileSync('src/data/rates.json', JSON.stringify({ updated: new Date().toLocaleString('hi-IN', { timeZone: 'Asia/Kolkata' }), items }, null, 1));
console.log('rates', items.length);
