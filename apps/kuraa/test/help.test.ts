// The server's help (help.ts): every command and option the server's command line and a release take has its help.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findTopic, helpFor, hostTopics, type HelpTopic } from '@kuraa-writer/host';
import { releaseTopics, serverTopics } from '../src/help.js';
import { SERVER_COMMANDS } from '../src/cli.js';

/** The flags a topic's options name. */
const flagsOf = (t: HelpTopic) => (t.options ?? []).flatMap((s) => s.flags.flatMap(([f]) => f.match(/--[a-z0-9][a-z0-9-]*/g) ?? []));

describe('the server’s help', () => {
  it('has a topic for each of its commands, from the repository and as released', () => {
    for (const c of SERVER_COMMANDS) {
      expect(findTopic([c], serverTopics('kuraa-server', '')), c).not.toBeNull();
      expect(findTopic(['server', c], serverTopics()), c).not.toBeNull();
    }
    expect(findTopic(['server'], serverTopics())?.command).toBe('server');
    expect(findTopic(['run'], serverTopics('kuraa-server', ''))?.command).toBe('');
  });

  it('documents every option it takes', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/cli.ts'), 'utf8');
    const declared = [...source.slice(source.indexOf('function parse(')).matchAll(/^\s+'?([a-z][a-z-]*)'?: \{ type: '(string|boolean)'/gm)].map((m) => [m[1]!, m[2]!] as const);
    expect(declared.length).toBeGreaterThan(30);
    const flags = new Set(serverTopics().flatMap(flagsOf));
    // Old names still taken, to be said gone, not offered: 0284's, 0950's switches and 0952's (until 0.38).
    const gone = new Set(['auto-update-all', 'no-device-backups', 'no-device-credentials', 'accounts-email-passkeys']);
    for (const [name, type] of declared) {
      if (gone.has(name)) continue;
      expect(flags.has(`--${name}`) || (type === 'boolean' && flags.has(`--no-${name}`)) || flags.has(`--${name.replace(/^no-/, '')}`), `--${name}`).toBe(true);
    }
  });

  it('lists every command of the program in a release’s index, each once', () => {
    const all = [...hostTopics(), ...serverTopics(), ...releaseTopics()];
    const commands = all.map((t) => t.command);
    expect(new Set(commands).size).toBe(commands.length);
    const index = helpFor([], 'kuraa', all).text;
    for (const c of ['server join', 'server pair', 'install', 'update', 'invite', 'relay']) expect(index).toContain(`  ${c} `);
    expect(helpFor(['server', 'jion'], 'kuraa', all).text).toContain('did you mean "server join"?');
  });
});
