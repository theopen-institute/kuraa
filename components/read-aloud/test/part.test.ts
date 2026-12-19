// Read aloud's person part (0427 §4), the broker of voices: a source's state as the player is shown it (ready, what it
// would fetch and how far that has come, whose account its key reaches), its voices only once it can say them, the
// text never sent away before the person's yes for that workspace, and that yes kept for the workspace by its first
// commit. What it says is kept by its workspace part (kept-passages.ts).
import { describe, expect, it } from 'vitest';
import { fakePersonContext } from '@kuraa-writer/component-fakes';
import { serviceName, servicesByName, type Contributed } from '@kuraa-writer/feature-kit';
import type { DownloadState, GivenDownload } from '@kuraa-writer/host-kit';
import { readAloudFeature } from '../src/index.js';
import { consentName } from '../src/part.js';
import { saying, SPEECH, type SaidPassage, type Speech, type VoiceSource } from '../src/contract.js';

/** A download of the test's: absent, then downloading once asked for, then here once `finish()` is called. */
function download(bytes: number, id = 'fake-voice-model') {
  let now: DownloadState = { state: 'absent', progress: null, error: null, unavailable: null, bytes };
  let finish: () => void = () => undefined;
  const d: GivenDownload = {
    id,
    state: async () => now,
    fetch: () => new Promise<void>((resolve) => {
      now = { ...now, state: 'downloading', progress: 'Downloading the fake model: 2 MB of 5 MB' };
      finish = () => {
        now = { ...now, state: 'ready', progress: null };
        resolve();
      };
    }),
  };
  return { d, finish: () => finish() };
}

const PASSAGE = (text: string): SaidPassage => ({ sampleRate: 24_000, pcm: Int16Array.from([1, -2, 3, -4]), marks: [{ from: 0, to: text.indexOf(' '), at: 0.1, kind: 'word' }] });

/** A source on this computer, its model to fetch first. */
function local() {
  const model = download(5_000_000);
  const said: string[] = [];
  const s: VoiceSource = {
    id: 'fake',
    label: 'Fake',
    description: 'A voice for the test.',
    version: 'v1',
    downloads: [model.d],
    voices: () => [{ id: 'one', name: 'One', language: 'en-US', quality: 'premium' }],
    async say(_voice, text) {
      said.push(text);
      return PASSAGE(text);
    },
  };
  return { s, said, finish: model.finish };
}

/** A source that sends the text away, with a key of the provider's own (`key`: what its credential gives now). */
function cloud() {
  const sent: string[] = [];
  const t = { key: null as string | null };
  const s: VoiceSource = {
    id: 'cloud',
    label: 'Cloud',
    description: 'A cloud voice for the test.',
    version: 'cloud',
    sendsTo: 'Cloud Inc.',
    privacy: 'Cloud Inc. keeps nothing.',
    account: async () => (t.key ? { name: 'Free plan' } : null),
    voices: () => (t.key ? [{ id: 'nova', name: 'Nova', language: 'en-US', quality: 'premium', languages: ['fr'] }] : []),
    async say(_voice, text) {
      sent.push(text);
      return PASSAGE(text);
    },
  };
  return { s, sent, t };
}

const from = (...s: VoiceSource[]): Contributed<VoiceSource>[] => s.map((value) => ({ from: 'test-voices', value }));

function start(o: Parameters<typeof fakePersonContext>[0] = {}) {
  const ctx = fakePersonContext({ feature: readAloudFeature, ...o });
  const part = readAloudFeature.person!(ctx);
  return { ctx, speech: servicesByName(part.services)![serviceName(SPEECH)] as Speech };
}

const settled = () => new Promise((r) => setTimeout(r, 10));

