// The start every device's host passes through (1000 S1): the desktop app's and the phone's (deviceEntry.ts, around
// their hubs), the `kuraa` host's (apps/kuraa's host-cli.ts, one hub) and the notes app's (host-bare's notes.ts, its one
// NotesHost, no hub). Each keeps its transport and what is its own alone; here, from its first line, what they do
// alike: what the console says kept in a log file (put aside once large) and given to the app where no one sees its
// console; errors nothing caught borne (lastresort.ts: said, what can be saved saved, and it goes on); what the device
// says of its memory (0401) and its network (0985) heard; and its data folder held by this process, so that two never
// serve from one. Which of them each has is its options. The server and its devices keep starts of their own (they
// stop at an exception, to be started again, and hold locks of their own): they differ by design.
// Light, and Node's and Bare's alike: no hub here, so that the notes app's host carries none of Kuraa's.
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, type WriteStream } from 'node:fs';
import { dirname } from 'node:path';
import { format } from 'node:util';
import { lastResort } from './lastresort.js';
import { DeviceMemory } from './memory.js';
import { lockForProcess } from './processLock.js';

// ---- The log ----

/** The console's levels, each of which is kept. */
export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug';
const LEVELS: ConsoleLevel[] = ['log', 'info', 'warn', 'error', 'debug'];

/** How large a log grows before it is put aside (`<name>.old.log`) as the next start begins, and the most one start writes. */
export const LOG_MAX = 5 * 1024 * 1024;

/**
 * A line of the console as it is written out and kept (0966): a control character but a tab and a new line written as an
 * escape (`\x1b`), a line break of any other kind (`\r`, U+0085, U+2028, U+2029) made a new line, and each line after the
 * first indented, the first never beginning `@kuraa`: so that no line of it begins as one an app reading the host's
 * output takes for its own (the desktop app's), whatever it holds (a name of a file another device sent).
 */
export function consoleLine(text: string): string {
  const out = text
    .replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .replace(/\n/g, '\n  ');
  return out.startsWith('@kuraa') ? ` ${out}` : out;
}

/** Where and how the console is kept (keepConsole). */
export interface KeptConsole {
  /** The log file: put aside at its start where it has grown past `max`, at most that written by this process, each line with its time. */
  file?: string;
  /** Each line to the app too (a phone's, whose worklet has no console anyone sees), as consoleLine writes it. */
  also?: (line: string, level: ConsoleLevel) => void;
  /**
   * Whether the console itself is still written (default yes): not where the process's output is its channel to the app
   * (the notes app's, run as a program of its own), whose lines then go to the file and `also` alone.
   */
  console?: boolean;
  max?: number;
}

/**
 * What the console says, from now on, also in a log file and to `also`; and on, as consoleLine writes it, unless
 * `console` is false. Returns the log file, or null where it could not be opened (the console is then teed to `also`
 * alone).
 */
export function keepConsole(o: KeptConsole): string | null {
  const max = o.max ?? LOG_MAX;
  let out: WriteStream | null = null;
  if (o.file) {
    try {
      mkdirSync(dirname(o.file), { recursive: true });
      // eslint-disable-next-line kuraa/read-not-absent -- a log not turned over this once
      if (existsSync(o.file) && statSync(o.file).size > max) renameSync(o.file, o.file.replace(/(\.log)?$/, '.old.log'));
      out = createWriteStream(o.file, { flags: 'a' });
      out.on('error', () => undefined);
      // eslint-disable-next-line kuraa/read-not-absent -- the log file only
    } catch {
      out = null;
    }
  }
  if (!out && !o.also) return null;
  let written = 0;
  for (const level of LEVELS) {
    const was = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      // As one text, made safe (consoleLine), whatever it was given.
      const line = consoleLine(format(...args));
      if (o.console !== false) was(line);
      if (out && written <= max) {
        const kept = `${new Date().toISOString()} ${line}\n`;
        written += kept.length;
        out.write(kept);
      }
      try {
        o.also?.(line, level);
      } catch {
        // The app's channel closed: the app is ending.
      }
    };
  }
  return out ? o.file! : null;
}

// ---- The start ----

/** Who holds a data folder: its process, and which program that is where its lock says (null: one before 1000 S1). */
export interface DataHolder {
  pid: number;
  as: string | null;
}

