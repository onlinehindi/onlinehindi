// GitHub REST API persistence helper for Vercel -> repo JSON commits (authors.json / categories.json)
import fs from 'node:fs';
import path from 'node:path';

export function isGitHubConfigured() {
  return Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO);
}

function getGhConfig() {
  return {
    token: String(process.env.GITHUB_TOKEN || '').trim(),
    repo: String(process.env.GITHUB_REPO || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/|\/$/g, ''),
    branch: String(process.env.GITHUB_BRANCH || 'main').trim() || 'main',
  };
}

function localFilePath(repoPath) {
  return path.join(process.cwd(), ...repoPath.split('/'));
}

export async function readRepoJson(repoPath, fallback = []) {
  if (isGitHubConfigured()) {
    const { token, repo, branch } = getGhConfig();
    try {
      const url = `https://api.github.com/repos/${repo}/contents/${repoPath}?ref=${encodeURIComponent(branch)}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'OnlineHindi-Admin/2.0',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const j = await res.json();
        const txt = Buffer.from(String(j.content || '').replace(/\n/g, ''), 'base64').toString('utf8');
        return { data: JSON.parse(txt), sha: j.sha, source: 'github' };
      }
    } catch {}
  }
  try {
    const fp = localFilePath(repoPath);
    if (fs.existsSync(fp)) {
      return { data: JSON.parse(fs.readFileSync(fp, 'utf8')), sha: null, source: 'local' };
    }
  } catch {}
  return { data: fallback, sha: null, source: 'fallback' };
}

export function getGitHubRawBase() {
  if (!isGitHubConfigured()) return '';
  const { repo, branch } = getGhConfig();
  return `https://raw.githubusercontent.com/${repo}/${branch}`;
}

export async function writeRepoBinary(repoPath, buffer, commitMessage = 'chore: upload media via OnlineHindi Admin') {
  if (!isGitHubConfigured()) return { ok: false, error: 'GitHub not configured' };
  const { token, repo, branch } = getGhConfig();
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${repoPath}`;
  let sha = undefined;
  try {
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'OnlineHindi-Admin/2.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (getRes.ok) sha = (await getRes.json()).sha;
  } catch {}
  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'OnlineHindi-Admin/2.0',
    },
    body: JSON.stringify({
      message: commitMessage,
      content: Buffer.from(buffer).toString('base64'),
      branch,
      ...(sha ? { sha } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!putRes.ok) {
    const errTxt = await putRes.text().catch(() => '');
    return { ok: false, error: `GitHub upload error (${putRes.status}): ${errTxt.slice(0, 140)}` };
  }
  return { ok: true, mode: 'github', rawUrl: `${getGitHubRawBase()}/${repoPath}` };
}

export async function writeRepoJson(repoPath, data, commitMessage = 'chore: update config via OnlineHindi Admin') {
  const jsonText = JSON.stringify(data, null, 2) + '\n';

  if (isGitHubConfigured()) {
    const { token, repo, branch } = getGhConfig();
    const apiUrl = `https://api.github.com/repos/${repo}/contents/${repoPath}`;
    let sha = undefined;
    try {
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'OnlineHindi-Admin/2.0',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (getRes.ok) {
        const cur = await getRes.json();
        sha = cur.sha;
      }
    } catch {}

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'OnlineHindi-Admin/2.0',
      },
      body: JSON.stringify({
        message: commitMessage,
        content: Buffer.from(jsonText, 'utf8').toString('base64'),
        branch,
        ...(sha ? { sha } : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!putRes.ok) {
      const errTxt = await putRes.text().catch(() => '');
      return { ok: false, error: `GitHub API error (${putRes.status}): ${errTxt.slice(0, 180)}` };
    }
    const out = await putRes.json().catch(() => ({}));
    return { ok: true, mode: 'github', commitSha: out?.commit?.sha || '' };
  }

  // Local dev fallback (non-persistent on read-only Vercel serverless without GITHUB_TOKEN)
  try {
    const fp = localFilePath(repoPath);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, jsonText, 'utf8');
    return { ok: true, mode: 'local', warning: 'GITHUB_TOKEN/GITHUB_REPO सेट नहीं हैं — बदलाव केवल लोकल फ़ाइल में सेव हुए।' };
  } catch (e) {
    return { ok: false, error: 'GITHUB_TOKEN और GITHUB_REPO env vars Vercel में सेट करें ताकि बदलाव रिपॉज़िटरी में कमिट हों।' };
  }
}
