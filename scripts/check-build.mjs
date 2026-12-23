// Auto-test after `npm run build`. Exit 1 on any problem so workflow stops before commit/push.
import fs from 'fs';
import zlib from 'zlib';
import { isSarkariJobOrScheme, titleSimilarity, normalize, isFallbackImg } from '../src/lib/normalize.js';
import { resolveAuthorIdForCategory } from '../src/data/authors.js';
import { CATS } from '../src/cats.js';

const fail = m => { console.error('::error::AUTO-TEST FAIL: ' + m); process.exit(1); };
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

// 1. SEO, feeds, PWA manifest & service worker checks
const sm = rd('dist/sitemap.xml'); if (!sm || !sm.includes('<urlset')) fail('dist/sitemap.xml missing/invalid');
const nsm = rd('dist/news-sitemap.xml'); if (!nsm || !nsm.includes('<urlset')) fail('dist/news-sitemap.xml missing/invalid');
const snm = rd('dist/sitemap-news.xml'); if (!snm || !snm.includes('<urlset')) fail('dist/sitemap-news.xml missing/invalid');
const sj = rd('dist/search.json'); if (!sj || !sj.startsWith('[')) fail('dist/search.json missing/invalid');
if (zlib.gzipSync(sj).length >= 60 * 1024) fail('dist/search.json gzip >= 60KB');
const fj = rd('dist/feed.json'); if (!fj || !fj.startsWith('[')) fail('dist/feed.json missing/invalid');
const rs = rd('dist/rss.xml'); if (!rs || !rs.includes('<rss')) fail('dist/rss.xml missing/invalid');
const robots = rd('dist/robots.txt') || ''; if (!/Sitemap:\s*https?:\/\/\S+\/sitemap\.xml/.test(robots)) fail('robots.txt me sitemap declared nahi');

const requiredFiles = [
  'favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'og-image.png', 'placeholder.svg',
  'manifest.webmanifest', 'sw.js', 'ads.txt', 'rates/index.html', 'archive/index.html',
  'rashifal/index.html', 'quiz/index.html', 'quiz/daily/index.html', 'stories/index.html',
  'saved/index.html', 'contact/index.html', 'about/index.html', 'editorial-policy/index.html',
  'privacy-policy/index.html', 'privacy/index.html', 'disclaimer/index.html', 'dmca/index.html', 'terms/index.html', 'correction-policy/index.html',
  'lekhak/index.html', 'lekhak/praveen/index.html', 'lekhak/pooja-kumari/index.html',
  'lekhak/rahul-kumar/index.html', 'lekhak/deepesh-satti/index.html', 'search/index.html',
  'fonts/noto-sans-devanagari.woff2', 'fonts/noto-sans-latin.woff2',
  'fonts/noto-sans-devanagari-bold.woff2', 'fonts/noto-sans-latin-bold.woff2',
  'authors/praveen.svg', 'authors/pooja-kumari.svg', 'authors/rahul-kumar.svg', 'authors/deepesh-satti.svg',
  'admin/index.html', 'news/manual/index.html', '8f3a9c2e1b4d7a6f0e5c2b9a4d1e7c3f.txt',
  ...CATS.filter(c => c.s !== 'latest').map(c => `category/${c.s}/index.html`)
];
for (const f of requiredFiles) {
  if (!fs.existsSync('dist/' + f)) fail('dist/' + f + ' missing');
}

// 2. News & article checks
const dirs = fs.existsSync('dist/news') ? fs.readdirSync('dist/news').filter(d => d !== 'manual' && fs.existsSync(`dist/news/${d}/index.html`)) : [];
if (dirs.length < 1) fail('dist/news/ me ek bhi article page generate nahi hua');

