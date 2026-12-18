// Kokoro's voice (0254): misaki's words laid over the passage, their phonemes as the model's ids in runs it takes at
// once, and each word's start from the frames the model gave its sounds. With KURAA_KOKORO naming a folder of
// Kokoro's (laid out as the one downloaded), the model itself says a passage.
import { describe, expect, it } from 'vitest';
import { FRAME, phonemeIds, placeTokens, SAMPLE_RATE, wordMarks, wordStarts, type G2PToken } from '../src/marks.js';
import { kokoroFeature, kokoroLanguages, kokoroVoices } from '../src/index.js';
import { fakePersonContext } from '@kuraa-writer/component-fakes';
import type { VoiceSource } from '@kuraa-writer/read-aloud/contract';
import { passageOf } from '@kuraa-writer/read-aloud/contract';
import { clausesOf, espeakAsk, fromEspeak, shareOut } from '../src/espeak.js';
import sources from '../src/sources.json' with { type: 'json' };
import { deviceRunner } from '../src/speak.js';
import type { OnnxService, OnnxTensor } from '@kuraa-writer/platform-kit';

const tok = (text: string, phonemes: string | null, whitespace = ' '): G2PToken => ({ text, phonemes, whitespace });

describe('words laid over the passage', () => {
  it('finds each word where it is written, in order, as a word of its own', () => {
    const text = 'Meet at 3:30 tomorrow, to talk.';
    // As misaki gives them: "3:30" spelled out as two words, then "to" after "tomorrow" as written.
    const tokens = [tok('Meet', 'mˈit'), tok('at', 'æt'), tok('3', 'θɹˈi'), tok('30', 'θˈɜɹTi'), tok('tomorrow', 'təmˈɑɹO', ''), tok(',', ','), tok('to', 'tə'), tok('talk', 'tˈɔk', ''), tok('.', '.', '')];
    const placed = placeTokens(text, tokens);
    expect(placed.map((p) => (p ? text.slice(p.from, p.to) : null))).toEqual(['Meet', 'at', '3', '30', 'tomorrow', ',', 'to', 'talk', '.']);
    expect(placed[6]!.from).toBe(text.indexOf(' to ') + 1);
  });

  it('leaves without a place a word said that the passage does not have as written', () => {
    const text = 'Write to me@example.com today.';
    const tokens = [tok('Write', 'ɹˈIt'), tok('to', 'tə'), tok('me', 'mi'), tok('at', 'æt'), tok('example', 'ɪɡzˈæmpᵊl'), tok('dot', 'dˈɑt'), tok('com', 'kˈɑm'), tok('today', 'tədˈA', ''), tok('.', '.', '')];
    const placed = placeTokens(text, tokens);
    expect(placed.map((p) => (p ? text.slice(p.from, p.to) : null))).toEqual(['Write', 'to', 'me', null, 'example', null, 'com', 'today', '.']);
  });
});

describe('ids and runs', () => {
  const vocab: Record<string, number> = { ' ': 16, a: 43, b: 44, ',': 3, '.': 4 };

  it('gives each id its word, a space after a word followed by one, unknown characters left out', () => {
    const [run] = phonemeIds([tok('A', 'ab'), tok('B', 'bX', '')], vocab);
    expect(run!.ids).toEqual([43, 44, 16, 44]);
    expect(run!.owner).toEqual([0, 0, 0, 1]);
  });

  it("splits at a clause's end where a run would be too long, else at a word", () => {
    const words = [tok('aa', 'aa'), tok(',', ','), tok('bb', 'bb'), tok('aa', 'aa')];
    const runs = phonemeIds(words, vocab, 8);
    // 'aa ' 3, ', ' 2, 'bb ' 3 = 8; 'aa ' would make 11: cut after the comma.
    expect(runs.map((r) => r.owner)).toEqual([[0, 0, 0, 1, 1], [2, 2, 2, 3, 3, 3]]);
    const plain = phonemeIds([tok('aa', 'aa'), tok('bb', 'bb'), tok('aa', 'aa')], vocab, 4);
    expect(plain.map((r) => r.owner)).toEqual([[0, 0, 0], [1, 1, 1], [2, 2, 2]]);
  });
});

