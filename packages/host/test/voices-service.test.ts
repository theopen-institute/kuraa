// The core's voices service (0254): a voice source's state as the reader is shown it (ready, what it would fetch and
// how far that has come), its voices only once it can say them; what it says is kept by read aloud (0298).
import { describe, expect, it } from 'vitest';
import type { RendererDownload, SaidPassage, VoiceSource } from '@kuraa-writer/run-kit';
import { voicesService } from '../src/voices-service.js';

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
    const svc = voicesService({ sources: () => new Map([['fake', f.source]]), workspace: async () => 'ws', log: () => undefined });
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

  it('says each passage it is asked for (kept by the reader, 0298), with its source’s version, and refuses a voice it has not', async () => {
    const f = fakeSource();
    const svc = voicesService({ sources: () => new Map([['fake', f.source]]), workspace: async () => 'ws', log: () => undefined });
    const a = await svc.say('fake', 'one', 'Hello there.');
    await svc.say('fake', 'one', 'Hello there.');
    expect(f.said).toEqual(['Hello there.', 'Hello there.']);
    expect(Array.from(a.pcm)).toEqual([1, -2, 3, -4]);
    expect(svc.version('fake')).toBe('v1');
    expect(() => svc.version('other')).toThrow(/no such voice/);
    await expect(svc.say('fake', 'two', 'Hi.')).rejects.toThrow(/no such voice/);
    await expect(svc.say('other', 'one', 'Hi.')).rejects.toThrow(/no such voice/);
  });
});
