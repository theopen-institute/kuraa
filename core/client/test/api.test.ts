// What the client asks of the host is asked at the address meant: a name put in a path is one
// part of it, whatever characters it has (0136).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HostApi } from '../src/api.js';
import { SHARED_FOR_MS } from '../src/hostApi.js';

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

// A page's parts starting together asked for the same reading, each a round trip on a slow line (0911).
describe('a reading asked again while on its way', () => {
  it('shares the answer, each its own copy, and anything else asked starts afresh', async () => {
    const asked: string[] = [];
    let n = 0;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      asked.push(`${init?.method ?? 'GET'} ${url}`);
      const body = JSON.stringify({ name: `w${++n}`, items: [1] });
      return new Promise<Response>((r) => setTimeout(() => r(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })), 5));
    });
    const api = new HostApi('http://host.example/', 'code');
    const [a, b] = await Promise.all([api.workspace(), api.workspace()]);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    expect(asked).toEqual(['GET http://host.example/api/workspace']);
    // Asked once the first answer came: asked again.
    await api.workspace();
    expect(asked).toHaveLength(2);
    // A change while a reading is on its way: the reading asked after it is its own.
    const first = api.workspace();
    await api.setOrder('', ['a.md']);
    await Promise.all([first, api.workspace()]);
    expect(asked.filter((x) => x === 'GET http://host.example/api/workspace')).toHaveLength(4);
  });

  it('is shared no further once the change feed has said something changed: the one asked for it is its own (1000 A4)', async () => {
    const asked: string[] = [];
    let n = 0;
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      const body = JSON.stringify({ files: [{ path: `listed-${++n}.md` }] });
      return new Promise<Response>((r) => setTimeout(() => r(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })), 5));
    });
    const api = new HostApi('http://host.example/', 'code');
    // The list asked; the host lists its files before the change lands; the feed says the files changed.
    const before = api.tree();
    api.changeHeard();
    const after = api.tree();
    const [a, b] = await Promise.all([before, after]);
    expect(asked).toEqual(['http://host.example/api/tree', 'http://host.example/api/tree']);
    expect(a).not.toEqual(b);
    // Asked again while the one asked after the change is on its way: that one shared.
    const again = [api.tree(), api.tree()];
    await Promise.all(again);
    expect(asked).toHaveLength(3);
  });

  it('is shared no further once it has been on its way for long: one never answered holds nothing up (0985)', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      vi.stubGlobal('fetch', () => {
        // The first is never answered; any after it is.
        if (++n === 1) return new Promise<Response>(() => undefined);
        return Promise.resolve(new Response(JSON.stringify({ name: 'answered' }), { status: 200, headers: { 'content-type': 'application/json' } }));
      });
      const api = new HostApi('http://host.example/', 'code');
      void api.workspace();
      // Asked again soon: shared with the first, so no more asked of the host.
      void api.workspace();
      expect(n).toBe(1);
      vi.advanceTimersByTime(SHARED_FOR_MS + 1);
      expect(await api.workspace()).toMatchObject({ name: 'answered' });
      expect(n).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
