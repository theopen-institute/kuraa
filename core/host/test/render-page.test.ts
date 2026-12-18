// The hub's side of the render page (0300), with a page made up for the test: let in by the access code, handed jobs
// and answering them, told to stop one given up, taken over by a page that connects after it, and jobs failing when it
// goes. The page itself, in a browser: dev/tests/e2e/render-page.spec.ts.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { pack, unpack, type JobHead } from '@kuraa-writer/kernel/render-wire';
import { RenderPage } from '../src/render-page.js';

const TOKEN = 'the-code';

describe('the render page, as the hub has it (0300)', () => {
  let server: Server;
  let page: RenderPage;
  let url: string;
  const sockets: WebSocket[] = [];

  beforeEach(async () => {
    page = new RenderPage({ allowed: (t) => t === TOKEN, log: () => {}, connectMs: 300, helloMs: 300 });
    server = createServer();
    server.on('upgrade', (req, socket, head) => page.take(req, socket, head));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/hub/render-page`;
  });
  afterEach(async () => {
    page.close();
    for (const s of sockets.splice(0)) s.terminate();
    await new Promise<void>((r) => server.close(() => r()));
  });

  /** A page that says hello with this code and these programs, and keeps what it is sent. */
  const connect = async (token = TOKEN, programs = ['pandoc', 'typst']) => {
    const ws = new WebSocket(url);
    sockets.push(ws);
    const jobs: { head: JobHead; files: Record<string, Uint8Array> }[] = [];
    const said: unknown[] = [];
    const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
    ws.on('message', (data, binary) => {
      if (binary) jobs.push(unpack<JobHead>(new Uint8Array(data as Buffer))!);
      else said.push(JSON.parse(String(data)));
    });
    await new Promise((r) => ws.on('open', r));
    ws.send(JSON.stringify({ type: 'hello', token, programs }));
    return { ws, jobs, said, closed };
  };
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
    expect(ok()).toBe(true);
  };
  const job = { program: 'pandoc', args: ['/work/a.md', '-o', '/out/a.html'], files: { 'work/a.md': new TextEncoder().encode('# A\n') } };

  it('lets in a page with the access code, hands it jobs and takes its answers', async () => {
    const p = await connect();
    await until(() => page.connected);
    expect(page.programs).toEqual(['pandoc', 'typst']);
    expect(p.said).toEqual([{ type: 'ready' }]);
    const running = page.run(job, new AbortController().signal);
    await until(() => p.jobs.length === 1);
    const given = p.jobs[0]!;
    expect(given.head).toMatchObject({ type: 'job', program: 'pandoc', args: job.args });
    expect(new TextDecoder().decode(given.files['work/a.md'])).toBe('# A\n');
    p.ws.send(pack({ type: 'done', id: given.head.id, code: 0, said: 'fine' }, { 'out/a.html': new TextEncoder().encode('<h1>A</h1>') }));
    const run = await running;
    expect(run).toMatchObject({ code: 0, said: 'fine' });
    expect(new TextDecoder().decode(run.files['out/a.html'])).toBe('<h1>A</h1>');
  });

  it('refuses a page without the access code, or one that says nothing', async () => {
    const wrong = await connect('not-it');
    expect(await wrong.closed).toBe(4401);
    const silent = new WebSocket(url);
    sockets.push(silent);
    expect(await new Promise((r) => silent.on('close', r))).toBe(4401);
    expect(page.connected).toBe(false);
  });

  it('tells the page to stop a job given up, and fails jobs when the page goes or another takes over', async () => {
    const p = await connect();
    await until(() => page.connected);
    const stop = new AbortController();
    const stopped = page.run(job, stop.signal);
    await until(() => p.jobs.length === 1);
    stop.abort();
    await expect(stopped).rejects.toThrow(/Stopped/);
    await until(() => p.said.some((s) => (s as { type: string }).type === 'stop'));
    expect(p.said).toContainEqual({ type: 'stop', id: p.jobs[0]!.head.id });

    // Another page: the first's jobs fail, and it is let go.
    const left = page.run(job, new AbortController().signal);
    await until(() => p.jobs.length === 2);
    const q = await connect('the-code', ['pandoc']);
    await expect(left).rejects.toThrow(/opened again/);
    await p.closed;
    expect(page.programs).toEqual(['pandoc']);

    // It goes: what it had is failed, and a job then waits for a page a while, and is failed.
    const lost = page.run(job, new AbortController().signal);
    await until(() => q.jobs.length === 1);
    q.ws.close();
    await expect(lost).rejects.toThrow(/closed/);
    await expect(page.run(job, new AbortController().signal)).rejects.toThrow(/not open/);
    // Still said to have what the last page had: a render waiting for it is told the truth.
    expect(page.programs).toEqual(['pandoc']);
  });

  it('has the page run OPAQUE’s steps (pairing words, 0171), and says when it cannot', async () => {
    await expect(page.opaque('client.startLogin', { password: 'p' })).rejects.toThrow(/not open/);
    const p = await connect();
    await until(() => page.connected);
    const asked = () => p.said.filter((s): s is { type: 'opaque'; id: number; step: string; input: unknown } => (s as { type: string }).type === 'opaque');
    const started = page.opaque('client.startLogin', { password: 'p' });
    const finished = page.opaque('client.finishLogin', { password: 'wrong' });
    const failing = page.opaque('server.startLogin', {});
    await until(() => asked().length === 3);
    const [a, b, c] = asked();
    expect(a).toMatchObject({ step: 'client.startLogin', input: { password: 'p' } });
    p.ws.send(JSON.stringify({ type: 'answer', id: a!.id, output: { startLoginRequest: 'r' } }));
    // No output: what the client's finish gives for wrong words.
    p.ws.send(JSON.stringify({ type: 'answer', id: b!.id }));
    p.ws.send(JSON.stringify({ type: 'failed', id: c!.id, message: 'no OPAQUE here' }));
    expect(await started).toEqual({ startLoginRequest: 'r' });
    expect(await finished).toBeUndefined();
    await expect(failing).rejects.toThrow('no OPAQUE here');
  });

  it('answers a job a page failed to run', async () => {
    const p = await connect();
    await until(() => page.connected);
    const failing = page.run(job, new AbortController().signal);
    await until(() => p.jobs.length === 1);
    p.ws.send(JSON.stringify({ type: 'failed', id: p.jobs[0]!.head.id, message: 'its worker failed' }));
    await expect(failing).rejects.toThrow('its worker failed');
  });
});
