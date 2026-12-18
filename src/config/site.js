// Central site configuration (Task 6 & Task 8)
export const SITE_NAME = 'OnlineHindi';
export const CONTACT_EMAIL = 'contact@onlinehindi.in';

// TODO: अपना असली WhatsApp चैनल लिंक यहाँ डालें (या PUBLIC_WA_CHANNEL_URL env var सेट करें)। खाली ('') होने पर टूटा हुआ लिंक छुपा रहेगा।
export const WA_CHANNEL_URL = String(
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_WA_CHANNEL_URL) ||
  (typeof process !== 'undefined' && process.env?.PUBLIC_WA_CHANNEL_URL) ||
  ''
).trim();

export const HAS_WA_CHANNEL = Boolean(WA_CHANNEL_URL);

export function getSiteUrl() {
  const envUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) ||
    (typeof process !== 'undefined' && (process.env.PUBLIC_SITE_URL || process.env.SITE_URL)) ||
    (typeof process !== 'undefined' && process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '');
  return String(envUrl || 'https://onlinehindi-three.vercel.app').replace(/\/$/, '');
}
