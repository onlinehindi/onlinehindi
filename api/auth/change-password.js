// POST /api/auth/change-password -> only logged-in admin can update password after confirming old password
import { verifySession, updateAdminPassword, readJsonBody } from '../_lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const sess = verifySession(req);
  if (!sess) return res.status(401).json({ ok: false, error: 'अनधिकृत: कृपया पहले लॉगिन करें।' });

  try {
    const body = await readJsonBody(req, 32 * 1024);
    const oldPassword = String(body.oldPassword || '');
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ ok: false, error: 'पुराना और नया पासवर्ड दोनों भरें।' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ ok: false, error: 'नया और कन्फ़र्म पासवर्ड मेल नहीं खा रहे।' });
    }

    const result = await updateAdminPassword(oldPassword, newPassword);
    if (!result.ok) return res.status(400).json(result);
    return res.status(200).json(result);
  } catch {
    return res.status(400).json({ ok: false, error: 'पासवर्ड अपडेट करने में त्रुटि।' });
  }
}