describe('times', () => {
  it("starts each word at its first sound's frame, after the opening pad", () => {
    const run = { ids: [1, 2, 3, 4], owner: [0, 0, 1, 1] };
    // Pad 10 frames, then 2, 3, 4, 5, then the closing pad.
    const starts = wordStarts(run, [10, 2, 3, 4, 5, 6]);
    expect(starts.get(0)).toBeCloseTo((10 * FRAME) / SAMPLE_RATE);
    expect(starts.get(1)).toBeCloseTo((15 * FRAME) / SAMPLE_RATE);
  });

  it('marks words with letters or digits that have a place, in order', () => {
    const tokens = [tok('Hi', 'hI', ''), tok(',', ','), tok('dot', 'dˈɑt')];
    const marks = wordMarks(tokens, [{ from: 0, to: 2 }, { from: 2, to: 3 }, null], new Map([[0, 0.25], [1, 0.5], [2, 0.75]]));
    expect(marks).toEqual([{ from: 0, to: 2, at: 0.25, kind: 'word' }]);
  });
});

describe('the source', () => {
  it('offers its voices, each with a file it fetches', async () => {
    const files = Object.keys(sources.kokoro.files);
    const voices = await kokoroVoices.voices();
    for (const v of voices) expect(files).toContain(`voices/${v.id}.bin`);
    expect(voices.find((v) => v.quality === 'premium')?.id).toBe('af_heart');
  });
});

describe('the model chosen for this device (0881)', () => {
  /** The part's sources, as contributed: each a plain object whose version and downloads answer as the choice stands. */
  const sourcesOf = (ctx: ReturnType<typeof fakePersonContext>) => {
    const part = kokoroFeature.person!(ctx);
    const by = new Map((part.contributes ?? []).map((c) => [(c.contribution as VoiceSource).id, c.contribution as VoiceSource]));
    return { english: by.get('kokoro')!, languages: by.get('kokoro-languages')! };
  };

  it('reads with the 8-bit model until the 16-bit is chosen, which the downloads and version then name, kept for the device', async () => {
    const ctx = fakePersonContext({ feature: kokoroFeature });
    const { english, languages } = sourcesOf(ctx);
    expect(english.choice).toMatchObject({ label: 'Model', options: [{ id: '8-bit' }, { id: '16-bit' }] });
    expect(languages.choice).toBeUndefined();
    expect(await english.choice!.chosen()).toBe('8-bit');
    expect(english.version).toContain('+q8f16+');
    expect(english.downloads!.map((d) => d.id)).not.toContain('kokoro-16-bit');
    expect(languages.downloads!.map((d) => d.id)).not.toContain('kokoro-16-bit');

    await english.choice!.choose('16-bit');
    expect(await english.choice!.chosen()).toBe('16-bit');
    expect(english.version).toContain('+fp16+');
    expect(english.downloads!.map((d) => d.id)).toContain('kokoro-16-bit');
    expect(languages.version).toMatch(/\+fp16$/);
    expect(languages.downloads!.map((d) => d.id)).toContain('kokoro-16-bit');
    await expect(english.choice!.choose('32-bit')).rejects.toThrow('no model');

    // Kept for the device: a part started again reads it.
    const again = sourcesOf(fakePersonContext({ feature: kokoroFeature, kept: Object.fromEntries(ctx.keptFiles) }));
    expect(await again.english.choice!.chosen()).toBe('16-bit');
    expect(again.english.downloads!.map((d) => d.id)).toContain('kokoro-16-bit');
  });

  it('offers the 16-bit model as a download of its own, of the model file alone', () => {
    const ids = kokoroFeature.downloads!.map((d) => d.id);
    expect(ids).toContain('kokoro');
    expect(ids).toContain('kokoro-16-bit');
    expect(Object.keys(sources.kokoro16.files)).toEqual(['model_fp16.onnx']);
    expect(kokoroFeature.downloads!.find((d) => d.id === 'kokoro-16-bit')).toMatchObject({ data: true, downloadBytes: sources.kokoro16.files['model_fp16.onnx'].bytes });
  });
});

