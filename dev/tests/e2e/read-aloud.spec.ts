// Reading aloud (docs/decisions/0254-read-aloud-and-voices.md), with the browser's voices: from the ⋯ menu or ⌥⌘R,
// from the cursor; the sentence and the word being said marked as they are said; a click putting the cursor only,
// written at while it reads, ⌥-click or Read from the cursor moving the reading (0692); paused and gone on with; stopped. The browser's speech is a stand-in here (speechSynthesis
// replaced before the page loads), telling each word at a steady pace, so what is tested is the reading, not a voice.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { chapterWith, selectIn, simpleBook } from './epubs.js';
import { pagesPdf } from './pdfs.js';
import { menuOnSelection, rightClickSelection } from './shownMenu.js';
import { openComponents } from './settings.js';
import { tinyDocx } from '../../../components/format-office/test/files.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

/** A stand-in for the browser's speech: one voice; each word of an utterance told every `pace` ms, then its end. */
async function fakeSpeech(page: Page, pace = 120) {
  await page.addInitScript((pace: number) => {
    const said: string[] = [];
    let timer = 0;
    let paused = false;
    let queue: (() => void)[] = [];
    const voice = { voiceURI: 'stand-in', name: 'Stand-in', lang: 'en-US', localService: true, default: true };
    const step = () => {
      if (paused) return;
      const next = queue.shift();
      if (next) {
        next();
        timer = window.setTimeout(step, pace);
      }
    };
    const synth = {
      getVoices: () => [voice],
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      speak(u: SpeechSynthesisUtterance) {
        said.push(u.text);
        queue = [];
        for (const m of u.text.matchAll(/\S+/g)) {
          queue.push(() => u.onboundary?.({ name: 'word', charIndex: m.index, charLength: m[0].length } as unknown as SpeechSynthesisEvent));
        }
        queue.push(() => u.onend?.({} as SpeechSynthesisEvent));
        clearTimeout(timer);
        timer = window.setTimeout(step, pace);
      },
      cancel() {
        queue = [];
        clearTimeout(timer);
      },
      pause() {
        paused = true;
        clearTimeout(timer);
      },
      resume() {
        paused = false;
        timer = window.setTimeout(step, pace);
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    // Each word marked in the editor, in turn, as the reading marks it.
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
    Object.assign(window, { __said: said, __marked: marked });
  }, pace);
}

const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: string[] }).__said);
const marked = (page: Page) => page.evaluate(() => (window as unknown as { __marked: string[] }).__marked.slice());
/** What a mark covers as the page shows it now: its highlight painted (0790), else its spans. */
const markNow = (page: Page, name: 'read-aloud-word' | 'read-aloud-sentence') =>
  page.evaluate((n) => {
    const h = window.CSS?.highlights?.get(n);
    if (h) return [...h].map((r) => r.toString()).join('');
    return [...document.querySelectorAll(`.${n}`)].map((e) => e.textContent).join('');
  }, name);

