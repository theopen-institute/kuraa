// Drives the Tauri app (decision 0127) for the desktop tests: the build made
// with `pnpm --filter @kuraa-writer/tauri build:test`, whose shell takes requests on
// loopback (apps/tauri/src-tauri/src/testing.rs). Playwright cannot drive the
// system's webview, so a test asks the page to work things out (`evaluate`),
// chooses from the app's menu, answers its dialogs ahead of time, and reads the
// window's title, through this.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createConnection, type Socket } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const RELEASE = resolve(import.meta.dirname, '../../../apps/tauri/src-tauri/target/release');
/**
 * The app's program, as `build:test` leaves it: in its bundle on a Mac; elsewhere in the build's folder, with what it
 * carries beside it (Tauri puts the resources and Node there). KURAA_TAURI_APP names another.
 */
export const TAURI_APP =
  process.env.KURAA_TAURI_APP ??
  (process.platform === 'darwin' ? join(RELEASE, 'bundle/macos/Kuraa.app/Contents/MacOS/Kuraa') : join(RELEASE, process.platform === 'win32' ? 'Kuraa.exe' : 'Kuraa'));
/** The Node the app carries, beside its program. */
export const TAURI_NODE = join(dirname(TAURI_APP), process.platform === 'win32' ? 'node.exe' : 'node');
/** Where the app's own pages are (the launcher's, the starting page's): Tauri's address for them, which is http on Windows. */
export const APP_PAGES = process.platform === 'win32' ? 'http://tauri.localhost/' : 'tauri://localhost/';

export interface Launched {
  /** Work out an expression (perhaps a promise) in a window's page: its value, as JSON. */
  evaluate<T = unknown>(js: string, window?: string): Promise<T>;
  /** Wait until an expression in the page is truthy; its value. */
  waitFor<T = unknown>(js: string, o?: { timeout?: number; window?: string }): Promise<T>;
  /** The window's title, as the system has it. */
  title(window?: string): Promise<string>;
  url(window?: string): Promise<string>;
  windows(): Promise<string[]>;
  /** Whether a window is shown, as the system has it (a page's own visibilityState is not, in WebView2). */
  visible(window?: string): Promise<boolean>;
  /**
   * Choose an item of the app's menu, by its id (menu.rs): for the focused window, or for `focused`, as if that window
   * had the keys (the tests' windows, out of sight, have none).
   */
  menu(id: string, o?: { focused?: string }): Promise<void>;
  /** Edit › Copy, the system's own item (a Mac's). It writes to this computer's clipboard. */
  copy(): Promise<void>;
  /** The next folder dialog picks `path` (null: cancelled). */
  answerFolder(path: string | null): Promise<void>;
  /** The next question asking `asking` is answered so. */
  answerConfirm(asking: string, answer: boolean): Promise<void>;
  /** The next file saved goes to `path`. */
  answerSave(path: string | null): Promise<void>;
  /** The questions asked so far. */
  asked(): Promise<string[]>;
  /** Tell the page what the shell would (shell.rs's emit: an update ready, the menu's Settings…). */
  emit(event: string, value?: unknown): Promise<void>;
  /** What the app has said (its own output and its hub's). */
  output(): string;
  /** Quit, as the menu's Quit does (the hub writes and commits first), and wait for it to go. */
  quit(): Promise<void>;
  /** Close the window, as its close button does (the app quits), and wait for it to go. */
  close(): Promise<void>;
  /** Press the window's close button, and not wait: kept in the menu bar (0244), the app runs on. */
  closeWindow(): Promise<void>;
  process: ChildProcess;
  /** The file the app says where it listens in (port and code, on one line): an app it starts again (0145) says it there too. */
  control: string;
  stop(op: string): Promise<void>;
}

export interface LaunchOptions {
  args?: string[];
  env?: Record<string, string>;
  timings?: object;
  /** Where its data is kept (preferences, the list of workspaces); a new folder if not given. */
  data?: string;
  person?: string;
}

