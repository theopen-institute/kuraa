// A repository made on GitHub for a new workspace's backup (0466): private, empty, named after the workspace, in the
// account the token kept for github.com reaches. GitHub's REST API: who the token is (GET /user), then the repository
// (POST /user/repos), another name tried where that one is taken. The core keeps its address as the workspace's backup
// and pushes to it, as to one whose address was pasted.
import type { BackupMakeContext, BackupMakeRequest, BackupMaker } from '@kuraa-writer/host-kit';

const API = 'https://api.github.com';
/** How many names are tried (`notes`, `notes-2`, …) before giving up. */
const TRIES = 20;

/**
 * A repository's name from a workspace's: GitHub takes letters, digits, `.`, `-` and `_`, at most 100; the rest
 * become dashes. A name of none of those is `kuraa-workspace`.
 */
export function repositoryName(name: string): string {
  const plain = name.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const slug = plain.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-{2,}/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 90);
  return slug && slug !== '_' ? slug : 'kuraa-workspace';
}

const headers = (token: string): Record<string, string> => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json',
});

/** GitHub's own message in an answer, if it gave one. */
async function said(res: Response): Promise<{ message: string; errors: string[] }> {
  const body = (await res.json().catch(() => null)) as { message?: unknown; errors?: unknown } | null;
  const errors = Array.isArray(body?.errors) ? body.errors.map((e: unknown) => (e && typeof e === 'object' ? String((e as { message?: unknown }).message ?? (e as { code?: unknown }).code ?? '') : String(e))) : [];
  return { message: typeof body?.message === 'string' ? body.message : '', errors };
}

const NO_TOKEN = 'GitHub did not take the token kept for github.com: give a new one in Settings › Components › You › Personal backup.';
const MAY_NOT = 'The token kept for github.com may not make repositories. A classic token needs the “repo” scope; a fine-grained one needs access to all repositories, with Administration and Contents: read and write.';

export const githubMaker: BackupMaker = {
  sites: ['github.com'],
  hosts: ['api.github.com'],
  label: 'Back up to GitHub',
  async make({ name, token }: BackupMakeRequest, { fetch, log }: BackupMakeContext): Promise<{ url: string }> {
    const who = await fetch(`${API}/user`, { headers: headers(token) });
    if (who.status === 401) throw new Error(NO_TOKEN);
    if (!who.ok) {
      const { message } = await said(who);
      throw new Error(`GitHub did not say whose the token is (${who.status}${message ? `: ${message}` : ''}).`);
    }
    const login = ((await who.json()) as { login?: unknown }).login;
    if (typeof login !== 'string' || !login) throw new Error('GitHub did not say whose the token is.');
    const base = repositoryName(name);
    for (let i = 1; i <= TRIES; i++) {
      const tried = i === 1 ? base : `${base}-${i}`;
      const res = await fetch(`${API}/user/repos`, {
        method: 'POST',
        headers: headers(token),
        body: JSON.stringify({ name: tried, private: true, auto_init: false, description: `Kuraa workspace: ${name}`.slice(0, 350) }),
      });
      if (res.status === 201) {
        const made = (await res.json()) as { clone_url?: unknown; full_name?: unknown };
        const url = typeof made.clone_url === 'string' ? made.clone_url : `https://github.com/${login}/${tried}.git`;
        log(`made a private repository on GitHub for ${name}: ${typeof made.full_name === 'string' ? made.full_name : `${login}/${tried}`}`);
        return { url };
      }
      const why = await said(res);
      // Taken already: the next name.
      if (res.status === 422 && [why.message, ...why.errors].some((m) => /already exists/i.test(m))) continue;
      if (res.status === 401) throw new Error(NO_TOKEN);
      if (res.status === 403 || res.status === 404) throw new Error(MAY_NOT);
      throw new Error(`GitHub did not make the repository (${res.status}${why.message ? `: ${why.message}` : ''}).`);
    }
    throw new Error(`Every name from ${base} to ${base}-${TRIES} is taken on your GitHub account: make one there and paste its address.`);
  },
};
