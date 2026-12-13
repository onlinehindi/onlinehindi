import { defineConfig } from 'astro/config';
const v = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export default defineConfig({ site: process.env.SITE_URL || (v ? `https://${v}` : 'https://onlinehindi.vercel.app'), integrations: [] });
