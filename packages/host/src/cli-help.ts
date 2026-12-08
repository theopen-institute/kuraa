// The command line's help, and what it says when a command is typed wrong (the host's cli.ts, peers/cli.ts, and the
// server package's cli.ts and release.ts, each with topics of its own).
//
// A topic is one command: what it is for in a line (the index), how it is typed, what it does, its options, examples,
// and the commands that go with it. `kuraa-host help` lists the topics by group; `kuraa-host help <command>`, or
// `kuraa-host <command> --help`, shows one. A word or flag not known is answered with the nearest one known, if one
// is near, and where to read more; a flag of another command says whose it is.

import { parseArgs, type ParseArgsConfig } from 'node:util';

/** One command's help. */
export interface HelpTopic {
  /** The command as typed after the program, `invite` or `server join`; '' for the program run with no command. */
  command: string;
  /** Other words that find it (`help run`; old names of commands). */
  aliases?: string[];
  /** Its group in the index. */
  group: string;
  /** What it is for, in one line: the index's. */
  summary: string;
  /** How it is typed, each line after the program's name (`invite [--dir <folder>] …`). */
  usage: string[];
  /** What it does, a paragraph each. */
  about: string[];
  /** Its options, under headings where there are many (`''`: none). */
  options?: { heading?: string; flags: [flag: string, what: string][] }[];
  /** Examples, each a whole command line and what it does. */
  examples?: [run: string, what: string][];
  /** Other commands to read about (as `command`). */
  see?: string[];
  /** Left out of the index (a command kept for an old name, say), still found by `help`. */
  hidden?: boolean;
}

/** The words of a help asked for: `help x y`, or `x y --help`/`-h`; null where none was. */
export function helpWanted(argv: string[]): string[] | null {
  if (argv[0] === 'help') return argv.slice(1).filter((a) => !a.startsWith('-'));
  if (argv.includes('--help') || argv.includes('-h')) {
    // The command's words alone: those before the first flag (`server join --help`, `invite --dir x --help`).
    const words: string[] = [];
    for (const a of argv) {
      if (a.startsWith('-')) break;
      words.push(a);
    }
    // `server help join`: help after a command's first word.
    const at = words.indexOf('help');
    return at < 0 ? words : [...words.slice(0, at), ...words.slice(at + 1)];
  }
  // `server help join`, `server help` (not another command's word: `name help` names a device "help").
  if (argv[0] === 'server' && argv[1] === 'help') return ['server', ...argv.slice(2).filter((a) => !a.startsWith('-'))];
  return null;
}

/** The topic for these words (a command of one or two words, or an alias), if there is one. */
export function findTopic(words: string[], topics: HelpTopic[]): HelpTopic | null {
  // The longest first: `server join` before `server`.
  for (let n = Math.min(words.length, 3); n >= 0; n--) {
    const asked = words.slice(0, n).join(' ');
    const t = topics.find((x) => x.command === asked || x.aliases?.includes(asked));
    if (t && (n > 0 || words.length === 0)) return t;
  }
  return null;
}

/** How far apart two words are: edits of one letter, a swap of two side by side counted as one (Damerau). */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * The known word nearest the one typed, if it is near enough to be meant: a few letters off for its length, or the
 * start of only one (`pub` for `public-address`).
 */
export function closest(typed: string, known: Iterable<string>): string | undefined {
  const word = typed.toLowerCase();
  let best: string | undefined;
  let bestD = Infinity;
  const starts: string[] = [];
  for (const k of new Set(known)) {
    if (k.startsWith(word) && word.length >= 3) starts.push(k);
    const d = distance(word, k.toLowerCase());
    if (d < bestD) [best, bestD] = [k, d];
  }
  if (best !== undefined && bestD <= Math.max(1, Math.floor(Math.max(word.length, best.length) / 3))) return best;
  return starts.length === 1 ? starts[0] : undefined;
}

