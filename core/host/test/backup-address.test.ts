// Where what is pushed to an address goes, by git's own settings (1157): checked against git itself.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pushedTo } from '../src/backups.js';

describe('where a backup’s address is sent', () => {
  it('is as git sends it: by the longest rewriting, one for pushes before any other', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-address-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim();
    try {
      git('init', '-q');
      git('config', 'url.https://mirror.example/.insteadOf', 'https://site.example/');
      git('config', 'url.https://Ada.example/x/.insteadOf', 'https://site.example/ada/');
      git('config', 'url.ssh://git@push.example/.pushInsteadOf', 'https://pushed.example/');
      git('config', 'url.https://other.example/.insteadOf', 'https://pushed.example/');
      const settings = git('config', '--get-regexp', '^url\\.').split('\n').map((l) => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)] as const);
      const urls = ['https://site.example/ben/notes.git', 'https://site.example/ada/notes.git', 'https://pushed.example/notes.git', 'https://elsewhere.example/notes.git'];
      urls.forEach((url, i) => git('remote', 'add', `r${i}`, url));
      expect(urls.map((url) => pushedTo(url, settings))).toEqual(urls.map((_, i) => git('remote', 'get-url', '--push', `r${i}`)));
      expect(pushedTo(urls[3]!, settings)).toBe(urls[3]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
