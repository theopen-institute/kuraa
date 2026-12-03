// The host's voices (0254) through the reader's routes, on a host that is its person's own: a voice source a run
// component brings, its download listed with the tools, fetched from the reader, then saying a passage (its audio as
// base64, its marks); on a host that is not its person's own, none. Kokoro itself: packages/voice-kokoro's test.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineRunComponent, type RendererDownload, type VoiceSource } from '@kuraa/run-kit';
import { readAloudFeature } from '@kuraa/read-aloud';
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
  const post = (path: string, body: object) => api(path, { method: 'POST', body: JSON.stringify({ body }) });
  const start = async (managePerson: boolean) => {
    voices = testVoices();
    running = await startHost({ dir, timings: FAST, managePerson, features: [readAloudFeature], run: { engines: [], components: [defineRunComponent({ name: 'test-voices', voices: [voices.source] })] } });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-voices-'));
    process.env.KURAA_VOICES_CACHE = mkdtempSync(join(tmpdir(), 'kuraa-voices-kept-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '# Paper\n\nHello world.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  });
  afterEach(async () => {
    await running?.close();
    delete process.env.KURAA_VOICES_CACHE;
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
    expect(((await early.json()) as { error: string }).error).toMatch(/not on this computer yet/);

    expect((await post('/api/features/read-aloud/fetch', { source: 'test-voices' })).status).toBe(202);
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

  it('has none where the host is not its person’s own', async () => {
    await start(false);
    expect(await (await api('/api/features/read-aloud/voices')).json()).toEqual({ sources: [], voices: [] });
    expect((await post('/api/features/read-aloud/say', { source: 'test-voices', voice: 'clear', text: 'Hi.' })).status).toBe(404);
  });
});
