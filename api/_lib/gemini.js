// Gemini Free Tier Hindi News Rewriter with permanent KV cache + 10 calls/min rate limit + silent fallback
import crypto from 'crypto';
import { kvGet, kvSet, kvSetNX, kvIncr, kvDel } from './kv.js';

const SYSTEM_PROMPT = `Tum ek professional Hindi news editor ho. Ye article rewrite karo:
1) Same facts rakho — kuch add/delete mat karo
2) Naye shabd aur structure use karo (copy-paste jaisa na lage)
3) Simple, padhne layak Hindi rakho
4) Upar 3-4 line ka summary add karo
5) SEO-friendly heading rakho
6) Length original ke 80-110% ho`;

const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
const MAX_CALLS_PER_MIN = 10;
const MIN_CHARS = 500;

function rewriteKey(slug, content) {
  const safeSlug = String(slug || '').replace(/[^a-zA-Z0-9-]/g, '');
  if (safeSlug) return `oh:rw:${safeSlug}`;
  const hash = crypto.createHash('sha256').update(String(content || '')).digest('hex').slice(0, 16);
  return `oh:rw:h-${hash}`;
}

function parseGeminiJson(rawText = '') {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const cleanHi = s => String(s || '').replace(/[\u0A00-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/g, '').trim();
  const parsed = JSON.parse(cleaned);
  const heading = cleanHi(parsed.heading || '');
  const content = cleanHi(parsed.content || '');
  const impact = cleanHi(parsed.impact || '');
  const faqs = Array.isArray(parsed.faqs)
    ? parsed.faqs.map(x => ({ q: cleanHi(x?.q), a: cleanHi(x?.a) })).filter(x => x.q && x.a).slice(0, 4)
    : [];
  const summaryRaw = Array.isArray(parsed.summary_lines)
    ? parsed.summary_lines
    : String(parsed.summary || '').split(/\n+/);
  const summaryLines = summaryRaw
    .map(s => cleanHi(s).replace(/^[-•*\d.)\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 4);

  if (!content || content.length < 150) throw new Error('Empty/too-short rewrite output');
  return { heading, summaryLines, impact, faqs, content };
}

async function callGeminiRewrite(title, content) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY || '';
  if (!apiKey) throw new Error('GEMINI_API_KEY missing');

  const userPrompt = `निम्नलिखित हिंदी समाचार को अपने पेशेवर संपादकीय नियमों के अनुसार रीराइट करें (केवल शुद्ध देवनागरी/हिंदी) और केवल वैध JSON ऑब्जेक्ट लौटाएं:
{"heading": "SEO-friendly Hindi heading", "summary_lines": ["लाइन 1", "लाइन 2", "लाइन 3", "लाइन 4"], "impact": "2-3 वाक्यों में आम आदमी/पाठक पर इसका असर और मुख्य विश्लेषण", "faqs": [{"q": "सवाल 1?", "a": "सटीक उत्तर 1।"}, {"q": "सवाल 2?", "a": "सटीक उत्तर 2।"}, {"q": "सवाल 3?", "a": "सटीक उत्तर 3।"}], "content": "पूरा रीराइट किया गया लेख (पैराग्राफ़ के बीच \\n\\n रखें)"}

मूल शीर्षक: ${String(title || '').slice(0, 240)}

मूल लेख:
${String(content || '').slice(0, 8000)}`;

  let lastErr = null;
  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.45,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(18000),
      });
      if (resp.status === 429 || resp.status >= 500) {
        lastErr = new Error(`Gemini HTTP ${resp.status}`);
        continue;
      }
      if (!resp.ok) {
        lastErr = new Error(`Gemini HTTP ${resp.status}`);
        continue;
      }
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error('No candidate text');
      return parseGeminiJson(text);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All Gemini models failed');
}

export async function rewriteArticleOnce({ slug = '', title = '', content = '', bypassCache = false } = {}) {
  const plain = String(content || '').trim();
  if (plain.length < MIN_CHARS) {
    return { ok: false, skipped: true, reason: 'too_short', minChars: MIN_CHARS };
  }

  const key = rewriteKey(slug, plain);

  // 1. Permanent duplicate protection: return stored version immediately with ZERO API call
  if (!bypassCache) {
    const cached = await kvGet(key);
    if (cached && cached.content) {
      return { ok: true, cached: true, ...cached };
    }
  }

  // 2. Per-minute rate limit (max 10 Gemini calls per minute across site)
  const bucket = Math.floor(Date.now() / 60000);
  const count = await kvIncr(`oh:rl:rw:${bucket}`, 120);
  if (count > MAX_CALLS_PER_MIN) {
    return { ok: false, rateLimited: true, fallback: true };
  }

  // 3. Concurrency lock so parallel page views never fire duplicate Gemini calls
  const lockKey = `oh:lock:${key}`;
  const acquired = await kvSetNX(lockKey, '1', 30);
  if (!acquired && !bypassCache) {
    return { ok: false, locked: true, fallback: true };
  }

  try {
    const result = await callGeminiRewrite(title, plain);
    const stored = {
      ...result,
      rewrittenAt: new Date().toISOString(),
    };
    // Permanent store in KV (no TTL) so this article NEVER hits Gemini again
    await kvSet(key, stored);
    return { ok: true, cached: false, ...stored };
  } catch {
    return { ok: false, fallback: true };
  } finally {
    await kvDel(lockKey);
  }
}
