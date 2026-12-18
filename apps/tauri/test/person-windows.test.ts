// Whose the desktop app's windows are (0479), said to the shell ready-made (person-windows.ts, 0613 §4.9): each person's
// tag as the system is told it (the fixture the iPhone app and the shell's notifications read too), their window's
// label, and the page their window loads, as people.rs made it before.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { personHub, personPage, personWindow } from '../src/person-windows.js';

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, '../../../dev/tests/fixtures/platform/apple-ids.json'), 'utf8')) as { personTag: { folder: string; tag: string }[] };

describe('a person’s window, as the shell is told it', () => {
  it('is named by the tag the system is told', () => {
    for (const c of fixture.personTag) expect(personWindow(c.folder)).toEqual({ folder: c.folder, tag: c.tag, window: `person-${c.tag}` });
    expect(personWindow('').window).toBe('person-first');
  });

  it('loads their hub’s page, told how to connect as the main window’s is', () => {
    const page = new URL(personPage('http://127.0.0.1:4100/', 't0k'));
    expect(page.origin).toBe('http://127.0.0.1:4100');
    expect(page.pathname).toBe('/');
    expect(page.searchParams.get('kuraa-shell')).toBe('1');
    expect(page.hash).toMatch(/^#kuraa-config=[A-Za-z0-9_-]+$/);
    expect(JSON.parse(Buffer.from(page.hash.slice('#kuraa-config='.length), 'base64url').toString())).toEqual({ hostUrl: 'http://127.0.0.1:4100/', token: 't0k', name: '', email: '', managesHost: true });
    expect(personHub({ url: 'http://127.0.0.1:4100', token: 't' })).toEqual({ url: 'http://127.0.0.1:4100', page: personPage('http://127.0.0.1:4100', 't') });
  });
});
