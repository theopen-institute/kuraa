// The desktop app's policy for its own pages (0792 F7): the starting page, the launcher, the closing and updates
// windows, and the iPhone's starting page, which Tauri serves itself (tauri://), with the policy in tauri.conf.json as a
// header (each inline script let in by its hash, which Tauri adds as it builds). At least as strict as the web client's
// (apps/web/index.html), which the hub's page carries, whatever the app's own pages are. The hub's page is not Tauri's:
// served by the hub over http://127.0.0.1, it carries its own policy, and this one never reaches it.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(APP, '..', '..');
const conf = JSON.parse(readFileSync(join(APP, 'src-tauri', 'tauri.conf.json'), 'utf8')) as {
  app: { security: { csp: Record<string, string> | string | null; dangerousDisableAssetCspModification?: boolean | string[] } };
};
const ios = JSON.parse(readFileSync(join(APP, 'src-tauri', 'tauri.ios.conf.json'), 'utf8')) as { app?: { security?: unknown } };

type Policy = Map<string, string[]>;
const policy = (text: string): Policy =>
  new Map(text.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([name, ...sources]) => [name!, sources]));
const sourcesFor = (p: Policy, directive: string) => p.get(directive) ?? p.get('default-src') ?? ['*'];

const web = policy(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(readFileSync(join(ROOT, 'apps', 'web', 'index.html'), 'utf8'))![1]!);
const csp = conf.app.security.csp;
const app: Policy = typeof csp === 'string' ? policy(csp) : new Map(Object.entries(csp ?? {}).map(([k, v]) => [k, v.split(/\s+/)]));
/** What only Tauri's webview has: its IPC's scheme (macOS, Linux) and its address (Windows). */
const TAURI_OWN = ['ipc:', 'http://ipc.localhost'];

const pages = [join(APP, 'pages'), join(APP, 'ios', 'pages')].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => join(dir, f)));

describe('the desktop app’s policy', () => {
  it('is set, for the iPhone app too', () => {
    expect(csp).not.toBeNull();
    expect(app.size).toBeGreaterThan(0);
    // tauri.ios.conf.json is laid over tauri.conf.json: it must not take the policy away.
    expect(ios.app?.security).toBeUndefined();
  });

  it('allows nothing the web client’s does not, but Tauri’s own IPC', () => {
    for (const directive of new Set([...web.keys(), ...app.keys()])) {
      const ours = sourcesFor(app, directive);
      if (ours.includes("'none'")) continue;
      const theirs = sourcesFor(web, directive);
      for (const s of ours) expect(theirs.includes(s) || TAURI_OWN.includes(s), `${directive} ${s}`).toBe(true);
    }
    for (const directive of ['object-src', 'base-uri', 'form-action']) expect(app.get(directive)).toEqual(["'none'"]);
    expect(app.get('script-src')).toEqual(["'self'"]);
  });

  it('lets in the pages’ inline scripts by their hashes, and leaves the styles the bridge puts in alone', () => {
    // Tauri adds a hash (and a nonce) for each inline script to script-src; for styles it would add a nonce too, which
    // turns 'unsafe-inline' off, and the bridge's own <style> (bridge.ts, a Mac's window strip) would be refused.
    const kept = conf.app.security.dangerousDisableAssetCspModification;
    expect(kept).toEqual(['style-src']);
    expect(app.get('style-src')).toContain("'unsafe-inline'");
  });

  it('is enough for each of the app’s own pages: nothing loaded from elsewhere, no handler, no address that runs', () => {
    expect(pages.length).toBeGreaterThan(4);
    for (const file of pages) {
      const html = readFileSync(file, 'utf8');
      expect(html, file).not.toMatch(/<script[^>]*\ssrc=/i);
      expect(html, file).not.toMatch(/<(img|link|iframe|object|embed|base|form)\b/i);
      expect(html, file).not.toMatch(/\son[a-z]+\s*=/i);
      expect(html, file).not.toMatch(/javascript:|url\(/i);
    }
  });
});
