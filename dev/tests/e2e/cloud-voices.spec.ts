// Cloud voices (docs/decisions/0254-read-aloud-and-voices.md, step 4; a provider of read aloud's since 0427 §4): a
// service's key added on its feature's page in Settings › Components (refused in its words, then kept, never
// shown again), its voices then offered by the reader, and the workspace's text sent to it only once the person says
// yes there, with what the service says it does with it. The service is one of the tests' own, in a provider feature
// of the tests' own made as Cloud voices is (cloudFeature: the same generic layer every service goes through, chunks,
// timings to marks, audio), on a host that is its person's own; it answers with a quiet tone and the words it heard
// (no offsets), as some services do.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { cloudFeature, defineProvider } from '../../../components/voice-cloud/src/index.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openComponents } from './settings.js';

let host: RunningHost;
const sent: { text: string; before: string }[] = [];

const acme = defineProvider({
  id: 'acme',
  label: 'Acme Voices',
  description: 'Voices of the tests’ own.',
  privacy: 'Acme Voices keeps what it is sent for thirty days.',
  key: { label: 'API key', placeholder: 'ak_…', help: 'Make one at acme.example.' },
  hosts: ['acme.example'],
  maxChars: 400,
  async account(_h, key) {
    if (key !== 'ak_good') throw new Error('Acme Voices did not accept your key.');
    return 'Free plan';
  },
  voices: async () => [{ id: 'nova', name: 'Nova', language: 'en-US', quality: 'premium' }],
  async synthesize(_h, r) {
    sent.push({ text: r.text, before: r.before });
    const words = r.text.split(/\s+/).filter(Boolean);
    const rate = 16_000;
    const pcm = new Int16Array(Math.round((words.length * 0.2 + 0.1) * rate));
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(Math.sin((i / rate) * 2 * Math.PI * 220) * 300);
    return { audio: { format: 'pcm16', sampleRate: rate, bytes: new Uint8Array(pcm.buffer) }, timing: { kind: 'words', words: words.map((w, i) => ({ text: w, at: i * 0.2 })) } };
  },
});

/** The provider feature, a person's, its key `features.test-cloud-voices/acme`. */
const FEATURE = cloudFeature('test-cloud-voices', [acme]);
const MANIFEST = { id: 'test-cloud-voices', label: 'Test cloud voices', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-cloud-voices'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'read-aloud.voices': '1.0' } };
const KEY_NAME = 'features.test-cloud-voices/acme';

test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-cloud-voices-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test Host');
  git('config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'paper.md'), '# Paper\n\nFirst there was one sentence. Then another came after it.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  process.env.KURAA_CACHE = mkdtempSync(join(tmpdir(), 'kuraa-e2e-voices-kept-'));
  host = await startHost({
    dir,
    managePerson: true,
    features: [...standardFeatures, FEATURE], manifests: [...standardManifests, MANIFEST],
    run: { engines: [] },
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
});

test.afterAll(async () => {
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE', headers: { authorization: `Bearer ${host.token}` } }).catch(() => undefined);
  await host?.close();
});

/** The browser's own speech stood in for (one voice, each word told at once): what reads before a cloud voice is chosen. */
async function standInSpeech(page: Page) {
  await page.addInitScript(() => {
    const voice = { voiceURI: 'stand-in', name: 'Stand-in', lang: 'en-US', localService: true, default: true };
    let timer = 0;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [voice],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        speak(u: SpeechSynthesisUtterance) {
          // Its first word told at once (the reading is under way), its end a while after.
          window.setTimeout(() => u.onboundary?.({ name: 'word', charIndex: 0, charLength: (/^\S+/.exec(u.text)?.[0].length ?? 0) } as unknown as SpeechSynthesisEvent), 50);
          timer = window.setTimeout(() => u.onend?.({} as SpeechSynthesisEvent), 4000);
        },
        cancel: () => clearTimeout(timer),
        pause: () => undefined,
        resume: () => undefined,
      },
    });
    const marked: string[] = [];
    const note = (t: string | null | undefined) => {
      if (t && t !== marked.at(-1)) marked.push(t);
    };
    // Each word marked: painted, each highlight the page sets (0790); else its span.
    if (typeof HighlightRegistry !== 'undefined') {
      const set = HighlightRegistry.prototype.set;
      HighlightRegistry.prototype.set = function (this: HighlightRegistry, name: string, h: Highlight) {
        if (name === 'read-aloud-word') note([...h][0]?.toString());
        return set.call(this, name, h);
      };
    }
    new MutationObserver(() => note(document.querySelector('.read-aloud-word')?.textContent)).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], characterData: true });
    Object.assign(window, { __marked: marked });
  });
}
const marked = (page: Page) => page.evaluate(() => (window as unknown as { __marked: string[] }).__marked.slice());

