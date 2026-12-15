// Pure Node/ESM loader & normalizer for /data/manual-posts.json (supports Hindi // comments safely)
import fs from 'fs';
import path from 'path';
import { CATS, CAT_ALIAS } from '../cats.js';

export const MANUAL_CAT_MAP = {
  'राजनीति': 'Desh',
  'देश': 'Desh',
  'दुनिया': 'Duniya',
  'दिल्ली-एनसीआर': 'Delhi',
  'सरकारी योजना': 'Sarkari',
  'खेल': 'Khel',
  'मनोरंजन': 'Manoranjan',
  'तकनीक': 'Tech',
  'टेक्नोलॉजी': 'Tech',
  'व्यापार': 'Business',
  'बिज़नेस': 'Business',
  'ऑटोमोबाइल': 'Auto',
  'धर्म': 'Dharm',
  'अन्य': 'Desh',
};

// Strip // and /* */ comments outside JSON double-quoted strings
export function stripJsonComments(src = '') {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  return out.trim();
}

export function resolveManualCat(catRaw = '') {
  const s = String(catRaw || '').trim();
  if (!s) return 'Desh';
  if (MANUAL_CAT_MAP[s]) return MANUAL_CAT_MAP[s];
  if (CAT_ALIAS[s]) return CAT_ALIAS[s];
  const found = CATS.find(c => c.k !== 'Latest' && (c.k.toLowerCase() === s.toLowerCase() || c.s.toLowerCase() === s.toLowerCase() || c.h === s));
  return found ? found.k : 'Desh';
}

export function slugifyManual(rawSlug = '', title = '', id = '') {
  const base = String(rawSlug || '').trim() || String(title || '').trim();
  let clean = base
    .toLowerCase()
    .replace(/^manual-+/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!clean) {
    const cleanId = String(id || '').replace(/[^a-zA-Z0-9-]/g, '').replace(/^manual-+/i, '');
    clean = cleanId || 'post-' + Math.abs([...String(title || 'x')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36);
  }
  return `manual-${clean}`;
}

export function autoSummary(content = '', explicitSummary = '') {
  const s = String(explicitSummary || '').trim();
  if (s) return s;
  const lines = String(content || '')
    .split(/\n+/)
    .map(l => l.replace(/^#+\s*/, '').trim())
    .filter(Boolean);
  return lines.slice(0, 2).join(' ').slice(0, 260).trim();
}

export function parseTags(rawTags) {
  if (Array.isArray(rawTags)) {
    return [...new Set(rawTags.map(x => String(x || '').replace(/^#+/, '').trim()).filter(Boolean))].slice(0, 12);
  }
  return [...new Set(String(rawTags || '').split(/[\s,]+/).map(x => x.replace(/^#+/, '').trim()).filter(Boolean))].slice(0, 12);
}

export function toArticleRecord(p) {
  if (!p || typeof p !== 'object') return null;
  if (String(p.status || 'published').toLowerCase() === 'draft') return null;
  const id = String(p.id || p.slug || Date.now()).replace(/[^a-zA-Z0-9-]/g, '') || 'm1';
  const title = String(p.title || '').trim();
  const content = String(p.content ?? p.body ?? '').trim();
  if (!title || !content) return null;

  const slug = slugifyManual(p.slug, title, id);
  const cat = resolveManualCat(p.category || p.cat);
  const summary = autoSummary(content, p.summary);
  const tags = parseTags(p.tags);

  return {
    id: id.startsWith('m') ? id : `m${id}`,
    slug,
    title,
    summary,
    body: content,
    highlights: Array.isArray(p.highlights) ? p.highlights : [],
    cat,
    manualCat: String(p.category || '').trim(),
    date: p.date || new Date().toISOString(),
    img: String(p.image ?? p.img ?? '').trim(),
    tags,
    isManual: true,
    ai: false,
    aiImg: false,
    is_breaking: !!p.is_breaking,
  };
}

export function loadManualPosts(rootDir = process.cwd()) {
  const candidates = [
    path.join(rootDir, 'data', 'manual-posts.json'),
    path.resolve(rootDir, '..', 'data', 'manual-posts.json'),
  ];
  for (const fp of candidates) {
    try {
      if (!fs.existsSync(fp)) continue;
      const rawText = stripJsonComments(fs.readFileSync(fp, 'utf8'));
      const arr = JSON.parse(rawText || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.map(toArticleRecord).filter(Boolean);
    } catch {
      // Never break build if manual-posts.json is malformed
      return [];
    }
  }
  return [];
}
