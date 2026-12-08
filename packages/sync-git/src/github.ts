// A repository made on GitHub for a new workspace's backup (0466): private, empty, named after the workspace, in the
// account the token kept for github.com reaches. GitHub's REST API: who the token is (GET /user), then the repository
// (POST /user/repos), another name tried where that one is taken. The core keeps its address as the workspace's backup
// and pushes to it, as to one whose address was pasted, with the id GitHub gave it.
//
// Deleted again as its backup is removed, where the person ticks it (0544): found by that id (GET /repositories/:id),
// never by name, and only where GitHub still says it is the token's own, private, and shared with no one (no
// collaborator or invitation but its owner, no fork); then DELETE /repos/:owner/:name.
import type { BackupDeleteRequest, BackupMakeContext, BackupMakeRequest, BackupMaker } from '@kuraa-writer/host-kit';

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

const MAY_NOT_DELETE = 'The token kept for github.com may not delete repositories. A classic token needs the “delete_repo” scope as well as “repo”; a fine-grained one, Administration: read and write. Or delete it on GitHub (Settings, at the foot of the repository’s page).';

/** Whose the token is, by GitHub's login. */
async function whose(token: string, fetch: BackupMakeContext['fetch']): Promise<string> {
  const who = await fetch(`${API}/user`, { headers: headers(token) });
  if (who.status === 401) throw new Error(NO_TOKEN);
  if (!who.ok) {
    const { message } = await said(who);
    throw new Error(`GitHub did not say whose the token is (${who.status}${message ? `: ${message}` : ''}).`);
  }
  const login = ((await who.json()) as { login?: unknown }).login;
  if (typeof login !== 'string' || !login) throw new Error('GitHub did not say whose the token is.');
  return login;
}

/** The logins a list GitHub gave names (collaborators, or invitations' invitees), but `owner`'s; null where it gave none. */
async function othersIn(res: Response, owner: string, of: 'login' | 'invitee'): Promise<string[] | null> {
  if (!res.ok) return null;
  const list = (await res.json().catch(() => null)) as unknown;
  if (!Array.isArray(list)) return null;
  return list
    .map((x: unknown) => {
      const o = x as { login?: unknown; invitee?: { login?: unknown } | null };
      const login = of === 'login' ? o?.login : o?.invitee?.login;
      return typeof login === 'string' ? login : '(someone)';
    })
    .filter((l) => l.toLowerCase() !== owner.toLowerCase());
}

/** Delete a repository made for a backup: by the id GitHub gave it, only where it is the token's own, private, and unshared. */
async function deleteMadeRepository({ id, token }: BackupDeleteRequest, { fetch, log }: BackupMakeContext): Promise<void> {
  if (!/^\d+$/.test(id)) throw new Error('That is not the id of a repository on GitHub: nothing was deleted.');
  const login = await whose(token, fetch);
  const found = await fetch(`${API}/repositories/${id}`, { headers: headers(token) });
  if (found.status === 401) throw new Error(NO_TOKEN);
  if (found.status === 404) throw new Error('GitHub does not show the token this repository: it may be deleted already (then remove the backup without deleting it), or the token may not reach it. Nothing was deleted.');
  if (!found.ok) {
    const { message } = await said(found);
    throw new Error(`GitHub did not say which repository it is (${found.status}${message ? `: ${message}` : ''}). Nothing was deleted.`);
  }
  const repo = (await found.json()) as { id?: unknown; full_name?: unknown; private?: unknown; owner?: { login?: unknown }; forks_count?: unknown };
  const fullName = typeof repo.full_name === 'string' ? repo.full_name : '';
  const owner = typeof repo.owner?.login === 'string' ? repo.owner.login : '';
  if (String(repo.id) !== id || !fullName || !owner) throw new Error('GitHub did not say which repository it is. Nothing was deleted.');
  const not = (why: string) => new Error(`${fullName} ${why}, so Kuraa leaves it: delete it on GitHub if you mean to. Nothing was deleted.`);
  if (owner.toLowerCase() !== login.toLowerCase()) throw not(`is no longer yours (${owner}’s)`);
  if (repo.private !== true) throw not('is public now');
  if (typeof repo.forks_count === 'number' && repo.forks_count > 0) throw not('has forks, which deleting it would delete too');
  const others = await othersIn(await fetch(`${API}/repos/${fullName}/collaborators?per_page=100`, { headers: headers(token) }), owner, 'login');
  if (others === null) throw new Error(`GitHub did not say who else may reach ${fullName}. Nothing was deleted.`);
  if (others.length) throw not(`is shared with ${others.join(', ')}`);
  const invited = await othersIn(await fetch(`${API}/repos/${fullName}/invitations?per_page=100`, { headers: headers(token) }), owner, 'invitee');
  if (invited === null) throw new Error(`GitHub did not say who is invited to ${fullName}. Nothing was deleted.`);
  if (invited.length) throw not(`has ${invited.join(', ')} invited to it`);
  const res = await fetch(`${API}/repos/${fullName}`, { method: 'DELETE', headers: headers(token) });
  if (res.status === 204) {
    log(`deleted the repository made on GitHub for this backup: ${fullName} (GitHub keeps it 90 days to restore)`);
    return;
  }
  if (res.status === 401) throw new Error(NO_TOKEN);
  if (res.status === 403 || res.status === 404) throw new Error(MAY_NOT_DELETE);
  const why = await said(res);
  throw new Error(`GitHub did not delete ${fullName} (${res.status}${why.message ? `: ${why.message}` : ''}).`);
}

export const githubMaker: BackupMaker = {
  sites: ['github.com'],
  hosts: ['api.github.com'],
  label: 'Back up to GitHub',
  async make({ name, token }: BackupMakeRequest, { fetch, log }: BackupMakeContext): Promise<{ url: string; id?: string }> {
    const login = await whose(token, fetch);
    const base = repositoryName(name);
    for (let i = 1; i <= TRIES; i++) {
      const tried = i === 1 ? base : `${base}-${i}`;
      const res = await fetch(`${API}/user/repos`, {
        method: 'POST',
        headers: headers(token),
        body: JSON.stringify({ name: tried, private: true, auto_init: false, description: `Kuraa workspace: ${name}`.slice(0, 350) }),
      });
      if (res.status === 201) {
        const made = (await res.json()) as { clone_url?: unknown; full_name?: unknown; id?: unknown };
        const url = typeof made.clone_url === 'string' ? made.clone_url : `https://github.com/${login}/${tried}.git`;
        log(`made a private repository on GitHub for ${name}: ${typeof made.full_name === 'string' ? made.full_name : `${login}/${tried}`}`);
        // Which it is, as GitHub knows it whatever it is renamed to (0544): for deleting it, and no other, later.
        return typeof made.id === 'number' && Number.isSafeInteger(made.id) ? { url, id: String(made.id) } : { url };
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
  delete: deleteMadeRepository,
};
