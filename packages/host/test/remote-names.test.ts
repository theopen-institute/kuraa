// A device's name becomes a git remote's on every other device (0136): whatever a device calls
// itself, the name made of it is one git takes.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fc from 'fast-check';
import { remoteName } from '../src/peers/identity.js';

/** Whether git would have a remote of this name (`git remote add` asks the same of it). */
const gitTakes = (name: string): boolean => {
  try {
    execFileSync('git', ['check-ref-format', `refs/remotes/${name}/main`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

describe('remote names', () => {
  it('makes of any device name one git takes as a remote’s', () => {
    const names = ['a..b', 'laptop.lock', 'x.lock.lock', '..', '.lock', 'a...b..c', 'Ana’s MacBook Pro', 'café', 'con', 'a/b', 'a@{b', '-x-', 'x.', '', ' ', 'a'.repeat(300), 'a.lock.'];
    for (const name of names) {
      const made = remoteName(name);
      expect(made, name).toMatch(/^[a-z0-9_][a-z0-9._-]*$/);
      expect(made.length, name).toBeLessThanOrEqual(71);
      expect(gitTakes(made), `${JSON.stringify(name)} → ${made}`).toBe(true);
    }
    expect(remoteName('a..b')).toBe('a.b');
    expect(remoteName('laptop.lock')).toBe('laptop');
    expect(remoteName('Ana’s MacBook Pro')).toBe('ana-s-macbook-pro');
  });

  it('whatever the name', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40 }), (name) => {
      if (!gitTakes(remoteName(name))) return false;
      const made = remoteName(name);
      return /^[a-z0-9_][a-z0-9._-]*$/.test(made) && !made.includes('..') && !made.endsWith('.lock') && !made.endsWith('.');
    }));
  });
});