/** How wide to write: the terminal's width, within reason; 88 where it is not a terminal (a service's log). */
function width(): number {
  const cols = process.stdout.isTTY ? process.stdout.columns : 0;
  return Math.max(60, Math.min(cols || 88, 100));
}

/** Text wrapped to `w` columns, each line after the first indented by `indent`. */
function wrap(text: string, w: number, indent = 0, first = indent): string[] {
  const lines: string[] = [];
  let line = ' '.repeat(first);
  let empty = true;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!empty && line.length + 1 + word.length > w) {
      lines.push(line);
      line = ' '.repeat(indent) + word;
    } else {
      line += (empty ? '' : ' ') + word;
    }
    empty = false;
  }
  lines.push(line);
  return lines;
}

/**
 * Two columns: a left one as wide as its widest, up to `left` characters (a longer one on a line of its own), the right
 * wrapped. `widest`: the left column's width given, to line several tables up.
 */
function columns(rows: [string, string][], w: number, left: number, indent = 2, widest = Math.max(0, ...rows.map(([l]) => l.length))): string[] {
  const at = indent + Math.min(left, widest) + 2;
  const out: string[] = [];
  for (const [l, r] of rows) {
    const head = ' '.repeat(indent) + l;
    if (head.length + 2 > at) {
      out.push(head);
      out.push(...wrap(r, w, at));
    } else {
      const body = wrap(r, w, at);
      body[0] = head.padEnd(at) + body[0]!.trimStart();
      out.push(...body);
    }
  }
  return out;
}

/** The index: every command, by group, in the order the groups first come. */
export function helpIndex(program: string, topics: HelpTopic[], o: { intro?: string[]; outro?: string[] } = {}): string {
  const w = width();
  const out: string[] = [];
  for (const p of o.intro ?? []) out.push(...wrap(p, w), '');
  out.push('Usage:');
  const usage: [string, string][] = [
    [`${program} [command] [options]`, ''],
    [`${program} help <command>`, 'how a command works, with its options and examples'],
    [`${program} <command> --help`, 'the same'],
    ...(topics.some((t) => t.command === '' && t.aliases?.includes('run')) ? [[`${program} help run`, 'its options when run with no command'] as [string, string]] : []),
  ];
  out.push(...columns(usage, w, 40).map((l) => l.trimEnd()));
  const shown = topics.filter((t) => !t.hidden);
  const label = (t: HelpTopic) => t.command || '(no command)';
  const widest = Math.max(...shown.map((t) => label(t).length));
  for (const g of [...new Set(shown.map((t) => t.group))]) {
    out.push('', `${g}:`);
    out.push(...columns(shown.filter((t) => t.group === g).map((t) => [label(t), t.summary]), w, 22, 2, widest));
  }
  for (const p of o.outro ?? []) out.push('', ...wrap(p, w));
  return `${out.join('\n')}\n`;
}

/** One topic, whole. */
export function helpTopic(program: string, t: HelpTopic): string {
  const w = width();
  const out: string[] = [];
  const name = [program, t.command].filter(Boolean).join(' ');
  out.push(...wrap(`${name}: ${t.summary}`, w, 2, 0));
  out.push('', 'Usage:');
  for (const u of t.usage) out.push(...wrap([program, u].filter(Boolean).join(' '), w, 4, 2));
  for (const p of t.about) out.push('', ...wrap(p, w));
  // One width for all its sections' flags, so they line up from one to the next.
  const widest = Math.max(0, ...(t.options ?? []).flatMap((x) => x.flags.map(([f]) => f.length)));
  for (const section of t.options ?? []) {
    out.push('', `${section.heading ?? 'Options'}:`);
    out.push(...columns(section.flags, w, 28, 2, widest));
  }
  if (t.examples?.length) {
    out.push('', 'Examples:');
    for (const [run, what] of t.examples) out.push(...wrap(`# ${what}`, w, 4, 2), ...wrap(run, w, 6, 2), '');
    out.pop();
  }
  if (t.see?.length) out.push('', ...wrap(`See also: ${t.see.map((s) => `${program} help ${s}`.trim()).join(', ')}`, w, 2, 0));
  return `${out.join('\n')}\n`;
}