describe('the model run by the device’s app (0812)', () => {
  it('opens it on so many threads, runs it with the inputs as Kokoro’s export names them, and closes it', async () => {
    const asked: unknown[][] = [];
    const onnx: OnnxService = {
      open: async (...a) => (asked.push(['open', ...a]), 7),
      run: async (model, inputs, outputs) => {
        asked.push(['run', model, inputs, outputs]);
        return [
          { name: 'waveform', type: 'float32', dims: [1, 3], data: new Float32Array([0.1, -0.1, 0]) },
          { name: 'durations', type: 'float32', dims: [1, 4], data: new Float32Array([1, 2, 3, 4]) },
        ];
      },
      close: async (model) => void asked.push(['close', model]),
    };
    const runner = deviceRunner(onnx);
    const model = await runner.open('/k/model_q8f16.onnx', runner.threads);
    const style = new Float32Array(256).fill(0.5);
    const out = await model.run([50, 51], style);
    await model.release();
    expect(asked[0]).toEqual(['open', '/k/model_q8f16.onnx', { threads: 2 }]);
    const [, m, inputs, outputs] = asked[1] as [string, number, OnnxTensor[], string[]];
    expect(m).toBe(7);
    expect(outputs).toEqual(['waveform', 'durations']);
    expect(inputs.map((t) => [t.name, t.type, t.dims])).toEqual([['input_ids', 'int64', [1, 4]], ['style', 'float32', [1, 256]], ['speed', 'float32', [1]]]);
    expect([...inputs[0]!.data]).toEqual([0n, 50n, 51n, 0n]);
    expect([...out.wave]).toEqual([...new Float32Array([0.1, -0.1, 0])]);
    expect([...out.durations]).toEqual([1, 2, 3, 4]);
    expect(asked[2]).toEqual(['close', 7]);
  });
});

describe('another language, by espeak', () => {
  it('finds the words in clauses, the punctuation about them left out, a clause ended where Kokoro pauses', () => {
    const text = '« Oui », dit-il, puis 1984 arriva. L’homme — enfin — partit।';
    const clauses = clausesOf(text);
    expect(clauses.map((c) => c.map((w) => w.text))).toEqual([['Oui'], ['dit-il'], ['puis', '1984', 'arriva'], ['L’homme'], ['enfin'], ['partit']]);
    expect(clauses.map((c) => c.at(-1)!.end)).toEqual([',', ',', '.', ',', ',', '.']);
    for (const w of clauses.flat()) expect(text.slice(w.from, w.to)).toBe(w.text);
  });

  it("shares a clause's sounds among its words: by espeak's words where they come out even, else by length", () => {
    // 1984 is three words said; each alone says how many.
    expect(shareOut('pyˈi mil nœfsɑ̃ katʁəvɛ̃kˈatʁ aʁivˈa', ['pyˈi', 'mil nœfsɑ̃ katʁəvɛ̃kˈatʁ', 'aʁivˈa'])).toEqual(['pyˈi', 'mil nœfsɑ̃ katʁəvɛ̃kˈatʁ', 'aʁivˈa']);
    // Two words run together: shared by how long each is alone.
    expect(shareOut('abcdef', ['ab', 'cdef'])).toEqual(['ab', 'cdef']);
  });

  it("writes espeak's sounds as Kokoro does: its ties and liaisons left out", () => {
    expect(fromEspeak('aɾt^ʃˈiβo')).toBe('aɾʧˈiβo');
    expect(fromEspeak('le-z')).toBe('lez');
    expect(fromEspeak('d^ʒa^ɪ')).toBe('ʤI');
  });

  it('asks for the clauses, then each word alone, and reads the answer as words with their places', () => {
    const text = 'Les archives, enfin.';
    const ask = espeakAsk(text);
    expect(ask.items).toEqual(['Les archives', 'enfin', 'Les', 'archives', 'enfin']);
    const { tokens, placed } = ask.read(['le-z aʁʃˈiv', 'ɑ̃fˈɛ̃', 'lˈe-', 'aʁʃˈiv', 'ɑ̃fˈɛ̃']);
    expect(tokens.map((t) => [t.text, t.phonemes])).toEqual([['Les', 'lez'], ['archives', 'aʁʃˈiv'], [',', ','], ['enfin', 'ɑ̃fˈɛ̃'], ['.', '.']]);
    expect(placed.map((p) => (p ? text.slice(p.from, p.to) : null))).toEqual(['Les', 'archives', null, 'enfin', null]);
  });
});

