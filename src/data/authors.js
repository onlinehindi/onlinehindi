// Single-source-of-truth dynamic author loader (reads src/data/authors.json)
import fs from 'node:fs';
import path from 'node:path';

function loadAuthorsJson() {
  const candidates = [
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
  isDefault: Boolean(a.isDefault),
}));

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
  if (!n) return DEFAULT_AUTHOR;
  const byId = getAuthorById(n.author_id || n.authorId || n.authorSlug);
  if (byId) return byId;
  return getAuthorById(resolveAuthorIdForCategory(n.cat)) || DEFAULT_AUTHOR;
}
