// Cloud voices (0254, step 4): what is the same for every service (timings of every shape turned into a mark at each
// word of the passage, audio decoded and joined, a passage split to what a service takes, requests tried again and
// refusals said in words), and the two services as built, against stand-ins that answer as their documentation says.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { passageOf } from '@kuraa-writer/read-aloud/contract';
import { VoiceServiceError } from '../src/http.js';
import { chunksOf, cloudCredential, cloudVoices, defineProvider, elevenlabs, http, marksFrom, speechify, toPcm, type CloudProvider } from '../src/index.js';

/** A key as the feature's part has it: what was entered, and whose account. */
const keyed = (secret: string) => ({ key: async () => ({ secret, account: { name: 'Ana' } }) });

const said = (text: string, marks: { from: number; to: number; at: number }[]) => marks.map((m) => [text.slice(m.from, m.to), Math.round(m.at * 100) / 100]);

describe('timings, of every shape, as marks on the passage', () => {
  const text = 'Dr. Okafor paid €20 at 3:30 — then left.';

  it('from a time for every character (ElevenLabs)', () => {
    const chars = [...text];
    const starts = chars.map((_, i) => i / 10);
    expect(said(text, marksFrom(text, { kind: 'chars', chars, starts }, 5))).toEqual([['Dr', 0], ['Okafor', 0.4], ['paid', 1.1], ['20', 1.7], ['at', 2], ['3', 2.3], ['30', 2.5], ['then', 3], ['left', 3.5]]);
  });

  it('from offsets, in UTF-16, code points or UTF-8 bytes (Speechify, Azure, Polly)', () => {
    const emoji = 'I 😀 read the café.';
    // Each word as code points: 😀 is one, so "read" starts at 4, not 5 as UTF-16 counts.
    const cp = [{ start: 0, end: 1, at: 0 }, { start: 4, end: 8, at: 0.5 }, { start: 9, end: 12, at: 0.9 }, { start: 13, end: 17, at: 1.2 }];
    expect(said(emoji, marksFrom(emoji, { kind: 'ranges', unit: 'codepoint', words: cp }, 2))).toEqual([['I', 0], ['read', 0.5], ['the', 0.9], ['café', 1.2]]);
    // As UTF-8 bytes: 😀 is four, é two.
    const bytes = [{ start: 0, end: 1, at: 0 }, { start: 7, end: 11, at: 0.5 }, { start: 12, end: 15, at: 0.9 }, { start: 16, end: 21, at: 1.2 }];
    expect(said(emoji, marksFrom(emoji, { kind: 'ranges', unit: 'utf8', words: bytes }, 2))).toEqual([['I', 0], ['read', 0.5], ['the', 0.9], ['café', 1.2]]);
  });

  it('from words heard, with no offsets (Cartesia, Inworld): found in order; one said otherwise timed between', () => {
    const words = [['Doctor', 0], ['Okafor', 0.4], ['paid', 1], ['twenty', 1.3], ['euros', 1.6], ['at', 2], ['three', 2.2], ['thirty', 2.5], ['then', 3], ['left', 3.4]].map(([t, at]) => ({ text: t as string, at: at as number }));
    const marks = said(text, marksFrom(text, { kind: 'words', words }, 4));
    expect(marks.map((m) => m[0])).toEqual(['Dr', 'Okafor', 'paid', '20', 'at', '3', '30', 'then', 'left']);
    expect(marks.find((m) => m[0] === 'Okafor')![1]).toBe(0.4);
    expect(marks.find((m) => m[0] === 'then')![1]).toBe(3);
    // Spelled out: between the words found on either side.
    const twenty = marks.find((m) => m[0] === '20')![1] as number;
    expect(twenty).toBeGreaterThan(1);
    expect(twenty).toBeLessThan(2);
  });

  it('from marks put before words (Google), and from nothing at all (OpenAI), shared out by place', () => {
    const marks = said(text, marksFrom(text, { kind: 'marks', marks: [{ word: 0, at: 0.1 }, { word: 8, at: 3.5 }] }, 4));
    expect(marks[0]).toEqual(['Dr', 0.1]);
    expect(marks[8]).toEqual(['left', 3.5]);
    const none = marksFrom(text, { kind: 'none' }, 4);
    expect(none).toHaveLength(9);
    for (let i = 1; i < none.length; i++) expect(none[i]!.at).toBeGreaterThan(none[i - 1]!.at);
    expect(none.at(-1)!.at).toBeLessThan(4);
  });

  it('marks the words of any script, in order even where a service slips back', () => {
    const ja = '今日は良い天気です。';
    const m = marksFrom(ja, { kind: 'none' }, 2, 'ja');
    expect(m.length).toBeGreaterThan(2);
    const slip = marksFrom('one two three', { kind: 'ranges', unit: 'utf16', words: [{ start: 0, end: 3, at: 1 }, { start: 4, end: 7, at: 0.5 }, { start: 8, end: 13, at: 2 }] }, 3);
    expect(slip.map((x) => x.at)).toEqual([1, 1, 2]);
  });
});

