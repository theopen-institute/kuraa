// The host's voices (0254) through the reader's routes, on a host that is its person's own: a voice source a run
// component brings, its download listed with the tools, fetched from the reader, then saying a passage (its audio as
// base64, its marks); on a host that is not its person's own, none. Kokoro itself: packages/voice-kokoro's test.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineRunComponent, type RendererDownload, type VoiceSource } from '@kuraa-writer/run-kit';
import { standardManifests } from '@kuraa-writer/features';
import { readAloudFeature } from '@kuraa-writer/read-aloud';
import { startHost, type RunningHost } from '../src/index.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

function testVoices(): { source: VoiceSource; said: string[] } {
  let here = false;
  const said: string[] = [];
  const download: RendererDownload = {
    id: 'test-voice-model',
    label: 'Test voices',
    description: 'For the test.',
    version: '1',
    downloadBytes: 1_000_000,
    present: async () => (here ? { size: 1_000_000, at: new Date().toISOString() } : null),
    fetch: async () => void (here = true),
    remove: async () => void (here = false),
  };
  return {
    said,
    source: {
      id: 'test-voices',
      label: 'Test voices',
      description: 'Voices for the test.',
      version: 'v1',
      downloads: [download],
      voices: () => [{ id: 'clear', name: 'Clear', language: 'en-GB', quality: 'enhanced' }],
      async say(_voice, text) {
        if (!here) throw new Error('Test voices are not on this computer yet.');
        said.push(text);
        return { sampleRate: 24_000, pcm: Int16Array.from([0, 1000, -1000, 0]), marks: [{ from: 0, to: 5, at: 0, kind: 'word' }, { from: 6, to: 11, at: 0.4, kind: 'word' }] };
      },
    },
  };
}