describe.runIf(process.env.KURAA_KOKORO && process.env.KURAA_KOKORO_LANGUAGES)('the model saying French (KURAA_KOKORO, KURAA_KOKORO_LANGUAGES)', () => {
  it('says each word in order, pronounced by espeak in its own process', async () => {
    const text = 'Les archives, enfin ouvertes, étaient là. Puis 1984 arriva.';
    const said = passageOf(await kokoroLanguages.say('ff_siwis', text));
    const seconds = said.pcm.length / said.sampleRate;
    expect(seconds).toBeGreaterThan(2);
    expect(said.marks.map((m) => text.slice(m.from, m.to))).toEqual(['Les', 'archives', 'enfin', 'ouvertes', 'étaient', 'là', 'Puis', '1984', 'arriva']);
    for (let i = 1; i < said.marks.length; i++) expect(said.marks[i]!.at).toBeGreaterThan(said.marks[i - 1]!.at);
    expect(said.marks.at(-1)!.at).toBeLessThan(seconds);
  });
});

describe.runIf(process.env.KURAA_KOKORO)('the model saying a passage (KURAA_KOKORO)', () => {
  it('says each word in order, at times within the audio, the spelled-out ones marked where written', async () => {
    const text = 'Dr. Okafor wound the clock at 3:30.\nWe had to wind the rope.';
    const said = passageOf(await kokoroVoices.say('af_heart', text));
    const seconds = said.pcm.length / said.sampleRate;
    expect(said.sampleRate).toBe(24_000);
    expect(seconds).toBeGreaterThan(2);
    const words = said.marks.map((m) => text.slice(m.from, m.to));
    expect(words).toEqual(['Dr.', 'Okafor', 'wound', 'the', 'clock', 'at', '3', '30', 'We', 'had', 'to', 'wind', 'the', 'rope']);
    for (let i = 1; i < said.marks.length; i++) expect(said.marks[i]!.at).toBeGreaterThan(said.marks[i - 1]!.at);
    expect(said.marks.at(-1)!.at).toBeLessThan(seconds);
  });

  it('says a passage that the model, on all of a Mac’s cores, gave as silence', async () => {
    // ONNX Runtime 1.31.1's fp16 on six threads or more: NaN for every sample of this sentence, which was said as
    // silence (found by the Kokoro-on-an-iPhone spike, 0812); q8f16, which it runs since, on one.
    const text = 'It was tucked inside a battered copy of Middlemarch, between pages two hundred and twelve and two hundred and thirteen, as though someone had wanted it to be found only by a patient reader.';
    const said = passageOf(await kokoroVoices.say('af_heart', text));
    const sounding = said.pcm.reduce((n, s) => n + (s === 0 ? 0 : 1), 0);
    expect(said.pcm.length / said.sampleRate).toBeGreaterThan(8);
    expect(sounding / said.pcm.length).toBeGreaterThan(0.5);
  });
});
