// Мінімальний клієнт GitHub REST API: читання файлів і один коміт з кількох файлів у гілку.
// Токен: fine-grained personal access token з доступом Contents: Read and write лише до репозиторіїв сайтів.

export class GitHubError extends Error {
  constructor(message, status) { super(message); this.name = 'GitHubError'; this.status = status; }
}

export function github({ token, api = 'https://api.github.com', fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
  if (!token) throw new Error('GITHUB_TOKEN не задано');

  async function req(method, path, body, accept = 'application/vnd.github+json') {
    const res = await fetchImpl(`${api}${path}`, {
      method,
      headers: {
        Accept: accept,
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'cooperandhunter-admin',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch { /* не JSON */ }
      throw new GitHubError(`GitHub ${method} ${path.split('?')[0]}: ${res.status} ${msg}`.trim(), res.status);
    }
    return accept.includes('raw') ? res.text() : res.json();
  }

  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

  return {
    /** sha останнього коміту гілки */
    async head(repo, branch) {
      return (await req('GET', `/repos/${repo}/git/ref/heads/${enc(branch)}`)).object.sha;
    },
    /** Вміст текстового файлу на коміті ref або null, якщо файлу немає */
    async read(repo, path, ref) {
      try {
        return await req('GET', `/repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(ref)}`, null, 'application/vnd.github.raw+json');
      } catch (e) {
        if (e.status === 404) return null;
        throw e;
      }
    },
    /** Файли в теці на коміті ref: [{ name, path, sha, type }], порожньо, якщо теки немає */
    async list(repo, dir, ref) {
      try {
        const r = await req('GET', `/repos/${repo}/contents/${enc(dir)}?ref=${encodeURIComponent(ref)}`);
        return Array.isArray(r) ? r.map(({ name, path, sha, type }) => ({ name, path, sha, type })) : [];
      } catch (e) {
        if (e.status === 404) return [];
        throw e;
      }
    },
    /** Останні коміти гілки, що змінювали path: [{ sha, title, message, author, date }] */
    async commits(repo, branch, path, perPage = 30) {
      const r = await req('GET', `/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&path=${encodeURIComponent(path)}&per_page=${perPage}`);
      return r.map((c) => ({
        sha: c.sha,
        message: c.commit.message,
        title: c.commit.message.split('\n')[0],
        author: c.commit.author?.name || c.author?.login || '',
        date: c.commit.author?.date || c.commit.committer?.date || '',
      }));
    },
    /** Один коміт: батьки і змінені файли */
    async commitInfo(repo, sha) {
      const c = await req('GET', `/repos/${repo}/commits/${encodeURIComponent(sha)}`);
      return {
        sha: c.sha,
        title: c.commit.message.split('\n')[0],
        author: c.commit.author?.name || '',
        date: c.commit.author?.date || '',
        parents: c.parents.map((p) => p.sha),
        files: (c.files || []).map((f) => f.filename),
      };
    },
    /**
     * Один коміт поверх parent з файлами [{ path, content: string | Buffer | null }] (null: видалити файл).
     * Гілка переводиться без force: якщо її хтось встиг змінити, буде помилка 422 і store.mjs повторить.
     */
    async commit(repo, branch, parent, files, message, author) {
      const base = await req('GET', `/repos/${repo}/git/commits/${parent}`);
      const tree = [];
      for (const f of files) {
        if (f.content === null) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
        const blob = Buffer.isBuffer(f.content)
          ? await req('POST', `/repos/${repo}/git/blobs`, { content: f.content.toString('base64'), encoding: 'base64' })
          : await req('POST', `/repos/${repo}/git/blobs`, { content: f.content, encoding: 'utf-8' });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const t = await req('POST', `/repos/${repo}/git/trees`, { base_tree: base.tree.sha, tree });
      const c = await req('POST', `/repos/${repo}/git/commits`, {
        message, tree: t.sha, parents: [parent],
        ...(author ? { author: { ...author, date: new Date().toISOString() } } : {}),
      });
      await req('PATCH', `/repos/${repo}/git/refs/heads/${enc(branch)}`, { sha: c.sha, force: false });
      return c.sha;
    },
  };
}