/**
 * Help for these words, as printed: the index for none, the topic where there is one, else the index with a word on
 * what was not found (and the nearest command, if one is near). `ok`: whether it was found.
 */
export function helpFor(words: string[], program: string, topics: HelpTopic[], index: { intro?: string[]; outro?: string[] } = {}): { text: string; ok: boolean } {
  if (!words.length || (words.length === 1 && words[0] === '')) return { text: helpIndex(program, topics, index), ok: true };
  const t = findTopic(words, topics);
  const asked = words.join(' ');
  const near = closest(asked, topics.flatMap((x) => [x.command, ...(x.aliases ?? [])]).filter(Boolean));
  // Found by its first words alone (`join <link> --help`), unless the whole is nearer another (`server jion`).
  if (t && (t.command === asked || t.aliases?.includes(asked) || !near || near === t.command)) return { text: helpTopic(program, t), ok: true };
  return { text: `No command "${asked}"${near ? `: did you mean "${near}"? (${program} help ${near})` : ''}.\n\n${helpIndex(program, topics, index)}`, ok: false };
}

/** Every flag a topic names (`--port`, `--no-serve-dht`), as written in its options. */
export function flagsOf(t: HelpTopic): string[] {
  return [...new Set((t.options ?? []).flatMap((s) => s.flags.flatMap(([f]) => f.match(/--[a-z0-9][a-z0-9-]*/g) ?? [])))];
}

/**
 * What to say of a flag or word typed wrong: an option not known (the nearest of this command's, or the command whose
 * it is), one missing its value, a value given to one that takes none, a word where none is taken. Null: not a mistake
 * of these kinds (said as it is).
 */
export function explainArgs(e: unknown, o: { program: string; command: string; options: ParseArgsConfig['options']; topics: HelpTopic[]; args?: readonly string[] }): string | null {
  const code = (e as { code?: string }).code ?? '';
  const message = (e as Error).message ?? String(e);
  const here = [o.program, o.command].filter(Boolean).join(' ');
  // Where its options are: `help <command>`, or `help run` for the program run with no command.
  const more = `${o.program} help ${o.command || 'run'}`;
  const known = Object.entries(o.options ?? {}).flatMap(([k, v]) => [`--${k}`, ...(v.type === 'boolean' ? [`--no-${k}`] : []), ...(v.short ? [`-${v.short}`] : [])]);
  const topic = findTopic(o.command ? o.command.split(' ') : [], o.topics);
  const shape = (flag: string) => topic?.options?.flatMap((s) => s.flags).find(([f]) => (f.match(/--[a-z0-9][a-z0-9-]*/g) ?? ([] as string[])).includes(flag))?.[0];
  const args = o.args ?? [];
  if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') {
    // A long option with one dash (`-port`) is read as short ones (`-p`): said as typed.
    const oneDash = args.find((a) => /^-[a-z][a-z-]+/i.test(a) && known.includes(`-${a.replace(/=.*$/, '')}`));
    if (oneDash) return [`${here} has no option ${oneDash.replace(/=.*$/, '')}.`, `Long options take two dashes: -${oneDash.replace(/=.*$/, '')}.`, `${more} lists its options.`].join('\n');
    const flag = /'([^']+)'/.exec(message)?.[1] ?? '';
    const bare = flag.replace(/=.*$/, '');
    // Another command's (`--hours` given to the host, `--web-domain` to a host rather than a server).
    const whose = o.topics.filter((t) => t.command !== o.command && flagsOf(t).includes(bare)).map((t) => t.command);
    const near = closest(bare.replace(/^-+/, ''), known.map((k) => k.replace(/^-+/, '')));
    const lines = [`${here} has no option ${bare}.`];
    if (near) lines.push(`Did you mean --${near}?${shape(`--${near}`) ? `  (${shape(`--${near}`)})` : ''}`);
    else if (whose.length) lines.push(`${bare} is an option of ${whose.map((c) => `${o.program} ${c}`.trim()).join(', ')}.`);
    lines.push(`${more} lists its options.`);
    return lines.join('\n');
  }
  if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') {
    const flag = /'(--?[a-z0-9-]+)/i.exec(message)?.[1] ?? '';
    if (/argument missing/.test(message)) return [`${flag} needs a value${shape(flag) ? `, as in ${shape(flag)}` : ''}.`, `${more} says what it takes.`].join('\n');
    if (/does not take an argument/.test(message)) return [`${flag} takes no value: giving it turns it on${known.includes(`--no-${flag.slice(2)}`) ? `, and --no-${flag.slice(2)} turns it off` : ''}.`, `${more} lists its options.`].join('\n');
    return `${message}\n${more} lists its options.`;
  }
  if (code === 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL') {
    const word = /'([^']*)'/.exec(message)?.[1] ?? '';
    const lines = [`${here} takes no "${word}" here.`];
    // Right after an option's value (`--dir My notes`): a name with spaces, split by the shell.
    const at = args.indexOf(word);
    const before = at >= 2 ? args[at - 2]! : '';
    const valued = before.startsWith('--') && !before.includes('=') && o.options?.[before.slice(2)]?.type === 'string';
    if (valued) lines.push(`If "${args[at - 1]} ${word}" is one name, put it in quotes: ${before} "${args[at - 1]} ${word}".`);
    lines.push(`${more} says how it is typed.`);
    return lines.join('\n');
  }
  return null;
}

