// POST /api/auth/logout -> clears admin session cookie
import { clearSessionCookie } from '../_lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  clearSessionCookie(req, res);
  return res.status(200).json({ ok: true });
}