test('a document read aloud: each word marked as it is said, written in while it reads, the reading moved, paused, stopped', async ({ page }) => {
  const path = `runs/read-aloud-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: '# The harbour\n\nThe tide came in over the wall. The boats rose with it, one by one.\n\n```\nnot = said\n```\n\nBy evening the quay was quiet again and the gulls had gone.\n' }),
  });
  expect(res.status).toBe(201);
  // Slow enough that the reading is still in the first paragraphs while it is written at.
  await fakeSpeech(page, 250);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');

  // From the ⋯ menu, with the cursor in the first paragraph: from there, a sentence at a time.
  const first = editor.locator('p', { hasText: 'The tide came in' });
  await first.click({ position: { x: 2, y: 4 } });
  const unread = await first.innerHTML();
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toBeVisible();
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => markNow(page, 'read-aloud-sentence')).toContain('The tide came in');
  // The marks painted over the text, not put in it (0790): the paragraph as it was, its lines broken as they were.
  expect(await first.innerHTML()).toBe(unread);
  await expect.poll(() => marked(page)).toContain('wall.');
  expect((await said(page))[0]).toBe('The tide came in over the wall.');
  // The next passage: the rest of the paragraph, its words marked in turn.
  await expect.poll(() => marked(page)).toContain('rose');
  expect((await marked(page)).slice(0, 8)).toEqual(['The', 'tide', 'came', 'in', 'over', 'the', 'wall.', 'The']);
  expect((await said(page))[1]).toBe('The boats rose with it, one by one.');

  // A click puts the cursor only (0692): the reading goes on, the page no longer follows it, and what is typed is
  // written there while it reads.
  const from = page.getByTestId('read-aloud-from-cursor');
  await expect(from).toBeHidden();
  const typedAt = (await marked(page)).length;
  await editor.locator('h1', { hasText: 'The harbour' }).click({ position: { x: 3, y: 8 } });
  await page.keyboard.press('Home');
  await page.keyboard.type('Old ');
  await expect(editor.locator('h1', { hasText: 'The harbour' })).toHaveText('Old The harbour');
  await expect(from).toBeVisible();
  await expect(page.getByTestId('read-aloud-follow')).toBeVisible();
  await expect(player).toHaveAttribute('data-state', 'playing');
  expect((await marked(page)).slice(typedAt)).not.toContain('Old');

  // Read from the cursor (after what was typed, before "The"): the reading goes to it, the editor keeping the focus.
  const saidBefore = (await said(page)).length;
  await from.click();
  await expect.poll(async () => (await said(page)).slice(saidBefore)).toContain('The harbour');
  await expect.poll(async () => (await marked(page)).slice(typedAt)).toContain('harbour');
  await expect(from).toBeHidden();
  expect(await editor.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  // ⌥-click on a word moves the reading there, the cursor staying where it was; the code block is never said.
  const before = (await marked(page)).length;
  await editor.locator('p', { hasText: 'By evening' }).click({ position: { x: 2, y: 4 }, modifiers: ['Alt'] });
  await expect.poll(async () => (await marked(page)).slice(before)).toContain('By');
  expect(await page.evaluate(() => !!document.getSelection()?.anchorNode?.parentElement?.closest('h1'))).toBe(true);
  await expect.poll(async () => (await marked(page)).slice(before)).toContain('quay');
  const last = (await said(page)).at(-1)!;
  expect(last).toBe('By evening the quay was quiet again and the gulls had gone.');
  expect((await said(page)).join(' ')).not.toContain('not = said');
  // Read from the cursor, by its key (1111): the reading moved to the heading the cursor is in.
  const jumped = (await marked(page)).length;
  await page.keyboard.press(`${MOD}+Alt+Shift+KeyR`);
  await expect.poll(async () => (await marked(page)).slice(jumped)).toContain('harbour');

  // Paused, and gone on with.
  await page.getByTestId('read-aloud-toggle').click();
  await expect(player).toHaveAttribute('data-state', 'paused');
  const now = (await marked(page)).length;
  await page.waitForTimeout(500);
  expect((await marked(page)).length).toBe(now);
  await page.getByTestId('read-aloud-toggle').click();
  await expect(player).toHaveAttribute('data-state', 'playing');

  // Stopped: the player gone, nothing marked.
  await page.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();
  await expect.poll(async () => (await markNow(page, 'read-aloud-word')) + (await markNow(page, 'read-aloud-sentence'))).toBe('');

  // ⌥⌘R starts it again from the cursor, and pauses it.
  await editor.locator('h1', { hasText: 'The harbour' }).click({ position: { x: 3, y: 8 } });
  await page.keyboard.press(`${MOD}+Alt+KeyR`);
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await said(page)).at(-1)).toBe('Old The harbour');
  await expect.poll(async () => (await marked(page)).slice(-3)).toContain('harbour');
  await page.keyboard.press(`${MOD}+Alt+KeyR`);
  await expect(player).toHaveAttribute('data-state', 'paused');
});

/**
 * A stand-in for the desktop app's shell with system voices (window.kuraaPlatform's speech, 0369): each passage
 * rendered as a quiet tone, `per` seconds a word, with a mark at each word, as the shell renders a system voice.
 */
async function fakeShell(page: Page, per = 0.2, list: { id: string; name: string; language: string; quality: string }[] = [{ id: 'stand-in', name: 'Stand-in', language: 'en-US', quality: 'premium' }]) {
  await page.addInitScript(({ per, hostUrl, token, list }: { per: number; hostUrl: string; token: string; list: { id: string; name: string; language: string; quality: string }[] }) => {
    const spoken: string[] = [];
    const rate = 16000;
    const bridge = {
      // The test's host, as the desktop app's shell gives its own.
      config: () => ({ hostUrl, token, name: 'Reader', email: 'r@example.org', managesHost: false }),
      openFolder: async () => undefined,
      join: async () => null,
      leave: async () => undefined,
      home: async () => undefined,
    };
    // Speech at the version read aloud asks (1.2), but telling the page nothing (no `on`): no player of the app's, so
    // the page plays each passage itself, as it does a host's voice in a browser.
    const platform = { report: { speech: '1.2' }, call: async (_service: string, method: string, args: string[]) => (method === 'voices' ? voices() : speak(args[0]!, args[1]!)) };
    function voices() {
      return list;
    }
    function speak(_voice: string, text: string) {
      spoken.push(text);
      const words = [...text.matchAll(/\S+/g)];
      const samples = Math.round((words.length * per + 0.1) * rate);
      let bin = '';
      for (let i = 0; i < samples; i++) {
        const v = Math.round(Math.sin((i / rate) * 2 * Math.PI * 220) * 300);
        bin += String.fromCharCode(v & 0xff, (v >> 8) & 0xff);
      }
      return { sampleRate: rate, audio: btoa(bin), marks: words.map((m, i) => ({ from: m.index, to: m.index + m[0].length, at: i * per, kind: 'word' as const })) };
    }
    Object.defineProperty(window, 'kuraa', { value: bridge, configurable: false, writable: false });
    Object.defineProperty(window, 'kuraaPlatform', { value: platform, configurable: false, writable: false });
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
    Object.assign(window, { __said: spoken, __marked: marked });
  }, { per, hostUrl: E2E.url, token: E2E.token, list });
}

test('the voices in the list (0721): your languages and the better voices, More voices…, and a voice ticked on Read aloud’s page', async ({ page }) => {
  const path = `runs/read-aloud-list-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'One sentence to read, and then a good many more words after it, read slowly.\n' }),
  });
  expect(res.status).toBe(201);
  await fakeShell(page, 0.4, [
    { id: 'ava', name: 'Ava', language: 'en-US', quality: 'premium' },
    { id: 'eddy', name: 'Eddy', language: 'en-US', quality: 'default' },
    { id: 'anna', name: 'Anna', language: 'de-DE', quality: 'enhanced' },
    { id: 'kyoko', name: 'Kyoko', language: 'ja-JP', quality: 'default' },
  ]);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  const read = async () => {
    await page.getByTestId(`file:${path}`).click();
    await page.getByTestId('editor').locator('p', { hasText: 'One sentence' }).click({ position: { x: 2, y: 4 } });
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-read-aloud').click();
    await expect(page.getByTestId('read-aloud-player')).toHaveAttribute('data-state', 'playing');
  };
  await read();
  const player = page.getByTestId('read-aloud-player');
  const voice = player.getByTestId('read-aloud-voice');
  const system = voice.getByTestId('read-aloud-voices:System').locator('option');

  // English, the browser's language, and of it the premium voice alone: the plain one beside it left out.
  await expect(system).toHaveText(['Ava · Premium · en-US']);
  await expect(voice.getByTestId('read-aloud-more-voices')).toHaveText('More voices… (3)');
  // The voice folded under its button until it is opened.
  await expect(voice).toBeHidden();
  await player.getByTestId('read-aloud-voices-button').click();
  await expect(voice).toBeVisible();
  // All of them for now, the voice read with still chosen; and back.
  await voice.selectOption({ label: 'More voices… (3)' });
  await expect(system).toHaveText(['Ava · Premium · en-US', 'Eddy · en-US', 'Anna · Enhanced · de-DE', 'Kyoko · ja-JP']);
  await expect(voice.locator('option:checked')).toHaveText('Ava · Premium · en-US');
  await voice.selectOption({ label: 'Fewer voices' });
  await expect(system).toHaveText(['Ava · Premium · en-US']);
  // The setting of which are listed, from where it is used (1009).
  await player.getByTestId('read-aloud-choose-voices').click();
  await expect(page.getByTestId('component-page:read-aloud')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
  // A phone's width: the controls one row, within it (the drawer's button at the page's top since 0994, nothing at the
  // lower left to keep clear of); the voice's row too.
  const was = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 700 });
  const controls = player.locator('.read-aloud-controls');
  const fits = async () => {
    await expect.poll(() => controls.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(60);
    await expect.poll(async () => (await player.boundingBox())!.x).toBeGreaterThanOrEqual(0);
    await expect.poll(() => player.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= 375)).toBe(true);
    await expect.poll(() => voice.evaluate((el) => el.getBoundingClientRect().right <= 375)).toBe(true);
  };
  await fits();
  // A touch screen's 44px buttons too (Chromium can say it is one).
  if (test.info().project.name === 'web') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await expect.poll(() => page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    await fits();
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
  await page.setViewportSize(was);
  await player.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();

  // On Read aloud's page: the rules, and each voice ticked where it is listed; Kyoko ticked.
  await openComponents(page);
  await page.getByTestId('open-component-read-aloud').click();
  const list = page.getByTestId('read-aloud-list');
  await expect(list.getByTestId('read-aloud-list-languages')).toBeChecked();
  await expect(list.getByTestId('read-aloud-list-better')).toBeChecked();
  const group = list.getByTestId('read-aloud-list:System');
  await expect(group.getByTestId('read-aloud-list-count')).toHaveText('1 of 4 listed');
  await group.locator('summary').click();
  await expect(group.getByTestId('read-aloud-list-voice:system:ava')).toBeChecked();
  await expect(group.getByTestId('read-aloud-list-voice:system:eddy')).not.toBeChecked();
  await group.getByTestId('read-aloud-list-voice:system:kyoko').check();
  await expect(group.getByTestId('read-aloud-list-count')).toHaveText('2 of 4 listed');
  await expect(list.getByTestId('read-aloud-list-rules')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // The player lists it now.
  await read();
  await expect(system).toHaveText(['Ava · Premium · en-US', 'Kyoko · ja-JP']);
  await expect(voice.getByTestId('read-aloud-more-voices')).toHaveText('More voices… (2)');
  await player.getByTestId('read-aloud-stop').click();
});

