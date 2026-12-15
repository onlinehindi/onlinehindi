// GET /api/auth/session -> reports login state & free KV/Blob readiness
import { verifySession } from '../_lib/auth.js';
import { isKvConfigured } from '../_lib/kv.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const sess = verifySession(req);
  return res.status(200).json({
    ok: true,
    authenticated: !!sess,
    user: sess?.u || null,
    kvReady: isKvConfigured(),
    blobReady: !!process.env.BLOB_READ_WRITE_TOKEN,
    geminiReady: !!(process.env.GEMINI_API_KEY || process.env.GEMINI_KEY),
  });
}
