// GET /api/auth/session -> reports login state & free KV/Blob readiness
// POST /api/auth/logout (rewritten to ?action=logout) -> clears admin session cookie
import { verifySession, clearSessionCookie } from '../_lib/auth.js';
import { isKvConfigured } from '../_lib/kv.js';
import { isGitHubConfigured } from '../_lib/github.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const url = String(req.url || '');
  const isLogout = req.query?.action === 'logout' || url.includes('action=logout') || url.includes('/logout') || req.method === 'POST' || req.method === 'DELETE';
  if (isLogout) {
    clearSessionCookie(req, res);
    return res.status(200).json({ ok: true });
  }
  const sess = verifySession(req);
  return res.status(200).json({
    ok: true,
    authenticated: !!sess,
    user: sess?.u || null,
    kvReady: isKvConfigured(),
    githubReady: isGitHubConfigured(),
    blobReady: !!process.env.BLOB_READ_WRITE_TOKEN,
    geminiReady: !!(process.env.GEMINI_API_KEY || process.env.GEMINI_KEY),
  });
}