test('with the system’s voices (the desktop app’s): passages rendered ahead and played, each word marked at its time, ⌥-click jumping within', async ({ page }) => {
  const path = `runs/read-aloud-system-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'First there was one sentence. Then another came after it and stayed a while longer than the first.\n\nA last paragraph.\n' }),
  });
  expect(res.status).toBe(201);
  await fakeShell(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');

  await editor.locator('p', { hasText: 'First there was' }).click({ position: { x: 2, y: 4 } });
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect(player.getByTestId('read-aloud-voice')).toContainText('Stand-in · Premium');
  // The first passage, a sentence, and the next made ahead while it plays.
  await expect.poll(async () => (await said(page)).slice(0, 2)).toEqual(['First there was one sentence.', 'Then another came after it and stayed a while longer than the first.']);
  await expect.poll(() => marked(page)).toContain('sentence.');
  await expect.poll(() => marked(page)).toContain('another');
  expect((await marked(page)).slice(0, 6)).toEqual(['First', 'there', 'was', 'one', 'sentence.', 'Then']);

  // ⌥-click in the passage playing jumps within its audio: nothing rendered again.
  const before = (await said(page)).length;
  const at = (await marked(page)).length;
  await editor.locator('p', { hasText: 'First there was' }).getByText('First there was', { exact: false }).click({ position: { x: 2, y: 4 }, modifiers: ['Alt'] });
  await expect.poll(async () => (await marked(page)).slice(at)).toContain('First');
  expect((await said(page)).slice(before)).toEqual([]);

  // Faster: the same audio, played faster.
  await player.getByTestId('read-aloud-speed').selectOption('2');
  await expect.poll(() => said(page), { timeout: 15_000 }).toContain('A last paragraph.');
  await expect(player).toBeHidden({ timeout: 15_000 });
});

/**
 * A stand-in for the app's own player (0695, a Mac's or an iPhone's; speech 1.2, as the app reports it and read aloud
 * asks since 0811), which reads on in the background: handed a reading whole, it says each passage itself, a word every `per` ms, telling the page the passage begun, each
 * word and its end, as player.rs does. `window.__player` keeps what the page asked of it; `window.__lockScreen(what)`
 * pauses or goes on as the lock screen would, telling the page.
 */
async function fakeAppPlayer(page: Page, per = 120) {
  await page.addInitScript(({ per, hostUrl, token }: { per: number; hostUrl: string; token: string }) => {
    const asked: unknown[][] = [];
    const listeners = new Set<(v: unknown) => void>();
    const tell = (value: object) => listeners.forEach((fn) => fn(value));
    let reading: { id: string; passages: string[]; passage: number; word: number; timer: number | null; paused: boolean } | null = null;
    const words = (text: string) => [...text.matchAll(/\S+/g)];
    const step = () => {
      const r = reading;
      if (!r || r.paused) return;
      const ws = words(r.passages[r.passage]!);
      if (r.word === 0) tell({ reading: r.id, kind: 'passage', passage: r.passage });
      const w = ws[r.word];
      if (w) {
        tell({ reading: r.id, kind: 'word', passage: r.passage, from: w.index, to: w.index + w[0].length });
        r.word++;
      } else if (r.passage + 1 < r.passages.length) {
        r.passage++;
        r.word = 0;
      } else {
        clearInterval(r.timer!);
        reading = null;
        tell({ reading: r.id, kind: 'end' });
        return;
      }
    };
    const call = async (_service: string, method: string, args: unknown[]) => {
      asked.push([method, ...args]);
      if (method === 'voices') return [{ id: 'stand-in', name: 'Stand-in', language: 'en-US', quality: 'premium' }];
      if (method === 'read') {
        if (reading?.timer) clearInterval(reading.timer);
        const r = args[0] as { id: string; passages: string[]; passage: number; at: number };
        reading = { id: r.id, passages: r.passages, passage: r.passage, word: 0, timer: null, paused: false };
        reading.timer = setInterval(step, per) as unknown as number;
        return null;
      }
      if (method === 'control') {
        const [id, what, value] = args as [string, string, { passage: number; at: number } | null];
        if (!reading || reading.id !== id) return null;
        if (what === 'pause') reading.paused = true;
        if (what === 'resume') reading.paused = false;
        if (what === 'stop') {
          clearInterval(reading.timer!);
          reading = null;
          return null;
        }
        if (what === 'seek' && value) {
          reading.passage = value.passage;
          reading.word = words(reading.passages[value.passage]!).findIndex((w) => w.index + w[0].length > value.at);
        }
        return null;
      }
      return null;
    };
    const platform = {
      report: { speech: '1.2' },
      call,
      on: (service: string, event: string, fn: (v: unknown) => void) => {
        if (service !== 'speech' || event !== 'reading') return () => undefined;
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
    const bridge = {
      config: () => ({ hostUrl, token, name: 'Reader', email: 'r@example.org', managesHost: false }),
      openFolder: async () => undefined,
      join: async () => null,
      leave: async () => undefined,
      home: async () => undefined,
    };
    Object.defineProperty(window, 'kuraa', { value: bridge, configurable: false, writable: false });
    Object.defineProperty(window, 'kuraaPlatform', { value: platform, configurable: false, writable: false });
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
    const lockScreen = (what: 'pause' | 'play') => {
      if (!reading) return;
      reading.paused = what === 'pause';
      tell({ reading: reading.id, kind: 'state', state: what === 'pause' ? 'paused' : 'playing' });
    };
    Object.assign(window, { __player: asked, __marked: marked, __lockScreen: lockScreen });
  }, { per, hostUrl: E2E.url, token: E2E.token });
}

test('with the app’s own player (0695): the reading handed over whole, its words marked as it tells them, moved, paused from the lock screen', async ({ page }) => {
  const path = `runs/read-aloud-app-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'First there was one sentence. Then another came after it and stayed a while longer than the first.\n\nA last paragraph.\n' }),
  });
  expect(res.status).toBe(201);
  await fakeAppPlayer(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  const asked = () => page.evaluate(() => (window as unknown as { __player: unknown[][] }).__player.filter((a) => a[0] !== 'voices'));

  await editor.locator('p', { hasText: 'First there was' }).click({ position: { x: 2, y: 4 } });
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  // Handed over whole: every passage's text, the system's voice the app renders itself, the speed, a title.
  const read = (await asked()).find((a) => a[0] === 'read')![1] as { id: string; voice: string; passages: string[]; passage: number; rate: number; title: string };
  expect(read).toMatchObject({ voice: 'stand-in', passages: ['First there was one sentence.', 'Then another came after it and stayed a while longer than the first.', 'A last paragraph.'], passage: 0, rate: 1 });
  expect(read.title).toBeTruthy();
  await expect.poll(() => marked(page)).toContain('another');
  expect((await marked(page)).slice(0, 6)).toEqual(['First', 'there', 'was', 'one', 'sentence.', 'Then']);

  // ⌥-click on a word of the first passage: the app's player told to go there.
  await editor.locator('p', { hasText: 'First there was' }).getByText('First there was', { exact: false }).click({ position: { x: 2, y: 4 }, modifiers: ['Alt'] });
  await expect.poll(async () => (await asked()).filter((a) => a[0] === 'control' && a[2] === 'seek')).toEqual([['control', read.id, 'seek', { passage: 0, at: 0 }]]);
  const at = (await marked(page)).lastIndexOf('First');
  await expect.poll(async () => (await marked(page)).slice(at + 1)).toContain('there');

  // Paused on the lock screen: the player says so; its ▶ goes on, in the app.
  await page.evaluate(() => (window as unknown as { __lockScreen(w: string): void }).__lockScreen('pause'));
  await expect(player).toHaveAttribute('data-state', 'paused');
  await player.getByTestId('read-aloud-toggle').click();
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await asked()).some((a) => a[0] === 'control' && a[2] === 'resume')).toBe(true);

  // Faster: told to the app; read to its end, the player gone.
  await player.getByTestId('read-aloud-speed').selectOption('2');
  await expect.poll(async () => (await asked()).filter((a) => a[0] === 'control' && a[2] === 'rate').map((a) => a[3])).toEqual([2]);
  await expect.poll(() => marked(page), { timeout: 15_000 }).toContain('paragraph.');
  await expect(player).toBeHidden({ timeout: 15_000 });
});

