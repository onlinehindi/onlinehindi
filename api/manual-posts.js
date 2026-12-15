// GET / POST / PUT / DELETE /api/manual-posts -> Admin & public API for manual + website posts
import { verifySession, readJsonBody } from './_lib/auth.js';
import {
  listManualPosts,
  listAllAdminPosts,
  getAnyPostBySlug,
  getPublicOverlay,
  createOrUpdateManualPost,
  deleteManualPost,
} from './_lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const urlObj = new URL(req.url || '/api/manual-posts', 'https://onlinehindi-three.vercel.app');

  if (req.method === 'GET') {
    const isAdminReq = urlObj.searchParams.get('admin') === '1';
    const isOverlayReq = urlObj.searchParams.get('overlay') === '1';
    const slugFilter = urlObj.searchParams.get('slug') || '';

    if (isAdminReq) {
      res.setHeader('Cache-Control', 'no-store');
      if (!verifySession(req)) return res.status(401).json({ ok: false, error: 'लॉगिन आवश्यक है।' });
      const items = await listAllAdminPosts();
      return res.status(200).json({ ok: true, items });
    }

    if (isOverlayReq) {
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
      const overlay = await getPublicOverlay();
      return res.status(200).json({ ok: true, ...overlay });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40');
    if (slugFilter) {
      const resSlug = await getAnyPostBySlug(slugFilter);
      return res.status(resSlug.post ? 200 : 404).json({ ok: !!resSlug.post, post: resSlug.post, deleted: resSlug.deleted });
    }

    const items = await listManualPosts({ includeDrafts: false });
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
      const scope = urlObj.searchParams.get('scope') || '';
      if (!id) {
        try {
          const body = await readJsonBody(req, 32 * 1024);
          id = body.id || body.slug || '';
        } catch {}
      }
      const result = await deleteManualPost(id, scope);
      return res.status(result.ok ? 200 : 400).json(result);
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || 'अमान्य डेटा।' });
  }
}
