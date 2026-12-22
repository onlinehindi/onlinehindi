// Single-source-of-truth dynamic author loader (reads src/data/authors.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function loadAuthorsJson() {
  const __dir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(__dir, 'authors.json'),
    path.join(process.cwd(), 'src', 'data', 'authors.json'),
    path.resolve(process.cwd(), '..', 'src', 'data', 'authors.json'),
  ];
  for (const fp of candidates) {
    try {
      if (fs.existsSync(fp)) {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {}
  }
  return [
    {
      id: 'praveen',
      slug: 'praveen',
      name: 'Praveen',
      role: 'मुख्य संपादक',
      bio: 'प्रवीण OnlineHindi के मुख्य संपादक हैं।',
      avatar: '/authors/praveen.svg',
      categories: [],
      expertise: ['मुख्य संपादन'],
      email: 'contact@onlinehindi.in',
      social: { x: 'https://x.com/onlinehindi', contact: '/contact/' },
      real: true,
      isDefault: true,
    },
  ];
}

export const AUTHORS = loadAuthorsJson().map(a => ({
  ...a,
  id: String(a.id || a.slug || 'praveen'),
  slug: String(a.slug || a.id || 'praveen'),
  avatar: String(a.avatar || a.image || '/authors/praveen.svg'),
  image: String(a.avatar || a.image || '/authors/praveen.svg'),
  categories: Array.isArray(a.categories) ? a.categories : [],
  expertise: Array.isArray(a.expertise) ? a.expertise : [],
  email: a.email || 'contact@onlinehindi.in',
  social: a.social || { x: '', contact: '/contact/' },
  real: a.real !== false,
  isDefault: Boolean(a.isDefault),
}));

export const DESK_AUTHOR = {
  id: 'onlinehindi-desk',
  slug: '',
  name: 'OnlineHindi डेस्क',
  nameHi: 'OnlineHindi डेस्क',
  role: 'संपादकीय डेस्क',
  bio: 'OnlineHindi संपादकीय डेस्क।',
  avatar: '/authors/praveen.svg',
  image: '/authors/praveen.svg',
  real: false,
  isDefault: true,
};

export const DEFAULT_AUTHOR = AUTHORS.find(a => a.isDefault) || AUTHORS[0];

export function getAuthorById(idOrSlug) {
  const key = String(idOrSlug || '').trim().toLowerCase();
  if (!key) return null;
  return AUTHORS.find(a => a.id.toLowerCase() === key || a.slug.toLowerCase() === key) || null;
}

export function resolveAuthorIdForCategory(catKey = '') {
  const ck = String(catKey || '').trim().toLowerCase();
  if (ck) {
    // Non-default specialists take priority over default fallback
    const specialist = AUTHORS.find(a => !a.isDefault && a.categories.some(c => String(c).toLowerCase() === ck));
    if (specialist) return specialist.id;
    const anyMatch = AUTHORS.find(a => a.categories.some(c => String(c).toLowerCase() === ck));
    if (anyMatch) return anyMatch.id;
  }
  return DEFAULT_AUTHOR.id;
}

export function authorForArticle(n) {
  if (!n) return DEFAULT_AUTHOR?.real ? DEFAULT_AUTHOR : DESK_AUTHOR;
  const byId = getAuthorById(n.author_id || n.authorId || n.authorSlug);
  if (byId) return byId.real ? byId : DESK_AUTHOR;
  const resolved = getAuthorById(resolveAuthorIdForCategory(n.cat)) || DEFAULT_AUTHOR;
  return resolved?.real ? resolved : DESK_AUTHOR;
}

export const authorHref = a => (a?.slug ? `/lekhak/${a.slug}/` : '/lekhak/');
