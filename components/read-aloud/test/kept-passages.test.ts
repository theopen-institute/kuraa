// What a voice said, kept by read aloud on this computer (0254; the core's until 0298): said again from there, not by
// the voice; a passage asked for twice at once said once; a new version of the source said anew; the least lately used
// dropped once they come to more than it keeps.
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SaidPassage, Speech } from '../src/contract.js';
import { KeptPassages, sayKept } from '../src/kept-passages.js';

function fakeVoices() {
  const said: string[] = [];
  let version = 'v1';
  const voices = {
    version: () => version,
    async say(_workspace: string | null, _source: string, _voice: string, text: string): Promise<SaidPassage> {
      said.push(text);
      await new Promise((r) => setTimeout(r, 20));
      return { sampleRate: 24_000, pcm: Int16Array.from([1, -2, 3, -4]), marks: [{ from: 0, to: text.indexOf(' '), at: 0.1, kind: 'word' }] };
    },
  } as unknown as Speech;
  return { voices, said, update: (v: string) => void (version = v) };
}

describe('passages kept by read aloud', () => {
  it('are said once, however many ask at once, then given from what was kept; anew for a new version', async () => {
    const f = fakeVoices();
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    const say = (text: string) => sayKept(dir, f.voices, 'w1', 'fake', 'one', text, {}, () => undefined);
    const [a, b] = await Promise.all([say('Hello there.'), say('Hello there.')]);
    expect(f.said).toEqual(['Hello there.']);
    expect(Array.from(a.pcm)).toEqual([1, -2, 3, -4]);
    expect(b.marks).toEqual([{ from: 0, to: 5, at: 0.1, kind: 'word' }]);
    expect(readdirSync(dir).filter((x) => x.endsWith('.said'))).toHaveLength(1);
    // Again, later: from what was kept, the voice not asked.
    const c = await say('Hello there.');
    expect(f.said).toEqual(['Hello there.']);
    expect(c.marks).toEqual(a.marks);
    // The source updated: said anew.
    f.update('v2');
    await say('Hello there.');
    expect(f.said).toEqual(['Hello there.', 'Hello there.']);
  });

  it('drop the least lately used once they come to more than it keeps', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    // Each kept comes to 75 bytes (4, its head's 31, its 20 samples' 40): room for two.
    const kept = new KeptPassages(dir, 160);
    const p = (n: number): SaidPassage => ({ sampleRate: 24_000, pcm: new Int16Array(n), marks: [] });
    await kept.put('a', p(20));
    await new Promise((r) => setTimeout(r, 20));
    await kept.put('b', p(20));
    await new Promise((r) => setTimeout(r, 20));
    // 'a' used again: 'b' is now the least lately used.
    expect(await kept.get('a')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    await kept.put('c', p(20));
    await new Promise((r) => setTimeout(r, 50));
    expect(readdirSync(dir).filter((x) => x.endsWith('.said')).sort()).toEqual(['a.said', 'c.said']);
  });
});