describe('audio', () => {
  it('reads 16-bit and float PCM, and WAV files (a streamed one too), as 16-bit mono', () => {
    const s16 = new Uint8Array(new Int16Array([0, 1000, -1000]).buffer);
    expect(Array.from(toPcm({ format: 'pcm16', sampleRate: 24000, bytes: s16 }).pcm)).toEqual([0, 1000, -1000]);
    const f32 = new Uint8Array(new Float32Array([0, 0.5, -1]).buffer);
    expect(Array.from(toPcm({ format: 'f32', sampleRate: 24000, bytes: f32 }).pcm)).toEqual([0, 16384, -32767]);
    const wav = Buffer.alloc(44 + 8);
    wav.write('RIFF', 0); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
    wav.writeUInt32LE(22050, 24); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(0, 40);
    [7, -7, 9, -9].forEach((v, i) => wav.writeInt16LE(v, 44 + i * 2));
    expect(toPcm({ format: 'wav', bytes: new Uint8Array(wav) })).toEqual({ sampleRate: 22050, pcm: Int16Array.from([7, 9]) });
  });
});

describe('a passage in chunks', () => {
  it('keeps whole sentences together up to what a service takes, cutting one too long at a clause', () => {
    const text = 'One short. Two short. A third sentence that is rather longer, with a clause in it.';
    const c = chunksOf(text, 25);
    // Two short sentences together; the long one cut, first at its clause's end.
    expect(c[0]!.text).toBe('One short. Two short. ');
    expect(c.some((x) => x.text.endsWith('longer,'))).toBe(true);
    for (const x of c) {
      expect(x.text.length).toBeLessThanOrEqual(25);
      expect(text.slice(x.from, x.from + x.text.length)).toBe(x.text);
    }
    expect(c.map((x) => x.text).join('')).toBe(text);
  });
});

/** A stand-in for fetch: each call answered by `answer`, the calls kept. */
function fakeFetch(answer: (url: string, init: RequestInit, n: number) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return answer(url, init, calls.length);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('requests', () => {
  it('tries again where a service was busy, then says its refusal in words, with its own message', async () => {
    const busy = fakeFetch((_u, _i, n) => (n === 1 ? json({ error: { message: 'slow down' } }, 429, { 'retry-after': '0' }) : json({ ok: true })));
    expect(await http('Acme', { fetchImpl: busy.f }).json('https://acme.test/x')).toEqual({ ok: true });
    expect(busy.calls).toHaveLength(2);
    const bad = fakeFetch(() => json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, 401));
    await expect(http('Acme', { fetchImpl: bad.f }).json('https://acme.test/x')).rejects.toThrow('Acme did not accept your key (Invalid API key).');
    const broke = fakeFetch(() => json({ detail: [{ loc: ['body', 'text'], msg: 'field required' }] }, 422));
    await expect(http('Acme', { fetchImpl: broke.f }).json('https://acme.test/x')).rejects.toThrow('Acme could not do this (422) (field required).');
  });
});

