// The part of misaki-js (plain JavaScript, no types of its own) that Kokoro's voice uses.
declare module 'misaki-js' {
  export interface MisakiToken {
    text: string;
    whitespace: string;
    tag?: string | null;
    phonemes: string | null;
  }
  export function normalize(text: string): string;
  export function createTokenizer(rules: unknown): (text: string) => { text: string; whitespace: string }[];
  export function createTagger(model: unknown): (words: string[]) => string[];
  export class Lexicon {
    constructor(data: { gold: unknown; silver: unknown; british: boolean });
  }
  export function createBart(manifest: unknown, data: Float32Array): unknown;
  export function createG2P(o: { lexicon: Lexicon; fallback?: unknown; unk?: string }): (tagged: { text: string; tag: string; whitespace: string }[]) => { phonemes: string; tokens: MisakiToken[] };
}
