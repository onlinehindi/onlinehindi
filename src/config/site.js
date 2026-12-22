// Central site configuration (Task 6 & Task 8)
export const SITE_NAME = 'OnlineHindi';
export const CONTACT_EMAIL = 'contact@onlinehindi.in';
// TODO: "अपने इलाके की खबर भेजें" के लिए Google Form या mailto लिंक PUBLIC_TIP_URL में सेट करें
export const TIP_URL = String(
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_TIP_URL) ||
  (typeof process !== 'undefined' && process.env?.PUBLIC_TIP_URL) ||
  ''
).trim();

// WhatsApp चैनल / ग्रुप लिंक (PUBLIC_WA_CHANNEL_URL env var से ओवरराइड किया जा सकता है)
export const WA_CHANNEL_URL = String(
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_WA_CHANNEL_URL) ||
  (typeof process !== 'undefined' && process.env?.PUBLIC_WA_CHANNEL_URL) ||
  'https://chat.whatsapp.com/GA9I6JmIcXv3NVChfHZ3OZ'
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