test('a PDF read aloud from a passage selected: the word being said marked over it, a numeric citation left out, a click moving the reading', async ({ page }) => {
  const path = `runs/read-aloud-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([['The tide came in over the wall [12].', 'The boats rose with it, one by one.', 'By evening the quay was quiet again.']], { size: 14, width: 612 }));
  await fakeSpeech(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const layer = page.getByTestId('shown-file').locator('.textLayer').first();
  await expect(layer).toContainText('By evening the quay');

  // A passage selected: Read Aloud in its right-click menu reads from there.
  await layer.evaluate((el) => {
    const span = [...el.querySelectorAll('span')].find((s) => s.textContent!.includes('The tide came'))!;
    const r = document.createRange();
    r.setStart(span.firstChild!, 0);
    r.setEnd(span.firstChild!, 'The tide'.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r);
    span.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await menuOnSelection(page);
  await page.getByTestId('read-aloud-selection').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await said(page))[0]).toBe('The tide came in over the wall.');
  await expect(page.getByTestId('pdf-mark:read-aloud:word').first()).toBeVisible();
  await expect(page.getByTestId('pdf-mark:read-aloud:sentence').first()).toBeVisible();

  // A click on the last line's words moves the reading there.
  await layer.locator('span', { hasText: 'By evening the quay' }).click({ position: { x: 4, y: 6 } });
  await expect.poll(async () => (await said(page)).at(-1)).toBe('By evening the quay was quiet again.');

  await page.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();
  await expect(page.getByTestId('pdf-mark:read-aloud:word')).toHaveCount(0);

  // With nothing selected, from the file's ⋯ menu (1147): read from its beginning, and paused there again.
  await page.evaluate(() => window.getSelection()!.removeAllRanges());
  const before = (await said(page)).length;
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await said(page))[before]).toBe('The tide came in over the wall.');
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  await expect(player).toHaveAttribute('data-state', 'paused');
});

test('an EPUB read aloud from a passage selected: the word being said marked over it, a note left out, a click moving the reading', async ({ page }) => {
  const path = `runs/read-aloud-${Date.now().toString(36)}.epub`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(
    join(E2E.dir, path),
    simpleBook('The Harbour', [
      ['The Harbour', '<h1>The Harbour</h1><p>The tide came in over the wall<a epub:type="noteref" href="#n1">1</a>.</p><p>The boats rose with it, one by one.</p><p>By evening the quay was quiet again.</p><aside epub:type="footnote" id="n1"><p>An old wall.</p></aside>'],
    ]),
  );
  await fakeSpeech(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const view = page.getByTestId('shown-file').getByTestId('epub-file');
  await expect.poll(() => chapterWith(page, 'By evening the quay').then(Boolean), { timeout: 15_000 }).toBe(true);
  const chapter = (await chapterWith(page, 'By evening the quay'))!;

  // A passage selected: Read Aloud in its right-click menu reads from there, once the book's places are offered.
  await expect
    .poll(async () => {
      await selectIn(chapter, 'The tide');
      await rightClickSelection(page, chapter);
      return page.getByTestId('read-aloud-selection').isVisible();
    })
    .toBe(true);
  await page.getByTestId('read-aloud-selection').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await said(page))[0]).toBe('The tide came in over the wall.');
  await expect(view).toHaveAttribute('data-marked', /read-aloud:word/);
  await expect(view).toHaveAttribute('data-marked', /read-aloud:sentence/);

  // A click on the last paragraph's words moves the reading there.
  await chapter.locator('p', { hasText: 'By evening the quay' }).click({ position: { x: 4, y: 6 } });
  await expect.poll(async () => (await said(page)).at(-1)).toBe('By evening the quay was quiet again.');
  // The note is never said.
  expect((await said(page)).join(' ')).not.toContain('An old wall');

  await page.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();
  await expect(view).not.toHaveAttribute('data-marked', /read-aloud/);
});

test('a Word document read aloud from a passage selected: the word being said marked over its page, an ⌥-click moving the reading', async ({ page }) => {
  const here = await page.request.get(`${E2E.url}/api/formats/office/status`, { headers: { authorization: `Bearer ${E2E.token}` } });
  test.skip(!((await here.json()) as { here: boolean }).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const path = `runs/read-aloud-${Date.now().toString(36)}.docx`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), tinyDocx('The tide came in over the wall.', 'The boats rose with it, one by one.', 'By evening the quay was quiet again.'));
  await fakeSpeech(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const doc = page.getByTestId('shown-file').getByTestId('office-document');
  await expect(doc.locator('.format-office-tiles img').first()).toBeVisible({ timeout: 60_000 });

  // A passage selected in LibreOffice, with the keys from the document's start: Read Aloud in the right-click menu,
  // which waits for the selection to settle and its place to be known, reads from there.
  await page.keyboard.press(`${MOD}+Home`);
  for (let i = 0; i < 'The tide'.length; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect
    .poll(
      async () => {
        if (await page.getByTestId('context-menu').isVisible()) await page.keyboard.press('Escape');
        await doc.locator('.format-office-tiles img').first().click({ button: 'right', position: { x: 40, y: 40 } });
        return page.getByTestId('read-aloud-selection').isVisible();
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  await page.getByTestId('read-aloud-selection').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await said(page))[0]).toBe('The tide came in over the wall.');
  const sentence = doc.getByTestId('office-mark:read-aloud:sentence').first();
  await expect(doc.getByTestId('office-mark:read-aloud:word').first()).toBeVisible();
  await expect(sentence).toBeVisible();

  // An ⌥-click at the start of the third paragraph (lines one under another, no space between them) moves the reading
  // there: a document written in keeps a plain click for its cursor (0692).
  const box = (await sentence.boundingBox())!;
  await page.keyboard.down('Alt');
  await page.mouse.click(box.x + 2, box.y + box.height * 2.5);
  await page.keyboard.up('Alt');
  await expect.poll(async () => (await said(page)).at(-1)).toBe('By evening the quay was quiet again.');

  await page.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();
  await expect(doc.getByTestId('office-mark:read-aloud:word')).toHaveCount(0);
});

/**
 * The reader's host half stood in for (its routes: `voices`, `fetch`, `say`), as a person's own host with Kokoro
 * answers them: Kokoro not yet on this computer, then downloading, then ready with one voice; each passage said as a
 * quiet tone, `per` seconds a word, a mark at each. (The routes themselves: voices-routes.test.ts; Kokoro itself:
 * components/voice-kokoro's test, with its model.)
 */
async function fakeHostVoices(page: Page, per = 0.2) {
  const state = { phase: 'absent' as 'absent' | 'downloading' | 'ready', polls: 0, said: [] as { voice: string; text: string }[] };
  const kokoro = () => ({
    id: 'kokoro',
    label: 'Kokoro',
    description: 'Natural voices that read aloud on this computer: nothing is sent away.',
    languages: ['en-US', 'en-GB'],
    ready: state.phase === 'ready',
    unusable: null,
    download: { bytes: state.phase === 'ready' ? 0 : 199_877_870, state: state.phase, ...(state.phase === 'downloading' ? { progress: 'Downloading Kokoro: 50 MB of 200 MB' } : {}) },
  });
  await page.route('**/api/features/read-aloud/voices', async (route) => {
    // Downloading for a few asks, then there.
    if (state.phase === 'downloading' && ++state.polls > 3) state.phase = 'ready';
    const voices = state.phase === 'ready' ? [{ id: 'af_heart', name: 'Heart', language: 'en-US', quality: 'premium', source: 'kokoro' }] : [];
    await route.fulfill({ json: { sources: [kokoro()], voices } });
  });
  await page.route('**/api/features/read-aloud/fetch', async (route) => {
    // A typed route's body as it is, who asks in its header (0417 §8).
    expect(route.request().postDataJSON()).toEqual({ source: 'kokoro' });
    state.phase = 'downloading';
    await route.fulfill({ json: { ok: true } });
  });
  await page.route('**/api/features/read-aloud/say', async (route) => {
    const body = route.request().postDataJSON() as { source: string; voice: string; text: string };
    state.said.push({ voice: `${body.source}:${body.voice}`, text: body.text });
    await route.fulfill({ json: toned(body.text, per) });
  });
  return state;
}

/** A passage said as the host says it: a quiet tone, `per` seconds a word, a mark at each. */
function toned(text: string, per: number) {
  const rate = 24000;
  const words = [...text.matchAll(/\S+/g)];
  const pcm = Buffer.alloc(Math.round((words.length * per + 0.1) * rate) * 2);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 220) * 300), i * 2);
  return { sampleRate: rate, audio: pcm.toString('base64'), marks: words.map((m, i) => ({ from: m.index, to: m.index! + m[0].length, at: i * per, kind: 'word' })) };
}

test('Kokoro’s voices: offered in the player, downloaded there, then read with, each word marked at its time', async ({ page }) => {
  const path = `runs/read-aloud-kokoro-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'First there was one sentence. Then another came after it and stayed a while longer than the first.\n\nA last paragraph, read to its end.\n' }),
  });
  expect(res.status).toBe(201);
  await fakeSpeech(page);
  const host = await fakeHostVoices(page);
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');

  // Read with the browser's voice, Kokoro offered: what it is, and how much it would download.
  await editor.locator('p', { hasText: 'First there was' }).click({ position: { x: 2, y: 4 } });
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();
  const player = page.getByTestId('read-aloud-player');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect(player.getByTestId('read-aloud-voice')).toContainText('Stand-in');
  const offer = player.getByTestId('read-aloud-fetch:kokoro');
  await expect(offer).toHaveText('Kokoro voices: download (200 MB)');
  // Offered under the voice's button, marked there while folded.
  await expect(player.getByTestId('read-aloud-voices-offered')).toBeVisible();
  await player.getByTestId('read-aloud-voices-button').click();
  await expect(player.getByTestId('read-aloud-voices-offered')).toBeHidden();

  // Downloaded from there: its progress, then its voice listed and chosen, the reading going on with it.
  await offer.click();
  await expect(player.getByTestId('read-aloud-fetching:kokoro')).toHaveText('Downloading Kokoro: 50 MB of 200 MB');
  await expect(player.getByTestId('read-aloud-fetching:kokoro')).toBeHidden({ timeout: 10_000 });
  await expect(offer).toBeHidden();
  const voice = player.getByTestId('read-aloud-voice');
  await expect(voice.locator('option:checked')).toHaveText('Heart · Premium · en-US');
  await expect(voice.locator('optgroup:has(option:checked)')).toHaveAttribute('label', 'Kokoro');
  await expect.poll(() => host.said.length).toBeGreaterThan(0);
  expect(host.said[0]!.voice).toBe('kokoro:af_heart');
  await expect.poll(() => marked(page), { timeout: 10_000 }).toContain('another');
  // The next passage made ahead while one plays, and the last read to its end.
  await expect.poll(() => host.said.map((s) => s.text), { timeout: 20_000 }).toContain('A last paragraph, read to its end.');
  await expect.poll(() => marked(page), { timeout: 20_000 }).toContain('end.');
  await expect(player).toBeHidden({ timeout: 15_000 });
});

