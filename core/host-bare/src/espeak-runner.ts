// espeak's process under Bare (0367): what voice-kokoro's runner (espeak.ts's RUNNER) does under Node, for a host
// under Bare, whose own program (process.execPath) is Bare and which cannot run a script written for Node. Packed by
// build.mjs as espeak.bundle, beside the host's, and started as `bare espeak.bundle <espeak-ng.js's URL>` (the host is
// told where by KURAA_ESPEAK_RUNNER). espeak is GPL-3.0: fetched on its own and run in this process of its own, never
// part of Kuraa's code (0254).
//
// espeak-ng.js (Emscripten's, for Node) asks for Node's `module` and, through its createRequire, `fs`, `path`, `url`
// and `crypto`: it is loaded by Bare's loader (bare-loader.ts) given those, as Bare has them filled (build.mjs). It is
// told what to pronounce in lines of JSON on its input and answers in lines, as under Node.
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as Module from 'node:module';
import * as path from 'node:path';
import * as url from 'node:url';
import { bareLoader } from './bare-loader.js';

interface Instance {
  FS: { writeFile(name: string, data: string): void; readFile(name: string, o: { encoding: 'utf8' }): string };
}
type ESpeakNg = (o: { arguments: string[]; preRun: ((m: Instance) => void)[]; print: () => void; printErr: () => void }) => Promise<Instance>;

const builtins: Record<string, unknown> = {};
for (const [name, m] of Object.entries({ crypto, fs, module: Module, path, url })) builtins[name] = builtins[`node:${name}`] = m;

/** One request: its items' sounds, as espeak's IPA, a line each; or why not. */
async function answer(espeak: ESpeakNg, line: string): Promise<string> {
  const { id, language, items } = JSON.parse(line) as { id: number; language: string; items: string[] };
  try {
    const input = `${items.map((s) => s.replace(/\s+/g, ' ').trim() || '.').join('\n\n')}\n`;
    const m = await espeak({ arguments: ['--phonout', 'out.txt', '-q', '--ipa', '--tie=^', '-v', language, '-f', 'in.txt'], preRun: [(mod) => mod.FS.writeFile('in.txt', input)], print: () => {}, printErr: () => {} });
    const lines = m.FS.readFile('out.txt', { encoding: 'utf8' }).split('\n').map((s) => s.trim());
    return JSON.stringify({ id, lines });
  } catch (e) {
    return JSON.stringify({ id, error: String((e as Error)?.message ?? e) });
  }
}

async function main(): Promise<void> {
  // espeak-ng.js runs where the process says it is Node's (its version, which Bare's globals give, and its release's
  // name): this process is espeak's alone.
  const proc = process as unknown as { release?: { name?: string } };
  if (proc.release?.name !== 'node') proc.release = { ...proc.release, name: 'node' };
  // espeak-ng.js is a module, its folder saying nothing of it (fetched as it is published).
  const entry = new URL(process.argv[2]!);
  const loaded = await bareLoader(builtins, path.dirname(url.fileURLToPath(entry))).import(entry);
  const espeak = loaded.default as ESpeakNg;
  // One request a line, answered in turn (one instance of its WebAssembly each, as under Node).
  let buffer = '';
  let turn = Promise.resolve();
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    buffer += chunk;
    for (let i = buffer.indexOf('\n'); i >= 0; i = buffer.indexOf('\n')) {
      const line = buffer.slice(0, i);
      buffer = buffer.slice(i + 1);
      if (line.trim()) turn = turn.then(async () => void process.stdout.write(`${await answer(espeak, line)}\n`));
    }
  });
  process.stdin.on('end', () => void turn.then(() => process.exit(0)));
}

main().catch((e: unknown) => {
  // Written at once: an exit straight after would cut a stream's write short.
  fs.writeSync(2, `${String((e as Error)?.stack ?? e)}\n`);
  process.exit(1);
});