describe('read aloud, the broker of voices (0427 §4)', () => {
  it('says a source is not ready, fetches what it needs, then lists its voices', async () => {
    const f = local();
    const { speech } = start({ contributions: { 'read-aloud.voices': from(f.s) } });
    const [before] = await speech.sources('ws');
    expect(before).toMatchObject({ id: 'fake', ready: false, unusable: null, download: { bytes: 5_000_000, state: 'absent' } });
    expect(await speech.voices()).toEqual([]);

    speech.fetch('fake');
    await settled();
    expect((await speech.sources('ws'))[0]!.download).toMatchObject({ state: 'downloading', progress: 'Downloading the fake model: 2 MB of 5 MB' });

    f.finish();
    await settled();
    const [after] = await speech.sources('ws');
    expect(after).toMatchObject({ ready: true, download: { bytes: 0, state: 'ready' } });
    expect(await speech.voices()).toEqual([{ id: 'one', name: 'One', language: 'en-US', quality: 'premium', source: 'fake' }]);
  });

  it('shows a source’s choice (1.1); choosing fetches what the option needs, and the version names it', async () => {
    const model = download(5_000_000);
    const extra = download(2_000_000, 'fake-voice-extra');
    let chosen = 'small';
    const s: VoiceSource = {
      id: 'fake',
      label: 'Fake',
      description: 'A voice for the test.',
      get version() {
        return `v1+${chosen}`;
      },
      get downloads() {
        return chosen === 'big' ? [model.d, extra.d] : [model.d];
      },
      choice: {
        label: 'Model',
        options: [
          { id: 'small', label: 'Small', about: 'Smaller.' },
          { id: 'big', label: 'Big', about: 'Fuller.' },
        ],
        chosen: async () => chosen,
        async choose(id) {
          chosen = id;
        },
      },
      voices: () => [{ id: 'one', name: 'One', language: 'en-US', quality: 'premium' }],
      say: async (_voice, text) => PASSAGE(text),
    };
    const { speech } = start({ contributions: { 'read-aloud.voices': from(s) } });
    void model.d.fetch();
    model.finish();
    expect((await speech.sources('ws'))[0]).toMatchObject({ ready: true, choice: { label: 'Model', chosen: 'small', options: [{ id: 'small' }, { id: 'big' }] } });
    expect(speech.version('fake')).toBe('v1+small');

    await speech.choose('fake', 'big');
    await settled();
    expect((await speech.sources('ws'))[0]).toMatchObject({ ready: false, choice: { chosen: 'big' }, download: { bytes: 2_000_000, state: 'downloading' } });
    expect(speech.version('fake')).toBe('v1+big');
    extra.finish();
    await settled();
    expect((await speech.sources('ws'))[0]).toMatchObject({ ready: true, download: { bytes: 0, state: 'ready' } });

    await expect(speech.choose('fake', 'huge')).rejects.toThrow('no such option');
    const plain = local();
    const other = start({ contributions: { 'read-aloud.voices': from(plain.s) } });
    expect((await other.speech.sources('ws'))[0]).not.toHaveProperty('choice');
    await expect(other.speech.choose('fake', 'big')).rejects.toThrow('offers no choice');
  });

  it('says each passage it is asked for, with its source’s version, and refuses a voice or a source it has not', async () => {
    const f = local();
    const { speech } = start({ contributions: { 'read-aloud.voices': from(f.s) } });
    const a = await speech.say('ws', 'fake', 'one', 'Hello there.');
    await speech.say('ws', 'fake', 'one', 'Hello there.');
    expect(f.said).toEqual(['Hello there.', 'Hello there.']);
    expect(Array.from(a.pcm)).toEqual([1, -2, 3, -4]);
    expect(speech.version('fake')).toBe('v1');
    expect(() => speech.version('other')).toThrow(/no such voice/);
    await expect(speech.say('ws', 'fake', 'two', 'Hi.')).rejects.toMatchObject({ status: 404 });
    await expect(speech.say('ws', 'other', 'one', 'Hi.')).rejects.toMatchObject({ status: 404 });
  });

  it('a source with a key of its provider’s: not ready without it; its text sent only once the person says yes for the workspace', async () => {
    const c = cloud();
    const { ctx, speech } = start({ contributions: { 'read-aloud.voices': from(c.s) } });
    expect((await speech.sources('ws'))[0]).toMatchObject({ id: 'cloud', ready: false, account: null, languages: [], sendsTo: 'Cloud Inc.', consented: false });
    await expect(speech.say('ws', 'cloud', 'nova', 'Hello there.')).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/Cloud needs your key/) });

    // The key entered (the provider's own credential: read aloud never holds it).
    c.t.key = 'k';
    expect((await speech.sources('ws'))[0]).toMatchObject({ ready: true, account: { name: 'Free plan' }, privacy: 'Cloud Inc. keeps nothing.', languages: ['en-US', 'fr'], consented: false });
    expect(await speech.voices()).toEqual([expect.objectContaining({ id: 'nova', source: 'cloud' })]);
    await expect(speech.say('ws', 'cloud', 'nova', 'Hello there.')).rejects.toMatchObject({ status: 403 });
    expect(c.sent).toEqual([]);

    // Yes, for this workspace (by its first commit): sent; another workspace still not.
    await speech.consent('ws', 'cloud', true);
    expect((await speech.sources('ws'))[0]!.consented).toBe(true);
    await speech.say('ws', 'cloud', 'nova', 'Hello there.');
    expect(c.sent).toEqual(['Hello there.']);
    await expect(speech.say('other', 'cloud', 'nova', 'Hello there.')).rejects.toMatchObject({ status: 403 });
    await expect(speech.say(null, 'cloud', 'nova', 'Hello there.')).rejects.toMatchObject({ status: 403 });
    // Kept beside the person's keys, by the workspace's first commit hashed, as the core kept it before (moved once).
    expect(JSON.parse((await ctx.kept(consentName('ws')).read())!)).toEqual({ sources: ['cloud'] });

    // No again: refused again.
    await speech.consent('ws', 'cloud', false);
    await expect(speech.say('ws', 'cloud', 'nova', 'Again.')).rejects.toMatchObject({ status: 403 });
  });

  it('says why a passage was not said, in the provider’s words; one whose provider failed outright, as failed', async () => {
    const f = local();
    // Refused in words, with its status (a service's 429), as `saying` gives it.
    const busy: VoiceSource = { ...f.s, id: 'busy', say: () => saying(() => Promise.reject(Object.assign(new Error('Busy: try again in a minute.'), { status: 429 }))) };
    // Its functions failed outright: the host's guard gives undefined for each (the error in the log).
    const broken = { ...f.s, id: 'broken', say: async () => undefined } as unknown as VoiceSource;
    const unlisted = { ...f.s, id: 'unlisted', voices: async () => undefined } as unknown as VoiceSource;
    const { speech } = start({ contributions: { 'read-aloud.voices': from(busy, broken, unlisted) } });
    await expect(speech.say('ws', 'busy', 'one', 'Hi there.')).rejects.toMatchObject({ status: 429, message: 'Busy: try again in a minute.' });
    await expect(speech.say('ws', 'broken', 'one', 'Hi there.')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/could not read this passage/) });
    expect((await speech.sources('ws')).find((s) => s.id === 'unlisted')).toMatchObject({ languages: [] });
    await expect(speech.say('ws', 'unlisted', 'one', 'Hi there.')).rejects.toMatchObject({ status: 404 });
  });

  it('reads its providers as they come and go: none, then each contributed', async () => {
    const { ctx, speech } = start();
    expect(await speech.sources('ws')).toEqual([]);
    ctx.setContributions('read-aloud.voices', from(local().s, cloud().s));
    expect((await speech.sources('ws')).map((s) => s.id)).toEqual(['fake', 'cloud']);
  });
});
