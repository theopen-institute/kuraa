// Kokoro's voice (0254): misaki's words laid over the passage, their phonemes as the model's ids in runs it takes at
// once, and each word's start from the frames the model gave its sounds. With KURAA_KOKORO naming a folder of
// Kokoro's (laid out as the one downloaded), the model itself says a passage.
import { describe, expect, it } from 'vitest';
import { FRAME, phonemeIds, placeTokens, SAMPLE_RATE, wordMarks, wordStarts, type G2PToken } from '../src/marks.js';
import { kokoroVoices } from '../src/index.js';
import sources from '../src/sources.json' with { type: 'json' };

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
  it('offers its voices, each with a file it fetches', () => {
    const files = Object.keys(sources.kokoro.files);
    for (const v of kokoroVoices.voices()) expect(files).toContain(`voices/${v.id}.bin`);
    expect(kokoroVoices.voices().find((v) => v.quality === 'premium')?.id).toBe('af_heart');
  });
});

describe.runIf(process.env.KURAA_KOKORO)('the model saying a passage (KURAA_KOKORO)', () => {
  it('says each word in order, at times within the audio, the spelled-out ones marked where written', async () => {
    const text = 'Dr. Okafor wound the clock at 3:30.\nWe had to wind the rope.';
    const said = await kokoroVoices.say('af_heart', text);
    const seconds = said.pcm.length / said.sampleRate;
    expect(said.sampleRate).toBe(24_000);
    expect(seconds).toBeGreaterThan(2);
    const words = said.marks.map((m) => text.slice(m.from, m.to));
    expect(words).toEqual(['Dr.', 'Okafor', 'wound', 'the', 'clock', 'at', '3', '30', 'We', 'had', 'to', 'wind', 'the', 'rope']);
    for (let i = 1; i < said.marks.length; i++) expect(said.marks[i]!.at).toBeGreaterThan(said.marks[i - 1]!.at);
    expect(said.marks.at(-1)!.at).toBeLessThan(seconds);
  });
});