describe('any service, as a voice source', () => {
  /** A service of a few lines: what it takes to add one. */
  const acme = (calls: string[]): CloudProvider => defineProvider({
    id: 'acme',
    label: 'Acme',
    description: 'For the test.',
    privacy: 'Acme keeps nothing.',
    key: { label: 'API key' },
    maxChars: 30,
    hosts: ['api.acme.test'],
    account: async () => 'Acme plan',
    voices: async () => [{ id: 'v', name: 'V', language: 'en-US', quality: 'premium' }],
    async synthesize(_h, r) {
      calls.push(`${r.before}|${r.text}|${r.after}`);
      const n = r.text.split(/\s+/).filter(Boolean).length;
      return { audio: { format: 'pcm16', sampleRate: 1000, bytes: new Uint8Array(new Int16Array(n * 100).buffer) }, timing: { kind: 'words', words: r.text.split(/\s+/).filter(Boolean).map((w, i) => ({ text: w, at: i * 0.1 })) } };
    },
  });

  it('says a long passage in chunks, each told the text around it, its marks on the passage and its audio joined', async () => {
    const calls: string[] = [];
    const source = cloudVoices(acme(calls), keyed('k'));
    const text = 'The first sentence is here. The second one follows it. A third.';
    const p = passageOf(await source.say('v', text, { around: { before: 'Before.', after: 'After.' } }));
    expect(calls.length).toBeGreaterThan(1);
    expect(calls[0]!.startsWith('Before.|The first sentence is here.')).toBe(true);
    expect(calls.at(-1)!.endsWith('|After.')).toBe(true);
    expect(p.marks.map((m) => text.slice(m.from, m.to))).toEqual(text.match(/[\p{L}]+/gu));
    for (let i = 1; i < p.marks.length; i++) expect(p.marks[i]!.at).toBeGreaterThan(p.marks[i - 1]!.at);
    expect(p.pcm.length).toBe(p.marks.length * 100);
    expect(source.sendsTo).toBe('Acme');
    expect(await source.account!()).toEqual({ name: 'Ana' });
    // Its key the feature's own credential, by the service's id, reaching the service's hosts alone.
    const credential = cloudCredential(acme(calls));
    expect(credential).toMatchObject({ name: 'acme', label: 'API key for Acme', reach: expect.stringContaining('Acme'), hosts: ['api.acme.test'] });
    expect(await credential.check({ secret: ' k ' }, { cacheDir: '', log: () => {} })).toEqual({ credential: 'k', account: { name: 'Acme plan' } });
    // Without a key: none of its voices, nothing said, its account none.
    const keyless = cloudVoices(acme(calls), { key: async () => null });
    // Not said, in words (a contribution's throw would reach read aloud as nothing).
    expect(await keyless.say('v', text, {})).toEqual({ failed: expect.stringContaining('Acme needs your API key'), status: 409 });
    expect(await keyless.voices()).toEqual([]);
    expect(await keyless.account!()).toBeNull();
  });
});