export interface DeviceStartOptions {
  /** Its log (keepConsole); none, the console alone, as it was. */
  log?: KeptConsole;
  /**
   * Errors nothing caught, borne from now on (lastresort.ts): said by `say`, what was given `saves` saved, and it goes
   * on; errors coming too fast `stop` it (saving as it stops).
   */
  errors: {
    say(m: string): void;
    stop(): void;
    /** Where the errors are told of (default: this process; tests). */
    on?: Pick<NodeJS.Process, 'on' | 'off'>;
  };
}

/** A device's host, started: what its entry does alike with every other's. */
export interface DeviceStart {
  /** The log file kept, or null. */
  logFile: string | null;
  /** The log now and the one put aside: what a report holds (0936, the hub's `logs`); none where no file is kept. */
  logs: string[] | undefined;
  /** What the device says of its memory (0401), for its hubs or its notes host. */
  memory: DeviceMemory;
  /** What saving after an error nothing caught saves, from now on, this too (each hub's edits, the notes changed). How to stop. */
  saves(save: () => Promise<void>): () => void;
  /** Told when the network changes under the device (0985), until stopped. How to stop. */
  onNetwork(fn: () => void): () => void;
  /**
   * A line from the device's app, where it is the start's: memory short (`{ memory: 'low' | 'critical' }`), the network
   * changed under it (`{ network }`). Whether it was; anything else is the entry's.
   */
  heard(o: unknown): boolean;
  /**
   * The data folder held by this process, by a lock file in it (processLock.ts): another process holding it waited for
   * up to `waitMs` (one still closing; asked of who holds it), said once. Null where held; else who holds it still, to
   * be asked again later. `as`: which program this is, for whoever is refused to say (`app`, `kuraa`). Once a start.
   */
  hold(file: string, o?: { as?: string; waitMs?: number | ((by: DataHolder) => number); say?(m: string): void }): Promise<DataHolder | null>;
  /** The data folder let go of, where held (as the process goes). */
  letGo(): Promise<void>;
}

/** The start every device's host passes through, at its first line: its log kept, errors borne. */
export function deviceStart(o: DeviceStartOptions): DeviceStart {
  const logFile = o.log ? keepConsole(o.log) : null;
  const savers = new Set<() => Promise<void>>();
  lastResort({
    log: o.errors.say,
    save: async () => void (await Promise.all([...savers].map((s) => s()))),
    stop: o.errors.stop,
    ...(o.errors.on ? { on: o.errors.on } : {}),
  });
  const memory = new DeviceMemory();
  const network = new Set<() => void>();
  let holding: Promise<DataHolder | null> | null = null;
  let release: (() => Promise<void>) | null = null;
  return {
    logFile,
    logs: logFile ? [logFile, logFile.replace(/\.log$/, '.old.log')] : undefined,
    memory,
    saves: (save) => {
      savers.add(save);
      return () => void savers.delete(save);
    },
    onNetwork: (fn) => {
      network.add(fn);
      return () => void network.delete(fn);
    },
    heard: (line) => {
      if (!line || typeof line !== 'object') return false;
      const said = line as { memory?: unknown; network?: unknown };
      if (said.memory === 'low' || said.memory === 'critical') {
        memory.short(said.memory);
        return true;
      }
      if ('network' in said) {
        for (const fn of network) {
          try {
            fn();
          } catch (e) {
            o.errors.say(`the network changed: ${(e as Error).message}`);
          }
        }
        return true;
      }
      return false;
    },
    hold: (file, h = {}) => (holding ??= (async () => {
      mkdirSync(dirname(file), { recursive: true });
      const since = Date.now();
      for (let said = false; ; said = true) {
        const took = await lockForProcess(file, { as: h.as });
        if ('release' in took) {
          release = took.release;
          return null;
        }
        const by: DataHolder = { pid: took.heldBy, as: took.as ?? null };
        if (Date.now() - since >= (typeof h.waitMs === 'function' ? h.waitMs(by) : (h.waitMs ?? 0))) {
          holding = null;
          return by;
        }
        if (!said) h.say?.(`waiting for process ${took.heldBy}, which holds ${dirname(file)}, to finish closing`);
        await new Promise((r) => setTimeout(r, 500));
      }
    })()),
    letGo: async () => {
      const r = release;
      release = null;
      await r?.().catch(() => undefined);
    },
  };
}
