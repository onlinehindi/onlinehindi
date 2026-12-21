// POST /api/upload-image -> admin-only image upload to Vercel Blob Free (with safe size/type validation)
import { put } from '@vercel/blob';
import { verifySession, readJsonBody } from './_lib/auth.js';
import { isGitHubConfigured, writeRepoBinary } from './_lib/github.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB limit
const INLINE_FALLBACK_MAX = 300 * 1024; // 300 KB compressed fallback if BLOB_READ_WRITE_TOKEN is unconfigured

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  if (!verifySession(req)) {
    return res.status(401).json({ ok: false, error: 'अनधिकृत: इमेज अपलोड के लिए लॉगिन आवश्यक है।' });
  }

  try {
    const body = await readJsonBody(req, 6 * 1024 * 1024);
    const contentType = String(body.contentType || '').toLowerCase();
    const rawB64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!ALLOWED_MIME.has(contentType)) {
      return res.status(400).json({ ok: false, error: 'केवल JPG, PNG, WebP या GIF इमेज ही अपलोड करें।' });
    }
    if (!rawB64) {
      return res.status(400).json({ ok: false, error: 'इमेज डेटा खाली है।' });
    }

    const buf = Buffer.from(rawB64, 'base64');
    if (!buf.length || buf.length > MAX_BYTES) {
      return res.status(400).json({ ok: false, error: 'इमेज का आकार 4 MB से कम होना चाहिए।' });
    }

    const ext = contentType.split('/')[1].replace('jpeg', 'jpg');
    const safeName = `news/${Date.now()}-${String(body.filename || 'image').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'cover'}.${ext}`;

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(safeName, buf, {
        access: 'public',
        contentType,
        addRandomSuffix: true,
      });
      return res.status(200).json({ ok: true, url: blob.url, storage: 'vercel-blob' });
    }

    // Commit image directly to GitHub repo (free, permanent, instant raw URL) when Blob isn't linked
    if (isGitHubConfigured()) {
      const ghName = `public/img/upload-${Date.now()}-${String(body.filename || 'image').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32) || 'cover'}.${ext}`;
      const up = await writeRepoBinary(ghName, buf, `admin: upload image ${ghName}`);
      if (up.ok) {
        return res.status(200).json({ ok: true, url: up.rawUrl, storage: 'github' });
      }
    }

    // Fallback when Blob token isn't linked yet (local testing / small compressed WebP)
    if (buf.length <= INLINE_FALLBACK_MAX) {
      return res.status(200).json({
        ok: true,
        url: `data:${contentType};base64,${buf.toString('base64')}`,
        storage: 'inline-fallback',
      });
    }

    return res.status(400).json({
      ok: false,
      error: 'Vercel BLOB_READ_WRITE_TOKEN सेट नहीं है और इमेज 300KB से बड़ी है। कृपया छोटी इमेज चुनें या Blob कनेक्ट करें।',
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'इमेज अपलोड विफल रहा।' });
  }
}