/**
 * A line saying what a test is doing, and when: on stderr, which Playwright keeps with a test that fails (and shows as
 * it happens under DEBUG). For what goes wrong where it cannot be watched: a runner of another platform.
 */
const began = Date.now();
/**
 * Why a Mac's app died by a signal, as the system's crash report says (~/Library/Logs/DiagnosticReports, written a
 * moment after): the exception, what aborted it, and the frames of the thread that crashed, the system's by name. The
 * shell aborts now and then on CI as a workspace opens (`panic in a function that cannot unwind`, with `panic = "abort"`:
 * an Objective-C exception run into Rust); its own frames are stripped, but the system's say which call threw. Null where
 * there is none within 15 s.
 */
async function crashReport(since: number): Promise<string | null> {
  const dir = join(homedir(), 'Library/Logs/DiagnosticReports');
  const name = basename(TAURI_APP);
  for (const until = Date.now() + 15_000; Date.now() < until; await new Promise((r) => setTimeout(r, 500))) {
    let found: string | undefined;
    try {
      found = readdirSync(dir).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.ips')).map((f) => join(dir, f)).find((f) => statSync(f).mtimeMs >= since);
    } catch {
      return null;
    }
    if (!found) continue;
    try {
      const body = JSON.parse(readFileSync(found, 'utf8').split('\n').slice(1).join('\n')) as {
        exception?: { type?: string; signal?: string };
        asi?: Record<string, string[]>;
        threads?: { triggered?: boolean; name?: string; queue?: string; frames: { imageIndex: number; imageOffset: number; symbol?: string; symbolLocation?: number }[] }[];
        lastExceptionBacktrace?: { imageIndex: number; imageOffset: number; symbol?: string; symbolLocation?: number }[];
        usedImages?: { name?: string }[];
      };
      const frame = (f: { imageIndex: number; imageOffset: number; symbol?: string; symbolLocation?: number }) =>
        `${body.usedImages?.[f.imageIndex]?.name ?? '?'} ${f.symbol ? `${f.symbol} + ${f.symbolLocation ?? 0}` : `+0x${f.imageOffset.toString(16)}`}`;
      const t = body.threads?.find((x) => x.triggered);
      const asi = Object.entries(body.asi ?? {}).map(([k, v]) => `${k}: ${v.join(' ')}`).join('; ');
      return [
        `${basename(found)}: ${body.exception?.type ?? '?'} (${body.exception?.signal ?? '?'})${asi ? `, ${asi}` : ''}`,
        ...(body.lastExceptionBacktrace?.length ? ['last exception:', ...body.lastExceptionBacktrace.slice(0, 30).map((f) => `  ${frame(f)}`)] : []),
        `thread ${t?.name ?? t?.queue ?? '?'}:`,
        ...(t?.frames ?? []).slice(0, 40).map((f) => `  ${frame(f)}`),
      ].join('\n');
    } catch (e) {
      return `${found}: not read (${(e as Error).message})`;
    }
  }
  return null;
}

export function step(text: string): void {
  process.stderr.write(`[tauri-test +${((Date.now() - began) / 1000).toFixed(1)}s] ${text}\n`);
}

/** An app a test ran: what it said (where the test heard it), and where its data, and so its log, is kept. */
export interface Ran {
  label: string;
  data: string;
  said: () => string;
}
const ran: Ran[] = [];
/** Note an app a test ran, for its report should it fail (launchTauri notes its own). */
export function watchApp(label: string, data: string, said: () => string = () => ''): void {
  ran.push({ label, data, said });
}
/** The apps run since last asked (each test's, asked after it), and forgotten. */
export function takeRan(): Ran[] {
  return ran.splice(0);
}
/**
 * The app's log, kept with its data in tests (`<data>/logs/kuraa.log`): what its hub said, and what the shell said
 * itself once the hub had stopped (an update put in place, code that did not start); its last part.
 */