const home = rd('dist/index.html') || fail('dist/index.html missing');
const links = [...new Set([...home.matchAll(/href="\/news\/([^"\/]+)\/"/g)].map(m => m[1]))];
const broken = links.filter(s => !fs.existsSync(`dist/news/${s}/index.html`));
if (broken.length) fail('Homepage me broken article links: ' + broken.join(', '));
const storiesHtml = rd('dist/stories/index.html') || '';
const storyLinks = [...new Set([...(home + storiesHtml).matchAll(/href="\/stories\/([^"\/]+)\/"/g)].map(m => m[1]))];
const brokenStories = storyLinks.filter(s => !fs.existsSync(`dist/stories/${s}/index.html`));
if (brokenStories.length) fail('Broken /stories/ links: ' + brokenStories.join(', '));
if (broken.length) fail('homepage ke ye news links 404 denge: ' + broken.slice(0, 5).join(', '));
if ((home.match(/<h1[\s>]/g) || []).length !== 1) fail('homepage par exactly 1 <h1> hona chahiye');
if (/स्रोत\s*पर\s*पढ/.test(home)) fail('homepage par "स्रोत पर पढ़ें" bacha hai');
if (/Antigravity Fun Mode/i.test(home)) fail('homepage footer me "Antigravity Fun Mode" bacha hai');
if (!home.includes('खबरें AI की मदद से सरल, स्पष्ट हिंदी में तैयार की जाती हैं।')) fail('footer AI disclosure missing');
if (!home.includes('id="mNav"') || !home.includes('id="moreSheet"') || !home.includes('id="mDate"')) fail('mobile bottom nav, moreSheet ya mDate missing');
const mNavHtml = (home.match(/id="mNav"[\s\S]*?<\/nav>/) || [''])[0];
if (!mNavHtml.includes('<svg') || /[\u{1F300}-\u{1FAFF}]/u.test(mNavHtml)) fail('mNav me inline SVG chahiye, emoji nahi');
const cssText = (fs.existsSync('dist/_astro')
  ? fs.readdirSync('dist/_astro').filter(f => f.endsWith('.css')).map(f => rd('dist/_astro/' + f) || '').join('\n')
  : '') + '\n' + home;
if (!cssText.includes('min-height:50px') || !cssText.includes('min-width:44px')) fail('44x44px mobile tap target rule missing');
if ((!cssText.includes('object-position:50% 20%') && !cssText.includes('object-position:center') && !cssText.includes('object-position:top')) || !cssText.includes('prefers-reduced-motion') || !cssText.includes('-webkit-tap-highlight-color')) fail('image safe-zone, ticker reduced-motion ya tap-highlight rule missing');
if (home.includes('0029VbReplaceWithYourChannel')) fail('broken placeholder WhatsApp link abhi bhi HTML me hai');
if (!home.includes('https://chat.whatsapp.com/GA9I6JmIcXv3NVChfHZ3OZ')) fail('actual WhatsApp channel link missing');
if (fs.statSync('dist/fonts/noto-sans-devanagari.woff2').size >= 60 * 1024) fail('Devanagari font >= 60KB hai');
if (!((rd('dist/sw.js') || '').includes('oh-v2'))) fail('upgraded service worker missing');
if (/<img[^>]+src="\/cats\//.test(home)) fail('homepage me plain category SVG <img> abhi bhi render ho raha hai');

// 3. Quiz block check (must contain a real question & options, not news list)
const quizBlock = home.match(/id="homeQuiz"[\s\S]*?<\/section>/);
if (!quizBlock || !quizBlock[0].includes('hq-btn') || /href="\/news\//.test(quizBlock[0])) {
  fail('homepage GK quiz block me real quiz question/options missing ya news items aa rahe hain');
}

// 4. Sarkari category keyword validation + duplicate similarity check
if (!isSarkariJobOrScheme('एसएससी भर्ती 2026: ऑनलाइन आवेदन और अंतिम तिथि जारी', '')) fail('Sarkari positive check failed');
if (!isSarkariJobOrScheme('SSC की इन भर्तियों में नहीं होता इंटरव्यू, ₹1.42 लाख तक है बेसिक पे', '')) fail('Sarkari SSC plural check failed');
if (!isSarkariJobOrScheme('उत्तर प्रदेश में 15 करोड़ लोगों को मुफ्त राशन के साथ मिलेगा तेल, नमक और चना', '')) fail('Sarkari free ration check failed');
if (isSarkariJobOrScheme('विश्वविद्यालय दीक्षांत समारोह में राज्यपाल ने छात्रों को संबोधित किया', '')) fail('Sarkari convocation exclusion failed');
if (titleSimilarity('दिल्ली में नई इलेक्ट्रिक बस सेवा शुरू हुई', 'दिल्ली में नई इलेक्ट्रिक बस सेवा की शुरुआत') < 0.78) fail('Title similarity check failed');
const deduped = normalize([
  { id: 'd1', cat: 'Desh', title: 'दिल्ली में नई इलेक्ट्रिक बस सेवा शुरू हुई', body: 'विवरण।', date: '2026-12-16T10:00:00Z' },
  { id: 'd2', cat: 'Desh', title: 'दिल्ली में नई इलेक्ट्रिक बस सेवा की शुरुआत', body: 'विवरण।', date: '2026-12-16T09:00:00Z' }
]);
if (deduped.length !== 1) fail('normalize() ne duplicate headline nahi hataya');

const rawNews = (() => { try { return JSON.parse(rd('src/data/news.json') || '[]'); } catch { return []; } })();
const bySlug = new Map(normalize(rawNews).map(n => [n.slug, n]));
const jobsHtml = rd('dist/category/sarkari-yojana-jobs/index.html') || '';
for (const m of jobsHtml.matchAll(/<article class="card" id="([^"]+)"[\s\S]*?<h2><a class="cl"[^>]*>([^<]+)<\/a><\/h2>(?:\s*<p>([^<]*)<\/p>)?/g)) {
  const item = bySlug.get(m[1]);
  const fullDesc = `${m[3] || ''} ${item?.summary || ''} ${item?.body || ''}`;
  if (!isSarkariJobOrScheme(m[2], fullDesc)) fail('sarkari-yojana-jobs page par unrelated news mili: ' + m[2]);
}

// 5. Article SEO, Canonical, Person author, srcset & Self-hosted font check
if (home.includes('fonts.googleapis.com')) fail('homepage me external Google Fonts link abhi bhi maujood hai');
if (!home.includes('/fonts/noto-sans-devanagari.woff2')) fail('self-hosted Devanagari font preload/font-face missing');
if (!sm.includes('/lekhak/') || !sm.includes('/privacy-policy/')) fail('sitemap me /lekhak/ ya /privacy-policy/ missing');
if (sm.includes('/search/')) fail('/search/ noindex page sitemap me nahi hona chahiye');
const searchHtml = rd('dist/search/index.html') || fail('dist/search/index.html missing');
if (!searchHtml.includes('noindex')) fail('/search/ page par noindex meta missing');
if (resolveAuthorIdForCategory('Manoranjan') !== 'pooja-kumari') fail('Manoranjan author mapping failed');
if (resolveAuthorIdForCategory('Tech') !== 'rahul-kumar') fail('Tech author mapping failed');
if (resolveAuthorIdForCategory('Desh') !== 'deepesh-satti') fail('Desh author mapping failed');
if (resolveAuthorIdForCategory('Delhi') !== 'praveen') fail('Default fallback author mapping failed');
const lekhakHtml = rd('dist/lekhak/praveen/index.html') || fail('author page missing');
if (!lekhakHtml.includes('"@type":"Person"')) fail('author page par Person JSON-LD schema missing');

const art = rd(`dist/news/${dirs[0]}/index.html`);
for (const k of ['property="og:title"', 'property="og:image"', 'twitter:card" content="summary_large_image"', 'rel="canonical"', '"NewsArticle"', '"@type":"Person"', 'datePublished', 'dateModified', 'href="/lekhak/']) {
  if (!art.includes(k)) fail('article page me missing: ' + k);
}
const imgSlugs = dirs.filter(d => { const im = bySlug.get(d)?.img; return Boolean(im) && !isFallbackImg(im); });
for (const sl of imgSlugs.slice(0, 5)) {
  const imgArt = rd(`dist/news/${sl}/index.html`) || '';
  if (!imgArt.includes('srcset="')) fail(`article page me img hone par srcset missing: ${sl}`);
}

// 6. Verify Web Stories, Contact & Daily Quiz
const stIndex = rd('dist/stories/index.html') || fail('dist/stories/index.html missing');
const stLinks = [...new Set([...stIndex.matchAll(/href="\/stories\/([^"\/]+)\/"/g)].map(m => m[1]))];
if (!stLinks.length) fail('dist/stories/index.html me ek bhi story link nahi');
for (const sl of stLinks) {
  const sp = rd(`dist/stories/${sl}/index.html`);
  if (!sp || !/^<!doctype html>/i.test(sp.trim())) fail(`story page invalid -> /stories/${sl}/`);
}
const ct = rd('dist/contact/index.html') || fail('dist/contact/index.html missing');
if (!ct.includes('formsubmit.co') || !ct.includes('name="_honey"')) fail('contact form/honeypot missing');
const dq = rd('dist/quiz/daily/index.html') || fail('dist/quiz/daily/index.html missing');
if (!dq.includes('wikipedia.org/api/rest_v1/page/random/summary')) fail('daily quiz wikipedia API missing');

console.log(`AUTO-TEST OK: ${dirs.length} article pages, ${links.length} homepage links, ${stLinks.length} story decks, all ${requiredFiles.length} routes & 360px/quiz/jobs checks passed`);
