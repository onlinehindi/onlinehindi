import { defineConfig } from 'astro/config';
const v = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.PUBLIC_SITE_URL || process.env.SITE_URL || (v ? `https://${v}` : 'https://onlinehindi-three.vercel.app');
export default defineConfig({
  site: String(site).replace(/\/$/, ''),
  output: 'static',
  build: { inlineStylesheets: 'always' },
});
