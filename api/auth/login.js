// POST /api/auth/login -> verifies admin credentials (env ADMIN_PASSWORD or KV scrypt hash)
import { verifyAdminCredentials, createSessionToken, setSessionCookie, readJsonBody } from '../_lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  try {
    const body = await readJsonBody(req, 32 * 1024);
    const username = String(body.username || body.id || '').trim();
    const password = String(body.password || '');

    const valid = await verifyAdminCredentials(username, password);
    if (!valid) {
      return res.status(401).json({ ok: false, error: 'गलत लॉगिन आईडी या पासवर्ड।' });
    }

    const token = createSessionToken('admin');
    setSessionCookie(req, res, token);
    return res.status(200).json({ ok: true, user: 'admin' });
  } catch {
    return res.status(400).json({ ok: false, error: 'अमान्य अनुरोध।' });
  }
}
