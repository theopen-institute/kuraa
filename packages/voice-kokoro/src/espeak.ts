// Kokoro's other languages (0254): pronounced by espeak-ng, as Kokoro's own pipeline does for them (misaki's
// EspeakG2P, as Kokoro v1.0 calls it): espeak's IPA, a few of its sounds written as Kokoro writes them. espeak is
// GPL-3.0: it is fetched on its own, at the person's asking, and run in a process of its own (`node` on a script
// written beside it; under Bare, `bare` on the runner host-bare packs, 0367), told what to pronounce and answering in
// lines, never part of Kokoro's code.
//
// One call a passage: its clauses, so that words run together as they are said (a liaison: les‿archives), and
// each word alone, so that the clause's sounds can be shared out among its words (espeak runs some together).
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { G2PToken, Placed } from './marks.js';

/** Kokoro's voices in other languages, by their first letter: espeak's language, and the voices' BCP 47. */
export const LANGUAGES: Record<string, { espeak: string; language: string }> = {
  e: { espeak: 'es', language: 'es-ES' },
  f: { espeak: 'fr-fr', language: 'fr-FR' },
  h: { espeak: 'hi', language: 'hi-IN' },
  i: { espeak: 'it', language: 'it-IT' },
  p: { espeak: 'pt-br', language: 'pt-BR' },
};

/** espeak's sounds as Kokoro writes them (misaki's EspeakG2P, without its 2.0 additions, as Kokoro v1.0 has it). */
const E2M: [string, string][] = [
  ['a^ɪ', 'I'], ['a^ʊ', 'W'], ['d^z', 'ʣ'], ['d^ʒ', 'ʤ'], ['e^ɪ', 'A'], ['o^ʊ', 'O'], ['ə^ʊ', 'Q'], ['s^s', 'S'],
  ['t^s', 'ʦ'], ['t^ʃ', 'ʧ'], ['ɔ^ɪ', 'Y'],
];

/** One of espeak's words as Kokoro takes it: its sounds rewritten, the tie and liaison marks left out. */
export function fromEspeak(ps: string): string {
  let out = ps;
  for (const [a, b] of E2M) out = out.split(a).join(b);
  return out.replace(/\^/g, '').replace(/-/g, '');
}

/** What ends a clause where it follows a word: Kokoro pauses at it, and espeak breaks its lines there. */
const CLAUSE = /[,.;:!?…—–।]/u;
const EDGE = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

export interface Word {
  text: string;
  from: number;
  to: number;
  /** The clause's end after it, as Kokoro takes it ('.' for '।'), or null. */
  end: string | null;
}

/** A passage's words (the punctuation about them left out), in clauses. */
export function clausesOf(text: string): Word[][] {
  const out: Word[][] = [];
  let clause: Word[] = [];
  for (const m of text.matchAll(/\S+/gu)) {
    const raw = m[0];
    const core = raw.replace(EDGE, '');
    const tail = /[\p{P}\p{S}]+$/u.exec(raw)?.[0] ?? '';
    const ends = [...tail].reverse().find((c) => CLAUSE.test(c)) ?? null;
    const end = ends ? (ends === '।' ? '.' : ends === '–' || ends === '—' ? ',' : ends) : null;
    if (core) {
      const from = m.index + raw.indexOf(core);
      clause.push({ text: core, from, to: from + core.length, end });
    } else if (end && clause.length) {
      // Punctuation on its own (« Oui », or a dash between spaces): the clause's last word ends there.
      clause[clause.length - 1]!.end ??= end;
    }
    if (ends && clause.length) {
      out.push(clause);
      clause = [];
    }
  }
  if (clause.length) out.push(clause);
  return out;
}

/**
 * A clause's sounds shared out among its words: by espeak's words where it gave as many as the words alone make,
 * else by how long each word is alone, the clause's sounds cut in those proportions.
 */
export function shareOut(said: string, alone: string[]): string[] {
  const pieces = said.split(/\s+/).filter(Boolean);
  const counts = alone.map((a) => Math.max(1, a.split(/\s+/).filter(Boolean).length));
  if (counts.reduce((n, c) => n + c, 0) === pieces.length) {
    let at = 0;
    return counts.map((c) => pieces.slice(at, (at += c)).join(' '));
  }
  const flat = pieces.join('');
  const weights = alone.map((a) => Math.max(1, [...a.replace(/\s+/g, '')].length));
  const total = weights.reduce((n, w) => n + w, 0);
  const chars = [...flat];
  let at = 0;
  let sum = 0;
  return weights.map((w, i) => {
    sum += w;
    const to = i === weights.length - 1 ? chars.length : Math.round((sum / total) * chars.length);
    const part = chars.slice(at, to).join('');
    at = to;
    return part;
  });
}

