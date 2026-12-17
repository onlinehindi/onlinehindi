// Auto-test after `npm run build`. Exit 1 on any problem so workflow stops before commit/push.
import fs from 'fs';
const fail = m => { console.error('::error::AUTO-TEST FAIL: ' + m); process.exit(1); };
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

const sm = rd('dist/sitemap.xml'); if (!sm || !sm.includes('<urlset')) fail('dist/sitemap.xml missing/invalid');
const nsm = rd('dist/news-sitemap.xml'); if (!nsm || !nsm.includes('<urlset')) fail('dist/news-sitemap.xml missing/invalid');
const sj = rd('dist/search.json'); if (!sj || !sj.startsWith('[')) fail('dist/search.json missing/invalid');
const rs = rd('dist/rss.xml'); if (!rs || !rs.includes('<rss')) fail('dist/rss.xml missing/invalid');
const robots = rd('dist/robots.txt') || ''; if (!/Sitemap:\s*https?:\/\/\S+\/sitemap\.xml/.test(robots)) fail('robots.txt me sitemap declared nahi');

for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'og-image.png', 'placeholder.svg', 'manifest.webmanifest', 'rates/index.html', 'archive/index.html', 'rashifal/index.html', 'quiz/index.html', 'quiz/daily/index.html', 'stories/index.html', 'saved/index.html', 'contact/index.html', 'editorial-policy/index.html', 'admin/index.html', 'news/manual/index.html', '8f3a9c2e1b4d7a6f0e5c2b9a4d1e7c3f.txt']) {
  if (!fs.existsSync('dist/' + f)) fail('dist/' + f + ' missing');
}

const dirs = fs.existsSync('dist/news') ? fs.readdirSync('dist/news').filter(d => d !== 'manual' && fs.existsSync(`dist/news/${d}/index.html`)) : [];
if (dirs.length < 1) fail('dist/news/ me ek bhi article page generate nahi hua');

const home = rd('dist/index.html') || fail('dist/index.html missing');
const links = [...new Set([...home.matchAll(/href="\/news\/([^"\/]+)\/"/g)].map(m => m[1]))];
const broken = links.filter(s => !fs.existsSync(`dist/news/${s}/index.html`));
if (broken.length) fail('homepage ke ye news links 404 denge: ' + broken.slice(0, 5).join(', '));
if ((home.match(/<h1[\s>]/g) || []).length !== 1) fail('homepage par exactly 1 <h1> hona chahiye');
if (/स्रोत\s*पर\s*पढ/.test(home)) fail('homepage par "स्रोत पर पढ़ें" bacha hai');

const art = rd(`dist/news/${dirs[0]}/index.html`);
for (const k of ['property="og:title"', 'property="og:image"', 'twitter:card" content="summary_large_image"', '"NewsArticle"']) {
  if (!art.includes(k)) fail('article page me missing: ' + k);
}

// Verify Web Stories section & individual story decks
const stIndex = rd('dist/stories/index.html') || fail('dist/stories/index.html missing');
const stLinks = [...new Set([...stIndex.matchAll(/href="\/stories\/([^"\/]+)\/"/g)].map(m => m[1]))];
if (!stLinks.length) fail('dist/stories/index.html me ek bhi story link nahi');
for (const sl of stLinks) {
  const sp = rd(`dist/stories/${sl}/index.html`);
  if (!sp) fail(`broken story page -> /stories/${sl}/`);
  if (!/^<!doctype html>/i.test(sp.trim())) fail(`/stories/${sl}/ missing <!doctype html>`);
  if (!sp.includes('class="slide') || !sp.includes('class="cta"')) fail(`/stories/${sl}/ missing slide/cta markup`);
}

// Verify Contact & Daily GK Quiz upgrades
const ct = rd('dist/contact/index.html') || fail('dist/contact/index.html missing');
if (!ct.includes('formsubmit.co') || !ct.includes('name="_honey"')) fail('contact form/honeypot missing');
const dq = rd('dist/quiz/daily/index.html') || fail('dist/quiz/daily/index.html missing');
if (!dq.includes('wikipedia.org/api/rest_v1/page/random/summary')) fail('daily quiz wikipedia API missing');

console.log(`AUTO-TEST OK: ${dirs.length} article pages, ${links.length} homepage links, ${stLinks.length} story decks verified`);