test('a cloud voice: its key added under Components, then its text sent only once the person says yes for the workspace', async ({ page }) => {
  await standInSpeech(page);
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();

  // Settings › Components, on its feature's page: what the service says it does with what it is sent; a key
  // refused, then kept (the provider's own credential: read aloud never holds it).
  await openComponents(page);
  await expect(page.getByTestId(`feature-key-${KEY_NAME}`)).toContainText('Not added yet.');
  await page.getByTestId('open-component-test-cloud-voices').click();
  const sub = page.getByTestId(`credential:${KEY_NAME}`);
  await expect(sub.getByTestId('credential-reach')).toContainText('Acme Voices keeps what it is sent for thirty days.');
  await sub.getByTestId('credential-secret').fill('ak_bad');
  await sub.getByTestId('credential-keep').click();
  await expect(sub).toContainText('Acme Voices did not accept your key.');
  await sub.getByTestId('credential-secret').fill('ak_good');
  await sub.getByTestId('credential-keep').click();
  await expect(sub.getByTestId('credential-account')).toHaveText('Added: Free plan.');
  await expect(page.getByTestId('settings-window')).not.toContainText('ak_good');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // Read: the browser's voice first, never the cloud's unasked.
  await page.getByTestId('file:paper.md').click();
  await page.getByTestId('editor').locator('p', { hasText: 'First there was' }).click({ position: { x: 2, y: 4 } });
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  const voice = player.getByTestId('read-aloud-voice');
  await expect(voice.locator('option:checked')).toHaveText('Stand-in · en-US');
  expect(sent).toEqual([]);

  // Chosen: asked first, with what the service says it does; nothing sent until the answer is yes.
  // Listed under its provider, beside the browser's.
  await expect(voice.getByTestId('read-aloud-voices:Acme Voices').locator('option')).toHaveText(['Nova · Premium · en-US · sends to Acme Voices']);
  await expect(voice.getByTestId('read-aloud-voices:Browser').locator('option')).toContainText(['Stand-in · en-US']);
  await player.getByTestId('read-aloud-voices-button').click();
  await voice.selectOption({ label: 'Nova · Premium · en-US · sends to Acme Voices' });
  const ask = page.getByTestId('read-aloud-ask');
  await expect(ask).toContainText('Send this workspace’s text to Acme Voices?');
  await expect(ask.getByTestId('read-aloud-ask-privacy')).toHaveText('Acme Voices keeps what it is sent for thirty days.');
  expect(sent).toEqual([]);
  await ask.getByTestId('read-aloud-ask-yes').click();
  await expect(ask).toBeHidden();
  await expect(voice.locator('option:checked')).toHaveText('Nova · Premium · en-US');
  await expect(voice).toHaveAttribute('title', 'Nova · Acme Voices');
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await expect.poll(() => marked(page), { timeout: 10_000 }).toContain('another');
  // The text around a passage goes with it, so the voice keeps its tone across passages.
  await expect.poll(() => sent.some((s) => s.before.includes('First there was one sentence.'))).toBe(true);
  // Read to its end with it.
  await expect(player).toBeHidden({ timeout: 15_000 });
});
