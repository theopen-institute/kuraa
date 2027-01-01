// The command line's help and its word on what was typed wrong (cli-help.ts), and the host's topics (cli-topics.ts):
// every command and every option the host's command lines take has its help.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { describe, expect, it } from 'vitest';
import { closest, explainArgs, findTopic, flagsOf, helpFor, helpTopic, helpWanted, startTip } from '../src/cli-help.js';
import { hostTopics } from '../src/cli-topics.js';
import { PEER_COMMANDS } from '../src/peers/cli.js';

const topics = hostTopics('kuraa');

/** The options a command line's source declares (`name: { type: 'string' …`), by name and type. */
function declaredOptions(file: string): [string, string][] {
  return [...readFileSync(file, 'utf8').matchAll(/^\s+'?([a-z][a-z-]*)'?: \{ type: '(string|boolean)'/gm)].map((m) => [m[1]!, m[2]!]);
}

/** Whether a topic's options name the flag, or its --no- form for a boolean. */
function documented(ts: typeof topics, name: string, type: string): boolean {
  const flags = new Set(ts.flatMap(flagsOf));
  return flags.has(`--${name}`) || (type === 'boolean' && flags.has(`--no-${name}`));
}

describe('help (cli-help.ts)', () => {
  it('finds the command meant: a letter or two off, two swapped, or the start of only one', () => {
    expect(closest('prot', ['port', 'host', 'token'])).toBe('port');
    expect(closest('invte', PEER_COMMANDS)).toBe('invite');
    expect(closest('lsit', ['list', 'status', 'key'])).toBe('list');
    expect(closest('pub', ['public-address', 'peer-port'])).toBe('public-address');
    expect(closest('frobnicate', PEER_COMMANDS)).toBeUndefined();
  });

  it('knows help asked for, in each way it is asked', () => {
    expect(helpWanted(['help'])).toEqual([]);
    expect(helpWanted(['--help'])).toEqual([]);
    expect(helpWanted(['-h'])).toEqual([]);
    expect(helpWanted(['help', 'invite'])).toEqual(['invite']);
    expect(helpWanted(['invite', '--dir', 'x', '--help'])).toEqual(['invite']);
    expect(helpWanted(['server', 'join', '--help'])).toEqual(['server', 'join']);
    expect(helpWanted(['server', 'help', 'join'])).toEqual(['server', 'join']);
    expect(helpWanted(['server', 'help'])).toEqual(['server']);
    // A device named "help" is not help asked for.
    expect(helpWanted(['name', 'help'])).toBeNull();
    expect(helpWanted(['--port', '4321'])).toBeNull();
  });

  it('has a topic for every peer command and its other names, and an index listing them', () => {
    for (const c of [...PEER_COMMANDS, 'components']) expect(findTopic([c], topics), c).not.toBeNull();
    expect(findTopic(['run'], topics)?.command).toBe('');
    expect(findTopic([], topics)?.command).toBe('');
    const index = helpFor([], 'kuraa', topics);
    expect(index.ok).toBe(true);
    for (const t of topics.filter((x) => !x.hidden && x.command)) expect(index.text).toContain(`  ${t.command} `);
    expect(index.text).not.toContain('  online ');
  });

  it('says a command not known, with the nearest', () => {
    const h = helpFor(['invte'], 'kuraa', topics);
    expect(h.ok).toBe(false);
    expect(h.text).toContain('did you mean "invite"?');
    // A command's words and what follows them (`join <link> --help`): the command.
    expect(helpFor(['join', 'kuraa-invite:abc'], 'kuraa', topics).text).toMatch(/^kuraa join: /);
  });

  it('writes a topic with its usage, options, examples and others to read', () => {
    const text = helpTopic('kuraa', findTopic(['invite'], topics)!);
    expect(text).toMatch(/^kuraa invite: /);
    expect(text).toContain('  kuraa invite [--dir <folder>]');
    expect(text).toMatch(/--hours <number> +How long it works/);
    expect(text).toContain('kuraa invite --anyone --hours 24');
    expect(text).toContain('See also: kuraa help invites');
  });

  it('documents every option the host and the peer commands take', () => {
    const src = join(import.meta.dirname, '../src');
    // Taken and passed over (0201, 0284): said when given, not offered.
    const gone = new Set(['format', 'feature', 'auto-update-all']);
    // The host's command line is the server package's (host-cli.ts, 0633); its topic is the host's, beside the peer commands'.
    for (const [name, type] of declaredOptions(join(src, '../../../apps/kuraa/src/host-cli.ts'))) if (!gone.has(name)) expect(documented([findTopic([], topics)!], name, type), `--${name}`).toBe(true);
    for (const [name, type] of declaredOptions(join(src, 'components-cli.ts'))) expect(documented([findTopic(['components'], topics)!], name, type), `--${name}`).toBe(true);
    for (const [name, type] of declaredOptions(join(src, 'peers/cli.ts'))) expect(documented(topics.filter((t) => t.command), name, type), `--${name}`).toBe(true);
  });
});

describe('what was typed wrong (explainArgs)', () => {
  const options = { port: { type: 'string' }, init: { type: 'boolean' }, dir: { type: 'string' } } as const;
  const said = (args: string[], command = '') => {
    try {
      parseArgs({ args, options, allowNegative: true });
      return null;
    } catch (e) {
      return explainArgs(e, { program: 'kuraa', command, options, topics, args });
    }
  };

  it('an option not known: the nearest, as it is typed', () => {
    expect(said(['--prot', '1'])).toBe('kuraa has no option --prot.\nDid you mean --port?  (--port <number>)\nkuraa help run lists its options.');
  });

  it('another command’s option: whose it is', () => {
    expect(said(['--anyone'])).toContain('--anyone is an option of kuraa invite.');
  });

  it('one dash for a long option', () => {
    expect(said(['-port', '1'])).toBe('kuraa has no option -port.\nLong options take two dashes: --port.\nkuraa help run lists its options.');
  });

  it('a value missing, or given to an option that takes none', () => {
    expect(said(['--port'])).toBe('--port needs a value, as in --port <number>.\nkuraa help run says what it takes.');
    expect(said(['--init=yes'])).toContain('--init takes no value: giving it turns it on, and --no-init turns it off.');
  });

  it('a word where none is taken, a path with spaces said', () => {
    expect(said(['--dir', 'My', 'notes'])).toContain('If "My notes" is one name, put it in quotes: --dir "My notes".');
  });
});

describe('a start that fails (startTip)', () => {
  it('says which flag names a port taken, or one that needs leave', () => {
    const taken = Object.assign(new Error('listen EADDRINUSE: address already in use 127.0.0.1:4321'), { code: 'EADDRINUSE', port: 4321 });
    expect(startTip(taken, { '--port': '4321' })).toContain('give another port (--port <port>)');
    const low = Object.assign(new Error('listen EACCES: permission denied 0.0.0.0:443'), { code: 'EACCES', port: 443 });
    expect(startTip(low, { '--web-port': '443' })).toContain('Port 443 needs leave');
    expect(startTip(new Error('something else'))).toBeNull();
  });
});
