import { beforeEach, describe, expect, it } from 'vitest';
import { forgetLanes, inLane } from '../src/openingLane.js';

const HERE = 'http://127.0.0.1:47213/w/notes';

/** Requests as they are sent, each answered (or failed) when the test says. */
function host() {
  const sent: string[] = [];
  const answers = new Map<string, { answer: () => void; fail: () => void }>();
  const ask = (path: string, base = HERE, method = 'GET') =>
    inLane(base, method, path, () => {
      sent.push(path);
      return new Promise<Response>((answer, fail) => answers.set(path, { answer: () => answer(new Response('{}')), fail: () => fail(new Error('gone')) }));
    });
  return { sent, ask, answer: (p: string) => answers.get(p)!.answer(), fail: (p: string) => answers.get(p)!.fail() };
}
const turn = () => new Promise((r) => setTimeout(r, 0));

describe('what a page asks of a workspace still opening (1097)', () => {
  beforeEach(forgetLanes);

  it('leaves room for what is answered already: two of the rest at a time, the file list at once', async () => {
    const { sent, ask } = host();
    for (const p of ['/api/features', '/api/slots', '/api/peers', '/api/backups', '/api/tree?shown=1', '/api/files?path=a.md']) void ask(p);
    await turn();
    expect(sent).toEqual(['/api/features', '/api/slots', '/api/tree?shown=1', '/api/files?path=a.md']);
  });

  it('sends all the rest once it has answered one it held, but not for an early answer', async () => {
    const { sent, ask, answer } = host();
    for (const p of ['/api/features', '/api/slots', '/api/peers', '/api/backups', '/api/tree']) void ask(p);
    await turn();
    answer('/api/tree');
    await turn();
    expect(sent).not.toContain('/api/peers');
    answer('/api/slots');
    await turn();
    expect(sent).toEqual(expect.arrayContaining(['/api/peers', '/api/backups']));
    void ask('/api/person');
    void ask('/api/rooms');
    void ask('/api/runs');
    await turn();
    expect(sent.slice(-3)).toEqual(['/api/person', '/api/rooms', '/api/runs']);
  });

  it('gives a place on where a request fails, one after another, none left waiting', async () => {
    const { sent, ask, fail } = host();
    const paths = ['/api/a', '/api/b', '/api/c', '/api/d', '/api/e'];
    const asked = paths.map((p) => ask(p).catch(() => 'failed'));
    for (const p of paths) {
      await turn();
      fail(p);
    }
    expect(await Promise.all(asked)).toEqual(paths.map(() => 'failed'));
    expect(sent).toEqual(paths);
    void ask('/api/f');
    void ask('/api/g');
    void ask('/api/h');
    await turn();
    expect(sent.slice(5)).toEqual(['/api/f', '/api/g']);
  });

  it('holds nothing back of a hub’s own, of another workspace’s, or of a host elsewhere', async () => {
    const { sent, ask } = host();
    void ask('/api/a');
    void ask('/api/b');
    void ask('/api/c');
    for (const [p, base] of [['/hub/api/you', 'http://127.0.0.1:47213'], ['/api/d', 'http://127.0.0.1:47213/w/other']] as const) void ask(p, base);
    for (const p of ['/api/1', '/api/2', '/api/3']) void ask(p, 'https://kuraa.example/w/notes');
    await turn();
    expect(sent).toEqual(['/api/a', '/api/b', '/hub/api/you', '/api/d', '/api/1', '/api/2', '/api/3']);
  });
});
