// The core's voices service (0254): a voice source's state as the reader is shown it (ready, what it would fetch and
// how far that has come), its voices only once it can say them, what it said kept on this computer (said again from
// there, not by the voice), and a passage asked for twice at once said once.
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RendererDownload, SaidPassage, VoiceSource } from '@kuraa/run-kit';
import { KeptPassages, voicesService } from '../src/voices-service.js';

function fakeSource() {
  let here = false;
  let release: () => void = () => undefined;
  const said: string[] = [];
  const download: RendererDownload = {
    id: 'fake-voice-model',
    label: 'Fake model',
    description: 'For the test.',
    version: '1',
    downloadBytes: 5_000_000,
    present: async () => (here ? { size: 5_000_000, at: new Date().toISOString() } : null),
    fetch: (o) => new Promise<void>((resolve) => {
      o.progress('Downloading the fake model: 2 MB of 5 MB');
      release = () => {
        here = true;
        resolve();
      };
    }),
    remove: async () => void (here = false),
  };
  const source: VoiceSource = {
    id: 'fake',
    label: 'Fake',
    description: 'A voice for the test.',
    version: 'v1',
    downloads: [download],
    voices: () => [{ id: 'one', name: 'One', language: 'en-US', quality: 'premium' }],
    async say(voice, text): Promise<SaidPassage> {
      said.push(text);
      await new Promise((r) => setTimeout(r, 20));
      return { sampleRate: 24_000, pcm: Int16Array.from([1, -2, 3, -4]), marks: [{ from: 0, to: text.indexOf(' '), at: 0.1, kind: 'word' }] };
    },
  };
  return { source, said, finish: () => release() };
}

const settled = () => new Promise((r) => setTimeout(r, 30));

describe('the voices service', () => {
  it('says a source is not ready, fetches what it needs, then lists its voices', async () => {
    const f = fakeSource();
    const svc = voicesService({ sources: () => new Map([['fake', f.source]]), workspace: async () => 'ws', log: () => undefined, kept: new KeptPassages(() => mkdtempSync(join(tmpdir(), 'kuraa-voices-'))) });
    const [before] = await svc.sources();
    expect(before).toMatchObject({ id: 'fake', ready: false, unusable: null, download: { bytes: 5_000_000, state: 'absent' } });
    expect(await svc.voices()).toEqual([]);

    svc.fetch('fake');
    await settled();
    expect((await svc.sources())[0]!.download).toMatchObject({ state: 'downloading', progress: 'Downloading the fake model: 2 MB of 5 MB' });

    f.finish();
    await settled();
    const [after] = await svc.sources();
    expect(after).toMatchObject({ ready: true, download: { bytes: 0, state: 'ready' } });
    expect(await svc.voices()).toEqual([{ id: 'one', name: 'One', language: 'en-US', quality: 'premium', source: 'fake' }]);
  });

  it('keeps what was said, says a passage asked for twice at once once, and refuses a voice it has not', async () => {
    const f = fakeSource();
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    const svc = voicesService({ sources: () => new Map([['fake', f.source]]), workspace: async () => 'ws', log: () => undefined, kept: new KeptPassages(() => dir) });
    const [a, b] = await Promise.all([svc.say('fake', 'one', 'Hello there.'), svc.say('fake', 'one', 'Hello there.')]);
    expect(f.said).toEqual(['Hello there.']);
    expect(Array.from(a.pcm)).toEqual([1, -2, 3, -4]);
    expect(b.marks).toEqual([{ from: 0, to: 5, at: 0.1, kind: 'word' }]);
    expect(readdirSync(dir).filter((x) => x.endsWith('.said'))).toHaveLength(1);

    // Again, later: from what was kept (a service made anew, as after a restart), the voice not asked.
    const again = voicesService({ sources: () => new Map([['fake', f.source]]), workspace: async () => 'ws', log: () => undefined, kept: new KeptPassages(() => dir) });
    const c = await again.say('fake', 'one', 'Hello there.');
    expect(f.said).toEqual(['Hello there.']);
    expect(Array.from(c.pcm)).toEqual([1, -2, 3, -4]);
    expect(c.marks).toEqual(a.marks);

    await expect(svc.say('fake', 'two', 'Hi.')).rejects.toThrow(/no such voice/);
    await expect(svc.say('other', 'one', 'Hi.')).rejects.toThrow(/no such voice/);
  });

  it('drops the passages least lately used once they come to more than it keeps', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    // Each kept comes to 75 bytes (4, its head's 31, its 20 samples' 40): room for two.
    const kept = new KeptPassages(() => dir, 160);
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
