// 100% Free KV-backed Newsletter subscriber store (POST subscribe, Admin GET list)
import { kvGet, kvSet } from './_lib/kv.js';
import { verifySession, readJsonBody } from './_lib/auth.js';

const KV_NL_KEY = 'oh:newsletter:subs';
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,20}$/;

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    if (!verifySession(req)) return res.status(401).json({ ok: false, error: 'लॉगिन आवश्यक है।' });
    const subs = (await kvGet(KV_NL_KEY)) || [];
    return res.status(200).json({ ok: true, count: subs.length, items: subs });
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  try {
    const body = await readJsonBody(req, 16 * 1024);
    const email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ ok: false, error: 'कृपया सही ईमेल पता दर्ज करें।' });
    }

    const subs = (await kvGet(KV_NL_KEY)) || [];
    const list = Array.isArray(subs) ? subs : [];
    if (list.some(s => s.email === email)) {
      return res.status(200).json({ ok: true, already: true, message: 'आपका ईमेल पहले से ही जुड़ा हुआ है!' });
    }

    list.unshift({ email, date: new Date().toISOString() });
    await kvSet(KV_NL_KEY, list.slice(0, 5000));
    return res.status(200).json({ ok: true, message: 'धन्यवाद! आप OnlineHindi न्यूज़लेटर से जुड़ गए हैं।' });
  } catch {
    return res.status(400).json({ ok: false, error: 'सदस्यता सहेजने में त्रुटि।' });
  }
}
