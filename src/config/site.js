// Central site configuration (Task 6 & Task 8)
export const SITE_NAME = 'OnlineHindi';
export const CONTACT_EMAIL = 'contact@onlinehindi.in';

// TODO: अपना WhatsApp चैनल लिंक यहाँ डालें। खाली ('') छोड़ने पर फॉलो बटन अपने-आप छुप जाएगा।
export const WA_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbReplaceWithYourChannel';

export const HAS_WA_CHANNEL = Boolean(String(WA_CHANNEL_URL || '').trim());

export function getSiteUrl() {
  const envUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) ||
    (typeof process !== 'undefined' && (process.env.PUBLIC_SITE_URL || process.env.SITE_URL)) ||
    (typeof process !== 'undefined' && process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '');
  return String(envUrl || 'https://onlinehindi-three.vercel.app').replace(/\/$/, '');
}
