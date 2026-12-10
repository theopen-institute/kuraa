// Signed texts (0339, 0361): fields joined by NUL, lists by commas, and never a field or item that holds one.
import { describe, expect, it } from 'vitest';
import { eventBody, signedList, signedText, vouchText } from '../src/index.js';
import { boxText, revokeKeyText, yoursAskText } from '../src/signed.js';

describe('signed texts', () => {
  it('are their fields joined by NUL, and lists by commas, as they always were', () => {
    expect(signedText('kuraa-next', 'ab', 3)).toBe('kuraa-next\0ab\x003');
    expect(signedText('perm', 'notes/', signedList(['a', 'b']), '-')).toBe('perm\0notes/\0a,b\0-');
    expect(signedList([])).toBe('');
    expect(vouchText('k', 'p', 'Ada | Lima, 100%')).toBe('kuraa-vouch\0k\0p\0Ada | Lima, 100%');
  });

  // 0613 2D: built where they were before, by hand, on both sides (the host's records.ts and settingsKeys.ts, the
  // browser's identity.ts and browserBox.ts, yoursAsk.ts), now here once: byte for byte as they were, so that a device of
  // a release before verifies them.
  it('moved into the kernel, are byte for byte as they were built before', () => {
    const key = 'ab'.repeat(32);
    expect(revokeKeyText(key)).toBe(`kuraa-revoke-key\0${key}`);
    expect(boxText(key)).toBe(`kuraa-box\0${key}`);
    const at = 1_765_400_000_123;
    const nonce = '0f'.repeat(16);
    expect(yoursAskText(key, 'list', '', at, nonce)).toBe(['kuraa-yours-ask', key, 'list', '', String(at), nonce].join('\0'));
    expect(yoursAskText(key, 'entry', 'cd'.repeat(16), at, nonce)).toBe(`kuraa-yours-ask\0${key}\0entry\0${'cd'.repeat(16)}\0${at}\0${nonce}`);
  });

  it('are never made of a field that holds a NUL, or a list item that holds a comma: such a text could be read two ways', () => {
    expect(() => signedText('kuraa-record', 'a\0b')).toThrow('NUL');
    expect(() => signedList(['a', 'b,c'])).toThrow('comma');
    expect(() => signedList(['a\0'])).toThrow('NUL');
    expect(() => vouchText('k', 'p', 'Ada\0p2')).toThrow('NUL');
    expect(() => eventBody({ v: 1, t: 'rot', id: 'i', seq: 1, prior: 'p', key: 'k', next: 'n', keep: ['a,b'], at: 0 })).toThrow('comma');
  });
});
