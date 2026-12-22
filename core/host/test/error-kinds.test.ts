// What kind of error an answer carries (0325): told by the host from Node's codes and from git's and libgit2's words,
// so that the page says it plainly without reading them.
import { describe, expect, it } from 'vitest';
import { RouteError } from '@kuraa-writer/feature-kit';
import { HttpError, NotAllowed } from '../src/base/errors.js';
import { errorBody, errorKind, plainLine } from '../src/error-kinds.js';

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

  it('is not read from the words of the host’s own refusals, nor a component’s: by their class (1000 K7)', () => {
    // A path that happens to say a kind's words is not of that kind.
    expect(errorKind(new NotAllowed('You may not change notes/already exists.md'))).toBeNull();
    expect(errorKind(new HttpError(409, 'notes/a.md already exists'))).toBeNull();
    expect(errorKind(new HttpError(403, 'timed out.md is a link to somewhere else. Kuraa does not follow links.'))).toBeNull();
    expect(errorKind(new RouteError('conflict', 'The index timed out.'))).toBeNull();
    // One passing on what failed beneath it is of that one's kind, by its code or by git's words.
    expect(errorKind(new HttpError(400, 'anything', withCode('x', 'ENOSPC')))).toBe('disk-full');
    expect(errorKind(new HttpError(400, 'Could not resolve host: github.com', new Error('Could not resolve host: github.com')))).toBe('remote-unreachable');
    expect(errorKind(new HttpError(403, 'You may not', new NotAllowed('You may not change notes/already exists.md')))).toBeNull();
  });

  it('is none for a sentence of the host’s own, which is said as it is', () => {
    expect(errorKind(new Error('Give the workspace a name.'))).toBeNull();
    expect(errorBody(new Error('Give the workspace a name.'))).toEqual({ error: 'Give the workspace a name.' });
    expect(errorBody(withCode('x', 'EEXIST'))).toEqual({ error: 'x', kind: 'exists' });
  });
});

describe('what a 500 says (1000 K7)', () => {
  it('names none of the host’s paths: each by its last part; its first line alone, the rest for the log', () => {
    const enoent = withCode("ENOENT: no such file or directory, open '/Users/ada/Kuraa Workspaces/Notes/.kuraa/x.json'", 'ENOENT');
    expect(errorBody(enoent)).toEqual({ error: "ENOENT: no such file or directory, open '…/x.json'", kind: 'not-found' });
    expect(plainLine(new Error('Could not write C:\\Users\\ada\\AppData\\kuraa.json: disk full'))).toBe('Could not write …/kuraa.json: disk full');
    expect(plainLine(new Error('Saving failed\nfatal: /home/ada/w/.git/index.lock: File exists\n    at x (/opt/kuraa/host.js:1:2)'))).toBe('Saving failed');
    // An address, a path in the workspace and one under the home folder are said as they are.
    expect(plainLine(new Error("unable to access 'https://github.com/a/b.git/': notes/a.md, ~/.kuraa/x"))).toBe("unable to access 'https://github.com/a/b.git/': notes/a.md, ~/.kuraa/x");
    expect(plainLine(new Error(''))).toMatch(/log/);
  });

  it('is said in full where sent with another status', () => {
    const e = new Error('/Users/ada/x is not a workspace\nsee more');
    expect(errorBody(e, 400).error).toBe('/Users/ada/x is not a workspace\nsee more');
    expect(errorBody(e).error).toBe('…/x is not a workspace');
  });
});
