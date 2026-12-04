// What kind of error an answer carries (0325): told by the host from Node's codes and from git's and libgit2's words,
// so that the page says it plainly without reading them.
import { describe, expect, it } from 'vitest';
import { errorBody, errorKind } from '../src/error-kinds.js';

const withCode = (message: string, code: string) => Object.assign(new Error(message), { code });

describe('the kind of an error', () => {
  it('is known from what git and libgit2 say', () => {
    expect(errorKind(new Error("git push failed (128): fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com"))).toBe('remote-unreachable');
    expect(errorKind(new Error("fatal: Unable to create '/w/.git/index.lock': File exists."))).toBe('git-busy');
    expect(errorKind(new Error('git@github.com: Permission denied (publickey).'))).toBe('remote-auth');
    expect(errorKind(new Error('! [rejected] main -> main (fetch first)'))).toBe('remote-ahead');
    expect(errorKind(new Error('Saving is paused while a merge is under way'))).toBe('git-operation');
  });

  it('is known from Node’s code first, and else from the words of one', () => {
    expect(errorKind(withCode("open '/w/notes.md'", 'EACCES'))).toBe('permission');
    expect(errorKind(withCode('anything', 'ENOSPC'))).toBe('disk-full');
    expect(errorKind(new Error('ENOENT: no such file or directory, open x'))).toBe('not-found');
  });

  it('is none for a sentence of the host’s own, which is said as it is', () => {
    expect(errorKind(new Error('Give the workspace a name.'))).toBeNull();
    expect(errorBody(new Error('Give the workspace a name.'))).toEqual({ error: 'Give the workspace a name.' });
    expect(errorBody(withCode('x', 'EEXIST'))).toEqual({ error: 'x', kind: 'exists' });
  });
});
