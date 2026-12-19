// Canonical & cross-category headline helper (Task 1)
import { getSiteUrl } from '../config/site.js';

export function canonicalUrl(pathname = '/', siteObj = null) {
  const base = siteObj?.href || getSiteUrl();
  try {
    const u = new URL(pathname, base);
    u.search = '';
    u.hash = '';
    return u.href;
  } catch {
    const cleanPath = String(pathname || '/').split('?')[0].split('#')[0];
    return `${getSiteUrl()}${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}`;
  }
}

const CAT_ANGLE = {
  Desh: 'राष्ट्रीय परिप्रेक्ष्य',
  Duniya: 'अंतरराष्ट्रीय अपडेट',
  Delhi: 'दिल्ली-एनसीआर संदर्भ',
  Sarkari: 'योजना व अवसर',
  Tech: 'टेक्नोलॉजी विश्लेषण',
  Auto: 'ऑटो अपडेट',
  Business: 'आर्थिक असर',
  Manoranjan: 'मनोरंजन झलक',
  Khel: 'खेल अपडेट',
  Dharm: 'सांस्कृतिक संदर्भ',
};

// Vary headline subtly if the same article is surfaced under a secondary category while keeping canonical URL identical
export function categoryHeadlineVariant(article, displayCatKey = '') {
  const title = String(article?.title || '').trim();
  if (!displayCatKey || !article?.cat || displayCatKey === article.cat) return title;
  const angle = CAT_ANGLE[displayCatKey];
  if (!angle || title.startsWith(angle)) return title;
  return `${angle}: ${title}`;
}
