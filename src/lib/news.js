import raw from '../data/news.json';
import { normalize, sized } from './normalize.js';
export const items = normalize(raw);
export const newsPath = n => `/news/${n.slug}/`;
export const catPath = c => `/category/${c.s}/`;
export const imgSized = sized;
// Dedupe headlines for the breaking ticker
export const tickerItems = (n = 8) => items.slice(0, 40).slice(0, n);