export function appLog(data: string, most = 40_000): string {
  const file = join(data, 'logs', 'kuraa.log');
  return existsSync(file) ? readFileSync(file, 'utf8').slice(-most) : `(no log at ${file})`;
}

/** A connection to an app's test control (testing.rs): requests, one at a time, in order. */
export interface Control {
  ask<T>(r: object): Promise<T>;
  /** Settled once the connection has closed. */
  closed: Promise<void>;
  ended(): boolean;
  destroy(): void;
}

/**
 * Connect to the app whose control file says where it listens (a line: port and code), once it answers. Patient: the
 * file not yet written (or still `not`, the line an app before it wrote: 0145's app starting again writes its own);
 * an app refusing the connection or resetting it (on Windows, one that is going resets what reaches it); one that does
 * not answer yet: each tried again, said with step(), until `timeout`. `whyGone` says why, to whatever waits when the
 * connection closes.
 */
export async function connectControl(control: string, o: { not?: string | null; timeout?: number; whyGone?: () => string; label?: string } = {}): Promise<Control> {
  const until = Date.now() + (o.timeout ?? 20_000);
  const label = o.label ?? 'app';
  let tries = 0;
  for (;;) {
    const line = existsSync(control) ? readFileSync(control, 'utf8') : '';
    if (line.includes('\n') && line !== o.not) {
      const [port, code] = line.trim().split(' ');
      const c = await open(Number(port), code!, o.whyGone ?? (() => 'The app went away.')).catch((e: Error) => e);
      if (!(c instanceof Error)) {
        // It answers: the one asked for.
        const answered: true | Error = await withTimeout(c.ask({ op: 'windows' }), 5_000).then(() => true as const, (e: Error) => e);
        if (!(answered instanceof Error)) {
          if (tries) step(`${label}: control on port ${port} answers, after ${tries} ${tries === 1 ? 'try' : 'tries'} more`);
          return c;
        }
        c.destroy();
        step(`${label}: control on port ${port} did not answer (${answered.message.split('\n')[0]}); trying again`);
      } else step(`${label}: control on port ${port}: ${(c as NodeJS.ErrnoException).code ?? c.message}; trying again`);
      tries++;
    }
    if (Date.now() > until) throw new Error(`${label}: no app answered at ${control}${line ? ` (it says ${JSON.stringify(line.trim())})` : ' (not written)'}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((done, fail) => {
    const t = setTimeout(() => fail(new Error(`no answer in ${ms} ms`)), ms);
    p.then((v) => (clearTimeout(t), done(v)), (e: unknown) => (clearTimeout(t), fail(e)));
  });
}

/** One connection to a control port, its code given. Every error of the socket and of its lines is heard: a reset closes it. */
async function open(port: number, code: string, whyGone: () => string): Promise<Control> {
  const socket: Socket = await new Promise((done, fail) => {
    const s = createConnection({ host: '127.0.0.1', port }, () => (s.off('error', fail), done(s)));
    s.once('error', fail);
  });
  socket.on('error', () => undefined);
  socket.write(`${code}\n`);
  const replies: ((v: { ok?: unknown; error?: string }) => void)[] = [];
  // readline passes on the socket's errors (a reset, the app gone): heard here, as the socket closing (0145: unheard, one
  // was thrown from nowhere as "read ECONNRESET" on Windows).
  createInterface({ input: socket })
    .on('line', (line) => replies.shift()?.(JSON.parse(line) as { ok?: unknown; error?: string }))
    .on('error', () => undefined);
  let ended = false;
  const closed = new Promise<void>((done) =>
    socket.once('close', () => {
      ended = true;
      for (const reply of replies.splice(0)) reply({ error: whyGone() });
      done();
    }),
  );
  let queue: Promise<unknown> = Promise.resolve();
  const ask = <T>(r: object): Promise<T> => {
    const next = queue.then(
      () =>
        new Promise<T>((done, fail) => {
          if (ended) return fail(new Error(whyGone()));
          replies.push((v) => (v.error !== undefined ? fail(new Error(v.error)) : done(v.ok as T)));
          socket.write(`${JSON.stringify(r)}\n`);
        }),
    );
    queue = next.catch(() => undefined);
    return next;
  };
  return { ask, closed, ended: () => ended, destroy: () => socket.destroy() };
}

let launches = 0;

export async function launchTauri(o: LaunchOptions = {}): Promise<Launched> {
  if (!existsSync(TAURI_APP)) throw new Error(`No Tauri app at ${TAURI_APP}: pnpm --filter @kuraa-writer/tauri build:test`);
  const control = join(mkdtempSync(join(tmpdir(), 'kuraa-tauri-control-')), 'control');
  const workspaces = mkdtempSync(join(tmpdir(), 'kuraa-tauri-workspaces-'));
  const data = o.data ?? mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const label = `app ${++launches}`;
  step(`${label}: starting${o.args?.length ? ` with ${o.args.join(' ')}` : ''}`);
  const child = spawn(TAURI_APP, ['--workspaces', workspaces, ...(o.args ?? [])], {
    env: {
      ...(process.env as Record<string, string>),
      KURAA_TEST_CONTROL: control,
      KURAA_TIMINGS: JSON.stringify(o.timings ?? {}),
      KURAA_USER_DATA: data,
      KURAA_PERSON: o.person ?? join(mkdtempSync(join(tmpdir(), 'kuraa-tauri-person-')), 'person.json'),
      // Out of sight, so the tests do not take the screen; KURAA_SHOW_WINDOWS=1 to watch them.
      ...(process.env.KURAA_SHOW_WINDOWS ? {} : { KURAA_HIDDEN_WINDOWS: '1' }),
      ...o.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let said = '';
  const hear = (d: Buffer) => {
    said += d.toString();
    if (process.env.DEBUG) process.stderr.write(d);
  };
  child.stdout!.on('data', hear);
  child.stderr!.on('data', hear);
  watchApp(label, data, () => said);
  const started = Date.now();
  const gone = new Promise<void>((done) =>
    child.once('exit', (code, signal) => {
      step(`${label}: exited (${signal ?? `code ${code}`})`);
      done();
      // Aborted on a Mac: why, from the system's crash report, said as the test goes on.
      if (signal && process.platform === 'darwin') void crashReport(started).then((r) => step(`${label}: ${r ?? 'no crash report within 15 s'}`));
    }),
  );

  // Its control file says where it listens. A minute: a first start on a Windows runner said nothing for 20 s (the new
  // program looked over before it runs), and started at once when tried again; one that stops is told at once anyway.
  const until = Date.now() + 60_000;
  while (!existsSync(control) || !readFileSync(control, 'utf8').includes('\n')) {
    if (child.exitCode !== null) throw new Error(`The app stopped at once:\n${said}`);
    if (Date.now() > until) throw new Error(`The app did not start:\n${said}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  // The app gone (it stopped, or stopped answering): whatever waits hears so, with what it said last, to tell why.
  const lastWords = () => `The app went away${child.exitCode !== null ? ` (exit code ${child.exitCode})` : ''}. What it said last:\n${said.slice(-6000)}`;
  const connection = await connectControl(control, { whyGone: lastWords, label, timeout: Math.max(1_000, until - Date.now()) });
  step(`${label}: answering`);
  const ask = <T>(r: object): Promise<T> => connection.ask<T>(r);

  const evaluate = <T>(js: string, window = 'main') => ask<T>({ op: 'eval', js, window });
  /** Still running a while after it was asked to go: said whether it hears a second connection to its control, and
   * whether its main thread answers (a window's property is read there), to tell a request lost from a thread stuck. */
  const probe = async (op: string) => {
    const late = `${label}: still running 15 s after ${op}`;
    try {
      const c = await connectControl(control, { whyGone: lastWords, label, timeout: 2_000 });
      try {
        step(`${late}; its main thread answers (the window visible: ${await withTimeout(c.ask<boolean>({ op: 'visible' }), 5_000)})`);
      } catch (e) {
        step(`${late}; its main thread does not answer (${(e as Error).message})`);
      } finally {
        c.destroy();
      }
    } catch (e) {
      step(`${late}; its control does not answer (${(e as Error).message})`);
    }
  };
  /** Quit or close the window, unless it has gone already, and wait for it to go: killed a minute after the ask, which
   * is waited for no longer than ten seconds. */
  const stop = async (op: string) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
    const late = setTimeout(() => void probe(op), 15_000);
    if (child.exitCode === null && child.signalCode === null) {
      await withTimeout(ask({ op }), 10_000).catch((e: Error) => step(`${label}: ${op}: ${e.message}`));
    }
    await gone;
    clearTimeout(timer);
    clearTimeout(late);
    connection.destroy();
  };
  return {
    evaluate,
    async waitFor<T>(js: string, w: { timeout?: number; window?: string } = {}): Promise<T> {
      const end = Date.now() + (w.timeout ?? 15_000);
      let last: unknown;
      // A script the page never answered (it was given to a page that then loaded again, as the app's does as it
      // opens) is waited for 30 s, past the limit: asked once more then, of the page there now.
      let askedAgain = false;
      for (;;) {
        let unanswered = false;
        try {
          const v = await evaluate<T>(js, w.window);
          if (v) return v;
          last = v;
        } catch (e) {
          last = e;
          unanswered = (e as Error).message?.includes('the page did not answer') ?? false;
        }
        if (unanswered && !askedAgain && Date.now() > end) {
          askedAgain = true;
          continue;
        }
        if (Date.now() > end) {
          // What the window showed then, to tell why from the runner's report alone (Windows, where nothing else says).
          const showing = await evaluate<string>(
            `(() => location.href + ' (' + document.readyState + ')\\n' + (document.body?.innerText ?? '(no body)').slice(0, 3000))()`,
            w.window,
          ).catch((e: Error) => `(not asked: ${e.message})`);
          throw new Error(`Waited for ${js}: ${last instanceof Error ? last.message : JSON.stringify(last)}\nThe window showed: ${showing}`);
        }
        await new Promise((r) => setTimeout(r, 100));
      }
    },
    title: (window = 'main') => ask<string>({ op: 'title', window }),
    url: (window = 'main') => ask<string>({ op: 'url', window }),
    windows: () => ask<string[]>({ op: 'windows' }),
    visible: (window = 'main') => ask<boolean>({ op: 'visible', window }),
    // One of Kuraa's items (0369): chosen once the page has put it in the menu bar, as its components load.
    async menu(id, o = {}) {
      const end = Date.now() + 15_000;
      for (;;) {
        try {
          return await ask({ op: 'menu', id, ...(o.focused ? { focused: o.focused } : {}) });
        } catch (e) {
          if (!(e instanceof Error) || !e.message.includes('no item') || Date.now() > end) throw e;
          await new Promise((r) => setTimeout(r, 100));
        }
      }
    },
    copy: () => ask({ op: 'copy' }),
    answerFolder: (path) => ask({ op: 'folder', path }),
    answerConfirm: (asking, answer) => ask({ op: 'confirm', asking, answer }),
    answerSave: (path) => ask({ op: 'save', path }),
    asked: () => ask<string[]>({ op: 'asked' }),
    emit: (event, value = null) => ask({ op: 'emit', event, value }),
    output: () => said,
    control,
    quit: () => stop('quit'),
    close: () => stop('close'),
    closeWindow: () => ask<unknown>({ op: 'close' }).then(() => undefined),
    stop,
    process: child,
  };
}