/**
 * The arguments parsed as `config` says, or what was typed wrong said, with the nearest right, and exit 2: never
 * Node's own error with its stack.
 */
export function parseOrExplain<T extends ParseArgsConfig>(config: T, o: { program: string; command: string; topics: HelpTopic[]; say?: (m: string) => void }): ReturnType<typeof parseArgs<T>> {
  try {
    return parseArgs(config);
  } catch (e) {
    const said = explainArgs(e, { program: o.program, command: o.command, options: config.options, topics: o.topics, args: config.args ?? process.argv.slice(2) });
    const say = o.say ?? ((m: string) => console.error(m));
    say(said ?? (e as Error).message);
    process.exit(2);
  }
}

/**
 * What to tell whoever runs it when starting fails, besides why: a port taken, a port it may not use, an address not
 * this computer's. `ports`: which flag names which port, to say which to change.
 */
export function startTip(e: unknown, ports: Record<string, string> = {}): string | null {
  const err = e as NodeJS.ErrnoException & { address?: string; port?: number };
  const port = err.port ?? Number(/:(\d+)\s*$/.exec(err.message ?? '')?.[1]);
  const flag = Object.entries(ports).find(([, p]) => Number(p) === port)?.[0];
  if (err.code === 'EADDRINUSE') {
    return `Port ${port} is taken by something else on this computer: another kuraa-host or server, the desktop app, or another program. Stop it, or give another port${flag ? ` (${flag} <port>)` : ''}. To see what holds it: lsof -i :${port} (macOS, Linux) or netstat -ano | findstr :${port} (Windows).`;
  }
  if (err.code === 'EACCES' && Number.isFinite(port)) {
    return `Port ${port} needs leave to be used, as ports below 1024 do on most systems. Use a port of 1024 or more${flag ? ` (${flag} <port>)` : ''}, put a proxy in front, or on Linux let ordinary users have them (sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80; docs/wiki/Servers.md).`;
  }
  if (err.code === 'EADDRNOTAVAIL') return `${err.address ?? 'That address'} is not an address of this computer: --host takes one of its own (127.0.0.1 for this computer alone, 0.0.0.0 for every network it is on).`;
  return null;
}
