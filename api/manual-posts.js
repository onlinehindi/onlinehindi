// GET / POST / PUT / DELETE /api/manual-posts -> manual article CRUD (strictly separate from RSS news.json)
import { verifySession, readJsonBody } from './_lib/auth.js';
import { listManualPosts, createOrUpdateManualPost, deleteManualPost } from './_lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const urlObj = new URL(req.url || '/api/manual-posts', 'https://onlinehindi-three.vercel.app');

  if (req.method === 'GET') {
    const isAdminReq = urlObj.searchParams.get('admin') === '1';
    const slugFilter = urlObj.searchParams.get('slug') || '';
    if (isAdminReq) {
      res.setHeader('Cache-Control', 'no-store');
      if (!verifySession(req)) return res.status(401).json({ ok: false, error: 'लॉगिन आवश्यक है।' });
      const items = await listManualPosts({ includeDrafts: true });
      return res.status(200).json({ ok: true, items });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
    const items = await listManualPosts({ includeDrafts: false });
    if (slugFilter) {
      const post = items.find(p => p.slug === slugFilter || p.id === slugFilter) || null;
      return res.status(post ? 200 : 404).json({ ok: !!post, post });
    }
    return res.status(200).json({ ok: true, items });
  }

  // Write operations strictly require valid admin session
  res.setHeader('Cache-Control', 'no-store');
  if (!verifySession(req)) {
    return res.status(401).json({ ok: false, error: 'अनधिकृत: केवल लॉगिन किए हुए एडमिन ही बदलाव कर सकते हैं।' });
  }

  try {
    if (req.method === 'POST' || req.method === 'PUT') {
      const body = await readJsonBody(req, 2 * 1024 * 1024);
      const isEdit = req.method === 'PUT' || !!body.isEdit;
      const result = await createOrUpdateManualPost(body, isEdit);
      return res.status(result.ok ? 200 : 400).json(result);
    }

    if (req.method === 'DELETE') {
      let id = urlObj.searchParams.get('id') || '';
      if (!id) {
        try {
          const body = await readJsonBody(req, 32 * 1024);
          id = body.id || body.slug || '';
        } catch {}
      }
      const result = await deleteManualPost(id);
      return res.status(result.ok ? 200 : 400).json(result);
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || 'अमान्य डेटा।' });
  }
}
