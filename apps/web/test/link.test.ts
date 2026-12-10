// A link to the web page points it at a server only where the page knows it, or the person says so (M4, 0613).
import { describe, expect, it } from 'vitest';
import { linkConnection } from '../src/link.js';

const PAGE = 'https://kuraa.example';
const knows = (...hosts: string[]) => (host: string) => hosts.includes(new URL(host).origin);

describe('a link’s host and code', () => {
  it('takes a code alone as the page’s own, and an address alone as nothing', () => {
    expect(linkConnection('', 'abc', PAGE, knows())).toEqual({ hostUrl: PAGE, token: 'abc' });
    expect(linkConnection('https://evil.example', '', PAGE, knows())).toEqual({});
    expect(linkConnection('', '', PAGE, knows())).toEqual({});
  });

  it('connects to the page’s own host, or one this browser knows, without asking', () => {
    expect(linkConnection(`${PAGE}/`, 'abc', PAGE, knows())).toEqual({ hostUrl: `${PAGE}/`, token: 'abc' });
    expect(linkConnection('http://127.0.0.1:4321', 'abc', PAGE, knows('http://127.0.0.1:4321'))).toEqual({ hostUrl: 'http://127.0.0.1:4321', token: 'abc' });
  });

  it('asks about any other host first, by its origin', () => {
    expect(linkConnection('https://evil.example/w/x', 'abc', PAGE, knows('http://127.0.0.1:4321'))).toEqual({ hostUrl: 'https://evil.example/w/x', token: 'abc', ask: 'https://evil.example' });
    // The same name at another port is another host.
    expect(linkConnection('https://kuraa.example:8443', 'abc', PAGE, knows())).toMatchObject({ ask: 'https://kuraa.example:8443' });
  });

  it('takes nothing that is not an http(s) address', () => {
    expect(linkConnection('javascript:alert(1)', 'abc', PAGE, () => true)).toEqual({});
    expect(linkConnection('not a url', 'abc', PAGE, () => true)).toEqual({});
  });
});
