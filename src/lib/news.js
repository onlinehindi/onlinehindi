import raw from '../data/news.json';
import { normalize, sized, catCover } from './normalize.js';

export const items = normalize(raw);
export const newsPath = n => `/news/${n.slug}/`;
export const catPath = c => `/category/${c.s}/`;
export const imgSized = sized;
export const coverImg = (n, w = 600, h = 340) => (n?.img ? sized(n.img, w, h) : catCover(n?.cat));
export const tickerItems = (n = 10) => items.slice(0, n);
