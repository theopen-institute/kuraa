// Settings kept in the browser: an access code is only ever sent to the host it
// was given for, whatever a link or the address says.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings, hostOf, knownHost, nameOnlyKept } from '../src/settings.js';
import { mayAskIdentityLine } from '../src/identityLine.js';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});

const ANN = { name: 'Ann', email: 'a@x', color: '#000' };

describe('access codes, by host', () => {
  beforeEach(() => store.clear());

  it('never sends a code kept for one host to another named by a link', () => {
    saveSettings({ ...ANN, hostUrl: 'http://127.0.0.1:4321', token: 'VICTIM-SECRET' });
    // ?host=https://evil.example with no code (the review's proof).
    const s = loadSettings({ hostUrl: 'https://evil.example', token: '' });
    expect(s.hostUrl).toBe('https://evil.example');
    expect(s.token).toBe('');
    // A code alone (no address) is not taken for the host kept either.
    expect(loadSettings({ token: 'FROM-A-LINK' }).token).toBe('VICTIM-SECRET');
    expect(loadSettings().token).toBe('VICTIM-SECRET');
  });

  it('keeps a code for each host, and an override pairs its address with its code', () => {
    saveSettings({ ...ANN, hostUrl: 'http://127.0.0.1:4321', token: 'one' });
    saveSettings({ ...ANN, hostUrl: 'https://two.example/', token: 'two' });
    expect(loadSettings()).toMatchObject({ hostUrl: 'https://two.example/', token: 'two' });
    expect(loadSettings({ hostUrl: 'http://127.0.0.1:4321' }).token).toBe('one');
    expect(loadSettings({ hostUrl: 'http://127.0.0.1:4321', token: 'new' }).token).toBe('new');
    expect(JSON.parse(store.get('kuraa:settings')!)).not.toHaveProperty('token');
  });

  it('takes a code kept the old way as the kept address’s', () => {
    store.set('kuraa:settings', JSON.stringify({ ...ANN, hostUrl: 'http://127.0.0.1:4321', token: 'old' }));
    expect(loadSettings().token).toBe('old');
    expect(loadSettings({ hostUrl: 'https://evil.example' }).token).toBe('');
    saveSettings({ ...ANN, hostUrl: 'https://two.example', token: 'two' });
    expect(loadSettings({ hostUrl: 'http://127.0.0.1:4321/' }).token).toBe('old');
  });

  it('keeps the codes of the latest few hosts only', () => {
    for (let port = 5000; port < 5030; port++) saveSettings({ ...ANN, hostUrl: `http://127.0.0.1:${port}`, token: `t${port}` });
    const kept = JSON.parse(store.get('kuraa:settings')!) as { tokens: Record<string, string> };
    expect(Object.keys(kept.tokens)).toHaveLength(10);
    expect(loadSettings().token).toBe('t5029');
    expect(loadSettings({ hostUrl: 'http://127.0.0.1:5000' }).token).toBe('');
  });

  it('knows a host by its origin', () => {
    expect(hostOf('http://127.0.0.1:4321/')).toBe('http://127.0.0.1:4321');
    expect(hostOf('HTTPS://Example.org:443/w/x')).toBe('https://example.org');
  });
});

describe('hosts this browser knows (M4, 0613)', () => {
  beforeEach(() => store.clear());

  it('knows the page’s own host, the host kept, and those it keeps a code for; no other', () => {
    expect(knownHost('https://page.example/w/1', 'https://page.example')).toBe(true);
    expect(knownHost('http://127.0.0.1:4321', 'https://page.example')).toBe(false);
    saveSettings({ ...ANN, hostUrl: 'http://127.0.0.1:4321', token: 'one' });
    saveSettings({ ...ANN, hostUrl: 'https://two.example/', token: 'two' });
    expect(knownHost('http://127.0.0.1:4321/', 'https://page.example')).toBe(true);
    expect(knownHost('https://TWO.example', 'https://page.example')).toBe(true);
    expect(knownHost('https://evil.example', 'https://page.example')).toBe(false);
  });

  it('asks for a server account’s passkey only for the page’s own host', () => {
    expect(mayAskIdentityLine('https://page.example/w/abc', 'https://page.example')).toBe(true);
    expect(mayAskIdentityLine('https://evil.example', 'https://page.example')).toBe(false);
    expect(mayAskIdentityLine('http://127.0.0.1:4322', 'http://127.0.0.1:4321')).toBe(false);
    // A page with no origin of its own (opened from a file) asks no host.
    expect(mayAskIdentityLine('http://127.0.0.1:4321', 'null')).toBe(false);
    expect(mayAskIdentityLine('http://127.0.0.1:4321', null)).toBe(false);
  });
});

describe('a name kept in this browser alone (0637)', () => {
  beforeEach(() => store.clear());

  it('tells a name only kept here from one given for the page now', () => {
    // Nothing kept: a name given by a link or the app (git's) is given, and none is no name at all.
    expect(nameOnlyKept(loadSettings({}, { name: 'Ada' }), {}, { name: 'Ada' })).toBe(false);
    expect(nameOnlyKept(loadSettings())).toBe(false);
    // Kept, and nothing given for the page: only kept (someone new's left-over name, in the welcome they left).
    saveSettings({ ...ANN, hostUrl: 'http://127.0.0.1:4321', token: 'one' });
    expect(nameOnlyKept(loadSettings())).toBe(true);
    // The same name given now as well (the app's, git's), or a link's: given.
    expect(nameOnlyKept(loadSettings({}, { name: 'Ann' }), {}, { name: 'Ann' })).toBe(false);
    expect(nameOnlyKept(loadSettings({ name: 'Bo' }), { name: 'Bo' })).toBe(false);
    // Another given as a default: the kept one wins, and was given by no one now.
    expect(nameOnlyKept(loadSettings({}, { name: 'Bo' }), {}, { name: 'Bo' })).toBe(true);
  });
});
