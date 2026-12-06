// The render page (0300; render.html): connects to its hub with the access code after the #, says which programs it
// has, and runs each job the hub hands it in a worker of its own, ended when the job is given up. The programs come
// from the hub (RENDER_TOOLS_PATH), compiled once each, when first needed. Connects again whenever the hub goes (the
// app suspended and resumed, the host started again). It also runs OPAQUE's steps for pairing words (0171), which a
// host without WebAssembly cannot (@serenity-kit/opaque is WebAssembly): each quick, here, the library loaded when
// first asked for.
import type { ProgramRun } from '@kuraa-writer/run-kit';
import { OPAQUE_STEPS, pack, RENDER_PAGE_PATH, RENDER_TOOLS_PATH, unpack, type HostSays, type JobHead, type OpaqueStep } from '@kuraa-writer/kernel/render-wire';
import type { WorkerAnswer, WorkerJob } from './render-worker.js';

const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? '';
const tool = (name: string) => `${RENDER_TOOLS_PATH}${name}`;

/** What this page can say of itself, for whoever looks (the app's log, a test). */
function say(m: string): void {
  console.log(`[render page] ${m}`);
  document.title = `Kuraa renders: ${m}`;
}

interface Tools {
  programs: string[];
  fonts: string[];
}

let tools: Promise<Tools> | null = null;
const toolsNow = () => (tools ??= fetch(tool('tools.json')).then((r) => {
  if (!r.ok) throw new Error(`the host has no programs for this page (${r.status})`);
  return r.json() as Promise<Tools>;
}).catch((e: Error) => {
  tools = null;
  throw e;
}));

const compiled = new Map<string, Promise<WebAssembly.Module>>();
/** A program, compiled once (streamed as it comes). */
function moduleOf(name: string): Promise<WebAssembly.Module> {
  let m = compiled.get(name);
  if (!m) {
    m = WebAssembly.compileStreaming(fetch(tool(name)));
    m.catch(() => compiled.delete(name));
    compiled.set(name, m);
  }
  return m;
}

let fonts: Promise<Uint8Array[]> | null = null;
const fontsNow = () => (fonts ??= toolsNow().then((t) => Promise.all(t.fonts.map(async (f) => {
  const r = await fetch(tool(`fonts/${encodeURIComponent(f)}`));
  if (!r.ok) throw new Error(`no font ${f} (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}))).catch((e: Error) => {
  fonts = null;
  throw e;
}));

/** Jobs going: each one's worker, ended when the hub gives it up. */
const going = new Map<number, Worker>();

async function runJob(ws: WebSocket, head: JobHead, files: Record<string, Uint8Array>): Promise<void> {
  const job = { program: head.program, args: head.args, files };
  let message: WorkerJob;
  try {
    if (head.program === 'pandoc') message = { job, module: await moduleOf('pandoc.wasm') };
    else if (head.program === 'typst') message = { job, module: await moduleOf('typst.wasm'), fonts: await fontsNow(), glue: new URL(tool('typst.js'), location.href).href };
    else throw new Error(`no ${head.program} here`);
  } catch (e) {
    ws.send(JSON.stringify({ type: 'failed', id: head.id, message: (e as Error).message }));
    return;
  }
  const worker = new Worker(new URL('./render-worker.ts', import.meta.url), { type: 'module' });
  going.set(head.id, worker);
  const answer = await new Promise<WorkerAnswer>((resolve) => {
    worker.onmessage = (e: MessageEvent<WorkerAnswer>) => resolve(e.data);
    worker.onerror = (e) => resolve({ failed: e.message || 'its worker failed' });
    worker.postMessage(message);
  });
  worker.terminate();
  // Given up meanwhile: the hub wants nothing back.
  if (!going.delete(head.id)) return;
  if (ws.readyState !== WebSocket.OPEN) return;
  if ('failed' in answer) ws.send(JSON.stringify({ type: 'failed', id: head.id, message: answer.failed }));
  else {
    const run: ProgramRun = answer.run;
    ws.send(pack({ type: 'done', id: head.id, code: run.code, said: run.said, ...(run.error ? { error: run.error } : {}) }, run.files));
  }
}

let opaqueLib: Promise<typeof import('@serenity-kit/opaque')> | null = null;
/** One of OPAQUE's steps, its output said back (none, as the client's finish gives for wrong words). */
async function runOpaque(ws: WebSocket, id: number, step: OpaqueStep, input: unknown): Promise<void> {
  let output: unknown;
  try {
    if (!OPAQUE_STEPS.includes(step)) throw new Error(`no OPAQUE step ${step}`);
    const lib = await (opaqueLib ??= import('@serenity-kit/opaque').then(async (m) => {
      await m.ready;
      return m;
    }).catch((e: Error) => {
      opaqueLib = null;
      throw e;
    }));
    const [side, fn] = step.split('.') as ['server' | 'client', string];
    output = (lib[side] as unknown as Record<string, (i: unknown) => unknown>)[fn]!(input);
  } catch (e) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'failed', id, message: (e as Error).message }));
    return;
  }
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'answer', id, ...(output === undefined ? {} : { output }) }));
}

function stopAll(): void {
  for (const w of going.values()) w.terminate();
  going.clear();
}

let wait = 500;
async function connect(): Promise<void> {
  let programs: string[];
  try {
    programs = (await toolsNow()).programs;
  } catch (e) {
    say(`cannot start: ${(e as Error).message}`);
    setTimeout(() => void connect(), (wait = Math.min(wait * 2, 10_000)));
    return;
  }
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${RENDER_PAGE_PATH}`);
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', token, programs }));
  ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
    if (typeof e.data !== 'string') {
      const job = unpack<JobHead>(new Uint8Array(e.data));
      if (job?.head.type === 'job') void runJob(ws, job.head, job.files);
      return;
    }
    let said: HostSays;
    try {
      said = JSON.parse(e.data) as HostSays;
    } catch {
      return;
    }
    if (said.type === 'ready') {
      wait = 500;
      say(`ready: ${programs.join(', ') || 'no programs'}`);
    } else if (said.type === 'stop') {
      going.get(said.id)?.terminate();
      going.delete(said.id);
    } else if (said.type === 'opaque') void runOpaque(ws, said.id, said.step, said.input);
  };
  ws.onclose = (e) => {
    stopAll();
    // Refused: its access code is wrong, and will stay so.
    if (e.code === 4401) return say('refused: the access code is not this host’s');
    say('the host went: connecting again');
    setTimeout(() => void connect(), (wait = Math.min(wait * 2, 10_000)));
  };
}

void connect();
