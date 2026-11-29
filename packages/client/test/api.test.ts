// What the client asks of the host is asked at the address meant: a name put in a path is one
// part of it, whatever characters it has (0135).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HostApi } from '../src/api.js';

afterEach(() => vi.unstubAllGlobals());

describe('names in a request’s path', () => {
  it('are one part of the path each, not a query, a fragment or further parts', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      return Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    const api = new HostApi('http://host.example/', 'code');
    // A group named team#1 was asked for as /api/groups/team: another group's members changed.
    await api.setGroupRole('team#1', 'someone', 'member');
    await api.setRole('a/b', 'admin');
    await api.removePerson('a?b');
    await api.makeOwner('a b');
    await api.revokeLink('../links');
    await api.removeDevice('k#1');
    await api.removeServer('k/1', true);
    await api.redoClash('op?x');
    await api.textAt('abc/def', 'notes & more.md');
    await api.companions('notes.md', '.marks', 'abc&path=other.md');
    expect(asked).toEqual([
      'http://host.example/api/groups/team%231',
      'http://host.example/api/peers/people/a%2Fb',
      'http://host.example/api/peers/people/a%3Fb',
      'http://host.example/api/peers/owner/a%20b',
      'http://host.example/api/peers/links/..%2Flinks',
      'http://host.example/api/peers/devices/k%231',
      'http://host.example/api/peers/servers/k%2F1?for-good=1',
      'http://host.example/api/clashes/op%3Fx/redo',
      'http://host.example/api/history/abc%2Fdef?path=notes%20%26%20more.md',
      'http://host.example/api/companions?path=notes.md&suffix=.marks&commit=abc%26path%3Dother.md',
    ]);
  });
});
