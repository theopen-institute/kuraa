// A file a build fetches (dev/scripts/download.mjs), asked for again where what went wrong may pass, and only there.
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error a build script, in plain JavaScript
import { download as fetched } from '../../../dev/scripts/download.mjs';

const download = fetched as (url: string, o: { waits: number[]; say: (m: string) => void }) => Promise<Buffer>;
const AT = 'https://example.org/a.ttf';

/** The network answering each ask with the next of these, the last of them from then on. */
function network(...answers: (() => Response)[]) {
  let n = 0;
  const asked = vi.fn(async () => answers[Math.min(n++, answers.length - 1)]!());
  vi.stubGlobal('fetch', asked);
  return asked;
}
const status = (n: number) => () => new Response('', { status: n });
const bytes = () => new Response('a font');
const offline = () => {
  throw new TypeError('fetch failed');
};

afterEach(() => vi.unstubAllGlobals());

describe('a file a build fetches', () => {
  it('is asked for again after a 503 or no answer, saying so', async () => {
    const asked = network(status(503), offline, bytes);
    const said: string[] = [];
    expect((await download(AT, { waits: [1, 1, 1], say: (m) => said.push(m) })).toString()).toBe('a font');
    expect(asked).toHaveBeenCalledTimes(3);
    expect(said).toEqual([expect.stringContaining(`${AT}: 503; trying again`), expect.stringContaining(`${AT}: fetch failed; trying again`)]);
  });

  it('is given up after the last try, saying the address, why and how often', async () => {
    const asked = network(status(503));
    await expect(download(AT, { waits: [1, 1], say: () => undefined })).rejects.toThrow(`${AT}: 503 (tried 3 times)`);
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('is asked for once where it is not there', async () => {
    const asked = network(status(404), bytes);
    await expect(download(AT, { waits: [1, 1], say: () => undefined })).rejects.toThrow(`${AT}: 404`);
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