/** What to ask espeak for, a passage at a time: its clauses, then each word alone; and how to read its answer. */
export function espeakAsk(text: string): { items: string[]; read(lines: string[]): { tokens: G2PToken[]; placed: (Placed | null)[] } } {
  const clauses = clausesOf(text);
  const words = clauses.flat();
  const items = [...clauses.map((c) => c.map((w) => w.text).join(' ')), ...words.map((w) => w.text)];
  return {
    items,
    read(lines) {
      const tokens: G2PToken[] = [];
      const placed: (Placed | null)[] = [];
      let k = clauses.length;
      clauses.forEach((clause, ci) => {
        const alone = clause.map(() => lines[k++] ?? '');
        const shared = shareOut(lines[ci] ?? '', alone);
        clause.forEach((w, wi) => {
          const last = wi === clause.length - 1;
          tokens.push({ text: w.text, phonemes: fromEspeak(shared[wi] ?? ''), whitespace: last && w.end ? '' : ' ' });
          placed.push({ from: w.from, to: w.to });
          if (last && w.end) {
            tokens.push({ text: w.end, phonemes: w.end, whitespace: ' ' });
            placed.push(null);
          }
        });
      });
      return { tokens, placed };
    },
  };
}

// ——— espeak, in a process of its own ———

/** The script espeak runs in: one instance of its WebAssembly for each request, its items apart by blank lines. */
const RUNNER = `// Written by Kuraa (0254): runs espeak-ng, fetched beside it, for Kokoro's other languages.
import { createInterface } from 'node:readline';
const { default: ESpeakNg } = await import(process.argv[2]);
for await (const line of createInterface({ input: process.stdin })) {
  const { id, language, items } = JSON.parse(line);
  try {
    const input = items.map((s) => s.replace(/\\s+/g, ' ').trim() || '.').join('\\n\\n') + '\\n';
    const m = await ESpeakNg({ arguments: ['--phonout', 'out.txt', '-q', '--ipa', '--tie=^', '-v', language, '-f', 'in.txt'], preRun: [(mod) => mod.FS.writeFile('in.txt', input)], print: () => {}, printErr: () => {} });
    const lines = m.FS.readFile('out.txt', { encoding: 'utf8' }).split('\\n').map((s) => s.trim());
    process.stdout.write(JSON.stringify({ id, lines }) + '\\n');
  } catch (e) {
    process.stdout.write(JSON.stringify({ id, error: String(e && e.message || e) }) + '\\n');
  }
}
`;

/** espeak in its own process, started when first asked, let go of with Kokoro. */
export class Espeak {
  private child: ChildProcessWithoutNullStreams | null = null;
  private serial = 0;
  private readonly waiting = new Map<number, { resolve: (lines: string[]) => void; reject: (e: Error) => void }>();
  constructor(private readonly dir: string) {}

  /**
   * What this host's own program runs espeak in: under Node, the script above, written beside espeak; under Bare
   * (whose program is Bare, 0367), the runner host-bare packs for it, where the host's entry says (KURAA_ESPEAK_RUNNER).
   */
  private async runner(): Promise<string> {
    if ('Bare' in globalThis) {
      const packed = process.env.KURAA_ESPEAK_RUNNER;
      if (!packed || !existsSync(packed)) throw new Error('espeak cannot run here: this host under Bare has no runner for it.');
      return packed;
    }
    const script = join(this.dir, 'kuraa-espeak.mjs');
    if (!existsSync(script)) await writeFile(script, RUNNER);
    return script;
  }

  private async start(): Promise<ChildProcessWithoutNullStreams> {
    if (this.child) return this.child;
    const espeak = pathToFileURL(join(this.dir, 'espeak', 'espeak-ng.js')).href;
    const child = spawn(process.execPath, [await this.runner(), espeak], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buffer = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      buffer += chunk;
      for (let i = buffer.indexOf('\n'); i >= 0; i = buffer.indexOf('\n')) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 1);
        const r = JSON.parse(line) as { id: number; lines?: string[]; error?: string };
        const w = this.waiting.get(r.id);
        this.waiting.delete(r.id);
        if (r.error || !r.lines) w?.reject(new Error(`espeak could not pronounce it: ${r.error}`));
        else w?.resolve(r.lines);
      }
    });
    child.stderr.resume();
    child.on('exit', () => {
      if (this.child === child) this.child = null;
      for (const w of this.waiting.values()) w.reject(new Error('espeak stopped.'));
      this.waiting.clear();
    });
    this.child = child;
    return child;
  }

  /** Each item's sounds, as espeak's IPA (a line each). */
  async pronounce(language: string, items: string[]): Promise<string[]> {
    const child = await this.start();
    const id = ++this.serial;
    return new Promise<string[]>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      child.stdin.write(`${JSON.stringify({ id, language, items })}\n`);
    });
  }

  stop(): void {
    this.child?.kill();
    this.child = null;
  }
}
