// POST /api/rewrite -> One-time Gemini Free Tier Hindi article rewrite + permanent KV store + 10/min cap
import fs from 'fs';
import path from 'path';
import { verifySession, readJsonBody } from './_lib/auth.js';
import { rewriteArticleOnce } from './_lib/gemini.js';
import { listManualPosts } from './_lib/store.js';

function findStaticNewsBySlug(slug) {
  if (!slug) return null;
  const candidates = [
    path.join(process.cwd(), 'src', 'data', 'news.json'),
    path.resolve(process.cwd(), '..', 'src', 'data', 'news.json'),
  ];
  for (const fp of candidates) {
    try {
      if (!fs.existsSync(fp)) continue;
      const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (!Array.isArray(arr)) continue;
      return arr.find(n => (n.slug || n.id) === slug) || null;
    } catch {}
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, fallback: true });

  try {
    const body = await readJsonBody(req, 512 * 1024);
    const slug = String(body.slug || '').replace(/[^a-zA-Z0-9-]/g, '');
    const isAdminDraft = !!body.forceAdmin;

    // Admin editor "✨ AI से Rewrite" button requires active admin session
    if (isAdminDraft) {
      if (!verifySession(req)) {
        return res.status(401).json({ ok: false, error: 'अनधिकृत: लॉगिन आवश्यक है।' });
      }
      const resRewrite = await rewriteArticleOnce({
        slug,
        title: String(body.title || ''),
        content: String(body.content || ''),
        bypassCache: true,
      });
      return res.status(200).json(resRewrite);
    }

    // Public article view: verify article exists in manual store or static news.json so public quota cannot be abused
    let sourceTitle = '';
    let sourceContent = '';

    if (slug) {
      const manual = await listManualPosts({ includeDrafts: false });
      const mPost = manual.find(p => p.slug === slug);
      if (mPost) {
        sourceTitle = mPost.title;
        sourceContent = mPost.content;
      } else {
        const sPost = findStaticNewsBySlug(slug);
        if (sPost) {
          sourceTitle = sPost.title || '';
          sourceContent = sPost.body || sPost.summary || '';
        }
      }
    }

    // If static build didn't bundle news.json in serverless trace, allow client-supplied text ONLY when slug is valid & >=500 chars
    if (!sourceContent && slug && String(body.content || '').trim().length >= 500) {
      sourceTitle = String(body.title || '');
      sourceContent = String(body.content || '');
    }

    if (!sourceContent) {
      return res.status(200).json({ ok: false, fallback: true });
    }

    const result = await rewriteArticleOnce({
      slug,
      title: sourceTitle,
      content: sourceContent,
      bypassCache: false,
    });
    return res.status(200).json(result);
  } catch {
    return res.status(200).json({ ok: false, fallback: true });
  }
}