describe('a service that does not answer (1082)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const V = { id: 'v', name: 'V', language: 'en-US', quality: 'premium' as const };
  function service() {
    const t = { asked: 0, answer: async () => [V] };
    const source = cloudVoices(defineProvider({
      id: 'acme', label: 'Acme', description: '', privacy: '', key: { label: 'API key' }, maxChars: 30, hosts: ['api.acme.test'],
      account: async () => 'Acme plan',
      voices: () => {
        t.asked++;
        return t.answer();
      },
      synthesize: () => Promise.reject(new Error('not here')),
    }), keyed('k'));
    /** The voices as asked for now, or why there are none, and how long that took. */
    const ask = async () => {
      const from = Date.now();
      let out: { got: unknown; ms: number } | null = null;
      const done = (got: unknown) => (out = { got, ms: Date.now() - from });
      void Promise.resolve(source.voices()).then(done, (e: Error) => done(e.message));
      while (!out) await vi.advanceTimersByTimeAsync(100);
      return out as { got: unknown; ms: number };
    };
    return { t, ask };
  }
  const slow = (ms: number, then: () => (typeof V)[]) => () => new Promise<(typeof V)[]>((resolve, reject) => setTimeout(() => {
    try {
      resolve(then());
    } catch (e) {
      reject(e as Error);
    }
  }, ms));
  const down = () => {
    throw new VoiceServiceError('Acme could not be reached: fetch failed', 502);
  };

  it('is waited for five seconds, once for all who ask; its voices are there once it has answered', async () => {
    const { t, ask } = service();
    t.answer = slow(40_000, () => [V]);
    const first = await ask();
    expect(first.got).toBe('Acme has not answered yet.');
    expect(first.ms).toBeLessThanOrEqual(5_100);
    // Read aloud asks several times for one answer: the wait is not had again for each.
    expect((await ask()).ms).toBeLessThanOrEqual(100);
    expect(t.asked).toBe(1);
    await vi.advanceTimersByTimeAsync(40_000);
    expect((await ask()).got).toEqual([V]);
    expect(t.asked).toBe(1);
  });

  it('is asked again a while after it failed, its voices as last listed given meanwhile, unless it refused the key', async () => {
    const { t, ask } = service();
    expect((await ask()).got).toEqual([V]);
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    t.answer = slow(1_000, down);
    expect((await ask()).got).toEqual([V]);
    expect((await ask()).got).toEqual([V]);
    expect(t.asked).toBe(2);
    await vi.advanceTimersByTimeAsync(16_000);
    t.answer = slow(0, () => {
      throw new VoiceServiceError('Acme did not accept your key.', 401);
    });
    expect((await ask()).got).toBe('Acme did not accept your key.');
    expect(t.asked).toBe(3);
  });
});

describe('ElevenLabs, as its documentation answers', () => {
  it('checks a key by its plan, lists voices, and says a chunk with its characters timed', async () => {
    const text = 'Hello there, world.';
    const { f, calls } = fakeFetch((url) => {
      if (url.endsWith('/v1/user/subscription')) return json({ tier: 'creator', character_count: 1200, character_limit: 100000 });
      if (url.includes('/v2/voices')) return json({ voices: [{ voice_id: 'abc', name: 'Rachel', verified_languages: [{ language: 'en', model_id: 'eleven_multilingual_v2', locale: 'en-US' }] }], has_more: false, next_page_token: null });
      if (url.includes('/with-timestamps')) {
        return json({
          audio_base64: Buffer.from(new Int16Array(2400).buffer).toString('base64'),
          alignment: { characters: [...text], character_start_times_seconds: [...text].map((_, i) => i * 0.05), character_end_times_seconds: [...text].map((_, i) => i * 0.05 + 0.05) },
          normalized_alignment: null,
        });
      }
      return json({}, 404);
    });
    const source = cloudVoices(elevenlabs, { ...keyed('sk_1'), fetchImpl: f });
    expect((await cloudCredential(elevenlabs, { fetchImpl: f }).check({ secret: 'sk_1' }, { cacheDir: '', log: () => {} })).account).toEqual({ name: 'Creator plan: 1,200 of 100,000 characters used' });
    expect(calls[0]!.init.headers).toMatchObject({ 'xi-api-key': 'sk_1' });
    expect(await source.voices()).toEqual([expect.objectContaining({ id: 'abc', name: 'Rachel', language: 'en-US', quality: 'premium' })]);
    const p = passageOf(await source.say('abc', text, { around: { before: 'Before.', after: '' } }));
    const req = calls.at(-1)!;
    expect(req.url).toBe('https://api.elevenlabs.io/v1/text-to-speech/abc/with-timestamps?output_format=pcm_24000');
    expect(JSON.parse(req.init.body as string)).toEqual({ text, model_id: 'eleven_multilingual_v2', previous_text: 'Before.' });
    expect(p.sampleRate).toBe(24000);
    expect(said(text, p.marks)).toEqual([['Hello', 0], ['there', 0.3], ['world', 0.65]]);
  });

  it('lists the library voices of a free plan as needing a paid plan, and marks none where the plan is not told', async () => {
    const voices = [
      { voice_id: 'rachel', name: 'Rachel', category: 'premade', is_owner: false },
      { voice_id: 'lib', name: 'Narrator', category: 'professional', is_owner: false, sharing: { status: 'copied' } },
      { voice_id: 'mine', name: 'Mine', category: 'generated', is_owner: true },
    ];
    const needs = async (plan: (url: string) => Response) => {
      const { f } = fakeFetch((url) => (url.endsWith('/v1/user/subscription') ? plan(url) : url.includes('/v2/voices') ? json({ voices, has_more: false, next_page_token: null }) : json({}, 404)));
      return Object.fromEntries((await cloudVoices(elevenlabs, { ...keyed('sk_1'), fetchImpl: f }).voices()).map((v) => [v.id, v.needs ?? null]));
    };
    expect(await needs(() => json({ tier: 'free', character_count: 0, character_limit: 10000 }))).toEqual({ rachel: null, lib: 'a paid plan', mine: null });
    expect(await needs(() => json({ tier: 'starter', character_count: 0, character_limit: 30000 }))).toEqual({ rachel: null, lib: null, mine: null });
    // A key without the User permission: its plan not known, nothing marked.
    expect(await needs(() => json({ detail: { status: 'missing_permissions' } }, 401))).toEqual({ rachel: null, lib: null, mine: null });
  });
});