test('a cloud voice its account refuses: the player left open, another voice chosen there read with; one needing a paid plan listed so, never chosen', async ({ page }) => {
  const path = `runs/read-aloud-refused-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'One sentence to read. And another one after it.\n' }),
  });
  expect(res.status).toBe(201);
  await fakeSpeech(page);
  // ElevenLabs, as its host half lists it for a free plan with a library voice, and a voice of it that it refuses.
  const said: string[] = [];
  await page.route('**/api/features/read-aloud/voices', (route) =>
    route.fulfill({
      json: {
        sources: [{ id: 'elevenlabs', label: 'ElevenLabs', description: 'ElevenLabs’ voices.', sendsTo: 'ElevenLabs', consented: true, languages: ['en-US'], ready: true, unusable: null, download: null }],
        voices: [
          { id: 'library', name: 'Library', language: 'en-US', quality: 'premium', source: 'elevenlabs', needs: 'a paid plan' },
          { id: 'refused', name: 'Refused', language: 'en-US', quality: 'premium', source: 'elevenlabs' },
          { id: 'rachel', name: 'Rachel', language: 'en-GB', quality: 'premium', source: 'elevenlabs' },
        ],
      },
    }),
  );
  await page.route('**/api/features/read-aloud/say', async (route) => {
    const body = route.request().postDataJSON() as { voice: string; text: string };
    said.push(body.voice);
    if (body.voice !== 'rachel') return route.fulfill({ status: 402, json: { error: 'ElevenLabs says your account cannot pay for this.' } });
    await route.fulfill({ json: toned(body.text, 0.2) });
  });
  await page.goto(`/?token=${E2E.token}&name=Reader&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('editor').locator('p', { hasText: 'One sentence' }).click({ position: { x: 2, y: 4 } });
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-read-aloud').click();

  // The best voice of the document's language that may be used: not the one needing a paid plan, listed as so.
  const player = page.getByTestId('read-aloud-player');
  const voice = player.getByTestId('read-aloud-voice');
  await expect(voice.locator('option', { hasText: 'Library' })).toHaveText('Library · Premium · en-US · needs a paid plan');
  await expect.poll(() => said[0]).toBe('refused');
  expect(said).not.toContain('library');

  // Refused: the player left open, stopped, saying why over its voices (no notice lying over them).
  const failed = page.getByTestId('read-aloud-failed');
  await expect(failed).toHaveText('Not read: ElevenLabs says your account cannot pay for this. Choose another voice.');
  await expect(player).toHaveAttribute('data-state', 'stopped');
  await expect(page.getByTestId('notice')).toHaveCount(0);
  // The voices opened of themselves, to choose another.
  await expect(voice).toBeVisible();

  // Another voice chosen there: read with at once, the failure gone.
  await voice.selectOption({ label: 'Rachel · Premium · en-GB' });
  await expect.poll(() => said).toContain('rachel');
  await expect(player).toHaveAttribute('data-state', 'playing');
  await expect(failed).toBeHidden();
  await expect.poll(() => marked(page), { timeout: 10_000 }).toContain('read.');

  // Its ×: closed.
  await player.getByTestId('read-aloud-stop').click();
  await expect(player).toBeHidden();
});