describe('the reader’s voices on a host', () => {
  let dir: string;
  let running: RunningHost;
  let voices: ReturnType<typeof testVoices>;
  const api = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  // Read aloud's routes are typed (0417 §8): a body as it is.
  const post = (path: string, body: object) => api(path, { method: 'POST', body: JSON.stringify(body) });
  const start = async (managePerson: boolean) => {
    voices = testVoices();
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, managePerson, features: [readAloudFeature], run: { engines: [], components: [defineRunComponent({ name: 'test-voices', voices: [voices.source] })] } });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    process.env.KURAA_CACHE = mkdtempSync(join(tmpdir(), 'kuraa-voices-kept-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '# Paper\n\nHello world.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  });
  afterEach(async () => {
    await running?.close();
    delete process.env.KURAA_CACHE;
  });

  it('offers a source to fetch, lists its download with the tools, fetches it, then says a passage', async () => {
    await start(true);
    const first = (await (await api('/api/features/read-aloud/voices')).json()) as { sources: { id: string; ready: boolean; download: { state: string; bytes: number } }[]; voices: unknown[] };
    expect(first.sources).toEqual([expect.objectContaining({ id: 'test-voices', label: 'Test voices', ready: false, unusable: null, download: { bytes: 1_000_000, state: 'absent' } })]);
    expect(first.voices).toEqual([]);
    // Listed with the tools (Settings › Components), to be removed there.
    const tools = (await (await api('/api/tools')).json()) as { tools: { id: string; state: string }[] };
    expect(tools.tools.find((t) => t.id === 'test-voice-model')).toMatchObject({ state: 'absent' });
    // Not yet: refused, in words.
    const early = await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'Hello world.' });
    expect(early.status).toBe(422);
    expect(((await early.json()) as { error: { message: string } }).error.message).toMatch(/not on this computer yet/);

    expect((await post('/api/features/read-aloud/fetch', { source: 'test-voices' })).status).toBe(200);
    await expect.poll(async () => ((await (await api('/api/features/read-aloud/voices')).json()) as { voices: unknown[] }).voices).toEqual([{ id: 'clear', name: 'Clear', language: 'en-GB', quality: 'enhanced', source: 'test-voices' }]);

    const res = await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'Hello world.' });
    expect(res.status).toBe(200);
    const said = (await res.json()) as { sampleRate: number; audio: string; marks: unknown[] };
    expect(said.sampleRate).toBe(24_000);
    expect(Array.from(new Int16Array(new Uint8Array(Buffer.from(said.audio, 'base64')).buffer))).toEqual([0, 1000, -1000, 0]);
    expect(said.marks).toEqual([{ from: 0, to: 5, at: 0, kind: 'word' }, { from: 6, to: 11, at: 0.4, kind: 'word' }]);
    // Again: kept, not said again.
    await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'Hello world.' });
    expect(voices.said).toEqual(['Hello world.']);

    expect((await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear' })).status).toBe(400);
    expect((await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'x'.repeat(5000) })).status).toBe(413);
    expect((await post('/api/features/read-aloud/say', { source: 'nobody', voice: 'clear', text: 'Hi.' })).status).toBe(404);
  });

  it('a cloud voice: its key kept as the person’s, its voices then listed, the text sent only once they say yes here', async () => {
    const sent: { text: string; credential: string | null | undefined; around: unknown }[] = [];
    const cloud: VoiceSource = {
      id: 'test-cloud',
      label: 'Test Cloud',
      description: 'A cloud voice for the test.',
      version: 'cloud',
      sendsTo: 'Test Cloud',
      privacy: 'Test Cloud keeps nothing.',
      credential: {
        label: 'API key',
        placeholder: 'tc_…',
        travels: true,
        async check({ secret }) {
          if (secret !== 'tc_good') throw new Error('Test Cloud did not accept your key.');
          return { credential: secret, account: { name: 'Free plan' } };
        },
      },
      voices: (o) => (o?.credential === 'tc_good' ? [{ id: 'nova', name: 'Nova', language: 'en-US', quality: 'premium', languages: ['fr'] }] : []),
      async say(_voice, text, o) {
        sent.push({ text, credential: o?.credential, around: o?.around });
        return { sampleRate: 24_000, pcm: Int16Array.from([1, 2]), marks: [{ from: 0, to: 5, at: 0, kind: 'word' }] };
      },
    };
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, managePerson: true, features: [readAloudFeature], run: { engines: [], components: [defineRunComponent({ name: 'test-cloud', voices: [cloud] })] } });

    // Settings › Components › Voices: no key yet; a key refused, in the service's words; then one kept (0298: as every
    // credential is, by its name).
    type Listed = { canConnect: boolean; credentials: { name: string; kind: string; account: { name: string } | null; credential: { label: string; placeholder: string | null }; sharing: { travels: boolean } | null }[] };
    const listed = async () => ((await (await api('/api/credentials')).json()) as Listed);
    const voice = async () => (await listed()).credentials.find((c) => c.kind === 'voices')!;
    expect(await listed()).toMatchObject({ canConnect: true });
    expect(await voice()).toMatchObject({ name: 'voices/test-cloud', account: null, credential: { label: 'API key', placeholder: 'tc_…' } });
    const refused = await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'voices/test-cloud', secret: 'tc_bad' }) });
    expect(refused.status).toBe(422);
    expect(((await refused.json()) as { error: string }).error).toBe('Test Cloud did not accept your key.');
    const ok = await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'voices/test-cloud', secret: ' tc_good ' }) });
    expect(await ok.json()).toMatchObject({ account: { name: 'Free plan' } });
    expect(await voice()).toMatchObject({ account: { name: 'Free plan' }, sharing: { travels: true } });
    // Never shown again.
    expect(JSON.stringify(await listed())).not.toContain('tc_good');

    // The reader: its voices listed with the key; the source says it sends away, not yet said yes to.
    const voices = (await (await api('/api/features/read-aloud/voices')).json()) as { sources: { id: string; ready: boolean; consented: boolean; languages: string[] }[]; voices: { id: string; source: string }[] };
    expect(voices.sources).toEqual([expect.objectContaining({ id: 'test-cloud', ready: true, consented: false, sendsTo: 'Test Cloud', privacy: 'Test Cloud keeps nothing.', languages: ['en-US', 'fr'] })]);
    expect(voices.voices).toEqual([expect.objectContaining({ id: 'nova', source: 'test-cloud' })]);

    // Not sent until the person says yes, for this workspace.
    const unasked = await post('/api/features/read-aloud/say', { source: 'test-cloud', voice: 'nova', text: 'Hello there.' });
    expect(unasked.status).toBe(403);
    expect(sent).toEqual([]);
    expect((await post('/api/features/read-aloud/consent', { source: 'test-cloud', yes: true })).status).toBe(200);
    const said = await post('/api/features/read-aloud/say', { source: 'test-cloud', voice: 'nova', text: 'Hello there.', before: 'Before it.', after: 'After it.' });
    expect(said.status).toBe(200);
    expect(sent).toEqual([{ text: 'Hello there.', credential: 'tc_good', around: { before: 'Before it.', after: 'After it.' } }]);
    expect(((await (await api('/api/features/read-aloud/voices')).json()) as { sources: { consented: boolean }[] }).sources[0]!.consented).toBe(true);

    // No again: refused again. The key removed: its voices gone.
    await post('/api/features/read-aloud/consent', { source: 'test-cloud', yes: false });
    expect((await post('/api/features/read-aloud/say', { source: 'test-cloud', voice: 'nova', text: 'Again.' })).status).toBe(403);
    expect((await api('/api/credentials?name=voices%2Ftest-cloud', { method: 'DELETE' })).status).toBe(200);
    expect((await voice()).account).toBeNull();
    expect(((await (await api('/api/features/read-aloud/voices')).json()) as { voices: unknown[] }).voices).toEqual([]);
  });

  it('has none where the host is not its person’s own', async () => {
    await start(false);
    expect(await (await api('/api/features/read-aloud/voices')).json()).toEqual({ sources: [], voices: [] });
    expect((await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'Hi.' })).status).toBe(404);
  });
});
