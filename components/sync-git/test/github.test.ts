import { describe, expect, it } from 'vitest';
import { githubMaker, repositoryName } from '../src/github.js';

type Answer = { status: number; body: unknown };

/** A fake GitHub: answers in turn, and what was asked. */
function github(answers: Answer[]) {
  const asked: { url: string; method: string; body: unknown; auth: string | null }[] = [];
  const fetch = async (input: string | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    asked.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null, auth: headers.get('authorization') });
    const a = answers.shift();
    if (!a) throw new Error(`nothing more to answer ${String(input)}`);
    return new Response(a.status === 204 ? null : JSON.stringify(a.body), { status: a.status });
  };
  return { asked, ctx: { fetch, log: () => undefined } };
}

const request = { name: 'My novel', site: 'github.com', token: 'ghp_x', user: 'oauth2' };
const me: Answer = { status: 200, body: { login: 'ada' } };

describe('a repository made on GitHub for a new workspace (0466)', () => {
  it('names it after the workspace, in what GitHub takes', () => {
    expect(repositoryName('My novel')).toBe('My-novel');
    expect(repositoryName('Notes: 2026 / drafts')).toBe('Notes-2026-drafts');
    expect(repositoryName('Café über')).toBe('Cafe-uber');
    expect(repositoryName('日本語')).toBe('kuraa-workspace');
    expect(repositoryName('.hidden.')).toBe('hidden');
    expect(repositoryName('x'.repeat(200))).toHaveLength(90);
  });

  it('makes a private, empty one with the token, and gives its address and id', async () => {
    const { asked, ctx } = github([me, { status: 201, body: { clone_url: 'https://github.com/ada/My-novel.git', full_name: 'ada/My-novel', id: 4242 } }]);
    await expect(githubMaker.make(request, ctx)).resolves.toEqual({ url: 'https://github.com/ada/My-novel.git', id: '4242' });
    expect(asked.map((a) => `${a.method} ${a.url}`)).toEqual(['GET https://api.github.com/user', 'POST https://api.github.com/user/repos']);
    expect(asked.every((a) => a.auth === 'Bearer ghp_x')).toBe(true);
    expect(asked[1]!.body).toMatchObject({ name: 'My-novel', private: true, auto_init: false });
  });

  it('tries the next name where one is taken', async () => {
    const taken: Answer = { status: 422, body: { message: 'Repository creation failed.', errors: [{ resource: 'Repository', code: 'custom', field: 'name', message: 'name already exists on this account' }] } };
    const { asked, ctx } = github([me, taken, taken, { status: 201, body: { clone_url: 'https://github.com/ada/My-novel-3.git' } }]);
    await expect(githubMaker.make(request, ctx)).resolves.toEqual({ url: 'https://github.com/ada/My-novel-3.git' });
    expect(asked.slice(1).map((a) => (a.body as { name: string }).name)).toEqual(['My-novel', 'My-novel-2', 'My-novel-3']);
  });

  it('says a token that may not make repositories, and one GitHub does not take', async () => {
    await expect(githubMaker.make(request, github([me, { status: 403, body: { message: 'Resource not accessible by personal access token' } }]).ctx)).rejects.toThrow(/can’t make repositories/);
    await expect(githubMaker.make(request, github([{ status: 401, body: { message: 'Bad credentials' } }]).ctx)).rejects.toThrow(/refused your token/);
  });

  it('says what GitHub said where it is something else', async () => {
    await expect(githubMaker.make(request, github([me, { status: 422, body: { message: 'Visibility can’t be private' } }]).ctx)).rejects.toThrow(/422: Visibility/);
  });
});

describe('a repository Kuraa made, deleted with its backup (0544)', () => {
  const del = { id: '4242', url: 'https://github.com/ada/My-novel.git', site: 'github.com', token: 'ghp_x', user: 'oauth2' };
  const repo = (more: Record<string, unknown> = {}): Answer => ({ status: 200, body: { id: 4242, full_name: 'ada/Renamed', private: true, owner: { login: 'ada' }, forks_count: 0, ...more } });
  const owner: Answer = { status: 200, body: [{ login: 'ada' }] };
  const none: Answer = { status: 200, body: [] };

  it('finds it by its id, checks it is yours, private and unshared, then deletes it by its name now', async () => {
    const { asked, ctx } = github([me, repo(), owner, none, { status: 204, body: null }]);
    await expect(githubMaker.delete!(del, ctx)).resolves.toBeUndefined();
    expect(asked.map((a) => `${a.method} ${a.url}`)).toEqual([
      'GET https://api.github.com/user',
      'GET https://api.github.com/repositories/4242',
      'GET https://api.github.com/repos/ada/Renamed/collaborators?per_page=100',
      'GET https://api.github.com/repos/ada/Renamed/invitations?per_page=100',
      'DELETE https://api.github.com/repos/ada/Renamed',
    ]);
  });

  it('leaves one no longer yours, public, forked, shared or with someone invited, deleting nothing', async () => {
    const tries: [Answer[], RegExp][] = [
      [[me, repo({ owner: { login: 'grace' } })], /no longer yours/],
      [[me, repo({ private: false })], /public now/],
      [[me, repo({ forks_count: 1 })], /has forks/],
      [[me, repo(), { status: 200, body: [{ login: 'ada' }, { login: 'grace' }] }], /shared with grace/],
      [[me, repo(), owner, { status: 200, body: [{ invitee: { login: 'grace' } }] }], /grace invited/],
      [[me, repo(), { status: 403, body: { message: 'Must have push access' } }], /who else may reach/],
    ];
    for (const [answers, why] of tries) {
      const { asked, ctx } = github(answers);
      await expect(githubMaker.delete!(del, ctx)).rejects.toThrow(why);
      expect(asked.some((a) => a.method === 'DELETE')).toBe(false);
    }
  });

  it('says one GitHub does not show the token, a token that may not delete, and an id that is not one', async () => {
    await expect(githubMaker.delete!(del, github([me, { status: 404, body: { message: 'Not Found' } }]).ctx)).rejects.toThrow(/may be deleted already/);
    await expect(githubMaker.delete!(del, github([me, repo(), owner, none, { status: 403, body: { message: 'Must have admin rights to Repository.' } }]).ctx)).rejects.toThrow(/delete_repo/);
    const { asked, ctx } = github([]);
    await expect(githubMaker.delete!({ ...del, id: '../ada/x' }, ctx)).rejects.toThrow(/not a GitHub repository/);
    expect(asked).toEqual([]);
  });
});
