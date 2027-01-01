// A page left open while its host was updated (1158): told by the name of the app's script in the page the host gives now.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newerPage } from '../src/newerPage.js';

const html = (name: string) => `<!doctype html><head><script type="importmap">{}</script><script type="module" crossorigin src="./assets/${name}"></script></head>`;

describe('a newer page than this one', () => {
  afterEach(() => vi.unstubAllGlobals());
  const at = (mine: string | null, given: () => Promise<unknown>) => {
    vi.stubGlobal('location', { origin: 'https://kuraa.example.org', href: 'https://kuraa.example.org/' });
    vi.stubGlobal('document', { baseURI: 'https://kuraa.example.org/', querySelector: () => (mine ? { getAttribute: () => `./assets/${mine}` } : null) });
    vi.stubGlobal('fetch', vi.fn(given));
  };
  const page = (name: string) => () => Promise.resolve({ ok: true, text: () => Promise.resolve(html(name)) });
  const here = 'https://kuraa.example.org';

  it('is one whose script has another name', async () => {
    at('main-a.js', page('main-b.js'));
    expect(await newerPage(here)).toBe(true);
    at('main-a.js', page('main-a.js'));
    expect(await newerPage(here)).toBe(false);
  });
  it('is not said where it can’t be told: no script here, another page given, no answer, or a host elsewhere', async () => {
    at(null, page('main-b.js'));
    expect(await newerPage(here)).toBe(false);
    at('main-a.js', () => Promise.resolve({ ok: true, text: () => Promise.resolve('<h1>Sign in</h1>') }));
    expect(await newerPage(here)).toBe(false);
    at('main-a.js', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await newerPage(here)).toBe(false);
    at('main-a.js', page('main-b.js'));
    expect(await newerPage('https://other.example.org')).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
