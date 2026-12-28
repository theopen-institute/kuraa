// Copy recovery key (hostPerson.ts): the write begun within the press, as the system asks that it is you before the host
// gives the key and a browser refuses a write begun long after; what went wrong said as it is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type HostApi } from '../src/api.js';
import { hostPerson } from '../src/hostPerson.js';
import { S } from '../src/strings.js';

const LINE = 'kuraa-recovery:abc';
let board: string | null;
/** Whether the browser lets the page write now. */
let allowed: boolean;

class Item {
  constructor(readonly data: Record<string, Promise<Blob>>) {}
}

beforeEach(() => {
  board = null;
  allowed = true;
  const refused = () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
  vi.stubGlobal('ClipboardItem', Item);
  vi.stubGlobal('navigator', {
    clipboard: {
      // Judged as the write begins, as a browser does; its text may come later.
      write: ([item]: Item[]) => (allowed ? item!.data['text/plain']!.then((b) => b.text()).then((t) => void (board = t)) : refused()),
      writeText: (t: string) => (allowed ? Promise.resolve(void (board = t)) : refused()),
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function shell(recoveryLine: () => Promise<string>, more: object = {}) {
  return (await hostPerson({ person: async () => ({ identity: null }), recoveryLine, ...more } as unknown as HostApi))!;
}

describe('Copy recovery key', () => {
  it('copies a key given long after the press', async () => {
    let give!: (line: string) => void;
    const person = await shell(() => new Promise((r) => (give = r)));
    const copying = person.copyRecovery();
    allowed = false;
    give(LINE);
    expect(await copying).toBeNull();
    expect(board).toBe(LINE);
  });

  it('refused by the browser, asks for one more press, which copies without asking the host again', async () => {
    const asked = vi.fn(async () => LINE);
    const person = await shell(asked);
    allowed = false;
    expect(await person.copyRecovery()).toBe(S.person.copyAgain);
    allowed = true;
    expect(await person.copyRecovery()).toBeNull();
    expect(board).toBe(LINE);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('keeps an uncopied key a minute only, and not past a recovery or its being saved', async () => {
    vi.useFakeTimers();
    const asked = vi.fn(async () => LINE);
    const person = await shell(asked, { recover: async () => undefined, recoverySaved: async () => undefined });
    allowed = false;
    await person.copyRecovery();
    vi.advanceTimersByTime(61_000);
    await person.copyRecovery();
    expect(asked).toHaveBeenCalledTimes(2);
    await person.recover(LINE, []);
    await person.copyRecovery();
    expect(asked).toHaveBeenCalledTimes(3);
    await person.recoverySaved();
    await person.copyRecovery();
    expect(asked).toHaveBeenCalledTimes(4);
  });

  it('says why the host gave none', async () => {
    const declined = await shell(() => Promise.reject(new ApiError(403, 'x', { kind: 'not-confirmed' })));
    expect(await declined.copyRecovery()).toBe(S.errors.notConfirmed);
    const gone = await shell(() => Promise.reject(new Error('Your recovery key is not on this computer')));
    expect(await gone.copyRecovery()).toBe('Your recovery key is not on this computer');
    expect(board).toBeNull();
  });
});