describe('Speechify, as its documentation answers', () => {
  it('sends the text escaped, as SSML, and marks each word from its offsets into the text as written', async () => {
    const text = 'Fish & chips <3 today.';
    const { f, calls } = fakeFetch((url) => {
      if (url.includes('/v1/voices')) return json({ voices: [{ id: 'geffen', display_name: 'Geffen', locale: 'en-US', models: [{ name: 'simba-3.5', languages: [{ locale: 'en-US' }, { locale: 'fr-FR' }] }], staff_pick_rank: 1 }], has_more: false, next_cursor: null });
      if (url.endsWith('/v1/audio/speech')) {
        return json({
          audio_data: Buffer.from(new Int16Array(2400).buffer).toString('base64'),
          audio_format: 'pcm',
          billable_characters_count: text.length,
          speech_marks: { start: 0, end: text.length, start_time: 0, end_time: 1000, value: text, chunks: [{ start: 0, end: 4, start_time: 100, end_time: 300, value: 'Fish' }, { start: 7, end: 12, start_time: 450, end_time: 700, value: 'chips' }, { start: 16, end: 21, start_time: 800, end_time: 1000, value: 'today' }] },
        });
      }
      return json({}, 404);
    });
    const source = cloudVoices(speechify, { ...keyed('k'), fetchImpl: f });
    expect(await source.voices()).toEqual([expect.objectContaining({ id: 'geffen', quality: 'premium', languages: ['en-US', 'fr-FR'] })]);
    const p = passageOf(await source.say('geffen', text));
    const body = JSON.parse(calls.at(-1)!.init.body as string);
    expect(body).toEqual({ input: '<speak>Fish &amp; chips &lt;3 today.</speak>', voice_id: 'geffen', model: 'simba-3.5', output_format: 'pcm_24000' });
    expect(calls.at(-1)!.init.headers).toMatchObject({ authorization: 'Bearer k' });
    // "3" said but not marked by the service: timed between its neighbours.
    expect(said(text, p.marks).map((m) => m[0])).toEqual(['Fish', 'chips', '3', 'today']);
    expect(said(text, p.marks)[0]).toEqual(['Fish', 0.1]);
  });
});
