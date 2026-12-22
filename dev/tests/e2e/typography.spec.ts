// Typography for writing (docs/decisions/0274-typography-for-writing.md), step 2: a document's column holds about 66
// (0558) characters of the face it is drawn in, in each face the theme editor offers, at a theme's smallest and largest text;
// its headings are in the face of its text. On a real document of some 7,400 words (fixtures/long-document.md: decisions
// 0269 and 0254 as they were written, with their lists, quotes, links and code), never filler text.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUNDLED_FACES } from '../../../contracts/theme-kit/src/index.js';
import { E2E, KEYS } from './env.js';
import { openComponents, openSettings } from './settings.js';

const LONG = readFileSync(new URL('./fixtures/long-document.md', import.meta.url), 'utf8');

test.use({ viewport: { width: 1600, height: 1000 } });

/**
 * How many characters each full line of the document's paragraphs holds (a paragraph's last line left out, as it
 * ends where its text does): each character's line found by where it is drawn.
 */
const lineLengths = (page: Page) => page.evaluate(() => {
  const counts: number[] = [];
  const paragraphs = [...document.querySelectorAll('.editor-prose > p')].filter((p) => (p.textContent ?? '').length > 300).slice(0, 12);
  for (const p of paragraphs) {
    const lines: number[] = [];
    let top: number | null = null;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (let i = 0; i < text.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (!r.height) continue;
        if (top === null || r.top > top + r.height / 2) {
          // A space where a line breaks hangs at its end, never begins the next (ProseMirror's break-spaces did, where a
          // line filled the column exactly: often in a monospaced face).
          if (/\s/.test(text[i]!)) return [-1];
          lines.push(0);
          top = r.top;
        }
        lines[lines.length - 1]! += 1;
      }
    }
    counts.push(...lines.slice(0, -1));
  }
  return counts;
});

/**
 * A theme of one's own with these fonts shown (a document's fonts are its theme's, 0302), as the theme editor keeps
 * one: written where the page keeps the theme chosen, the page opened again, and the document with it.
 */
async function showFonts(page: Page, path: string, fonts: Record<string, string>): Promise<void> {
  await page.evaluate((f) => localStorage.setItem('kuraa:theme', JSON.stringify({ from: 'own', id: 'fonts', theme: { label: 'Fonts', fonts: f } })), fonts);
  await page.reload();
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
}

const stackOf = (id: string) => BUNDLED_FACES.find((f) => f.id === id)!.stack;
/** The system's serif, which a theme may name too. */
const SYSTEM_SERIF = "'Iowan Old Style', 'Palatino Linotype', Georgia, serif";

test('a document’s column (0274): about 66 characters in each face (0558), at the smallest and largest text; headings in Kuraa Default’s title face (0567)', async ({ page }) => {
  // Every bundled face measured at two sizes, more faces since 0561: 15 s here, past the minute on a busy runner.
  test.slow();
  const path = `runs/typography-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: LONG }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await expect(page.locator('.editor-prose > p').nth(20)).toBeVisible();

  // Headings in Kuraa Default's title face, Literata, the text in Recursive (0567), a step above it (0558: a second
  // level 1.25 times it, a third its size).
  const fonts = await page.evaluate(() => {
    const family = (sel: string) => getComputedStyle(document.querySelector(sel)!).fontFamily;
    const size = (sel: string) => parseFloat(getComputedStyle(document.querySelector(sel)!).fontSize);
    return { text: family('.editor-prose > p'), heading: family('.editor-prose > h2'), ratio: size('.editor-prose > h2') / size('.editor-prose > p'), third: size('.editor-prose > h3') / size('.editor-prose > p') };
  });
  expect(fonts.heading.replace(/["']/g, '')).toMatch(/^Kuraa Face Literata, /);
  expect(fonts.text.replace(/["']/g, '')).toMatch(/^Kuraa Face Recursive, /);
  expect(fonts.ratio).toBeCloseTo(1.25, 2);
  expect(fonts.third).toBeCloseTo(1, 2);

  // Each face Kuraa bundles (step 8's too), and the system's serif.
  for (const face of [...BUNDLED_FACES.map((f) => f.id), 'system']) {
    await showFonts(page, path, { serif: face === 'system' ? SYSTEM_SERIF : stackOf(face) });
    await expect(page.locator('.editor-prose > p').nth(20)).toBeVisible();
    for (const px of [13, 28]) {
      await page.evaluate((n) => document.documentElement.style.setProperty('--doc-text', `calc(${n}rem / 16)`), px);
      await page.evaluate(() => document.fonts.ready);
      // The column holds about 66 characters: a full line, broken where a word would not fit, a few fewer. So its
      // fuller lines (the 90th percentile) hold 58 to 70, and none more than 77: a fully proportional face fits more of a
      // text's narrow letters (the system's serif, 69 and 73 at 13px, its average measured on other prose); most hold
      // fewer, as lines break between
      // words, and as this document's code is set apart. The face measured once it has loaded: the column settles.
      const p90 = (counts: number[]) => [...counts].sort((a, b) => a - b)[Math.floor(counts.length * 0.9)]!;
      await expect.poll(async () => p90(await lineLengths(page)), { message: `${face} at ${px}px` }).toBeGreaterThanOrEqual(58);
      const counts = await lineLengths(page);
      expect(counts, `${face} at ${px}px: a line begins with a space`).not.toContain(-1);
      expect(counts.length, `${face} at ${px}px`).toBeGreaterThan(20);
      expect(p90(counts), `${face} at ${px}px`).toBeLessThanOrEqual(70);
      // The longest a line or two more on Linux, which lays a face out a little narrower than it measures (Plex Serif
      // at 28px held 76 there).
      expect(Math.max(...counts), `${face} at ${px}px`).toBeLessThanOrEqual(77);
    }
  }
});

/** A document written to the workspace, then opened: its path. */
async function openDocument(page: Page, name: string, content: string): Promise<string> {
  const path = `runs/${name}-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  return path;
}

const GERMAN = 'Die Flut kam langsam über die Hafenmauer, und die Boote hoben sich mit ihr, eines nach dem anderen, bis der Abend kam und die Lichter am Ufer angingen.';
const FRENCH = 'La marée montait lentement par-dessus le mur du port, et les bateaux se soulevaient avec elle, un à un, jusqu’au soir, quand les lumières s’allumaient.';
const ARABIC = 'ارتفع المد ببطء فوق جدار الميناء، وارتفعت القوارب معه واحدا تلو الآخر حتى حل المساء.';
const ENGLISH = 'The tide came in slowly over the harbour wall, and the boats rose with it, one after another, until the evening came.';

/** The editor's language, direction and hyphenation, as the page has them. */
const editorLanguage = (page: Page) => page.getByTestId('editor').evaluate((e) => {
  const style = getComputedStyle(e) as CSSStyleDeclaration & { webkitHyphens?: string };
  return { lang: e.getAttribute('lang'), dir: style.direction, hyphens: style.hyphens || style.webkitHyphens };
});
/** A paragraph's direction, as drawn. */
const direction = (page: Page, text: string) => page.getByTestId('editor').locator('p', { hasText: text }).evaluate((p) => getComputedStyle(p).direction);

test('a document’s language (0274, step 3): its header’s, else its words’; not hyphenated on screen (0450); each paragraph its own direction', async ({ page }) => {
  // Declared in its header, whatever its words; not hyphenated on screen (0450), in any language.
  await openDocument(page, 'lang-declared', `---\ntitle: Gezeiten\nlang: de\n---\n\n${GERMAN}\n`);
  await expect.poll(() => editorLanguage(page)).toEqual({ lang: 'de', dir: 'ltr', hyphens: 'manual' });

  // None declared: told from its words.
  await openDocument(page, 'lang-told', `---\ntitle: Marées\n---\n\n${FRENCH}\n\n${FRENCH}\n`);
  await expect.poll(async () => (await editorLanguage(page)).lang).toBe('fr');

  // Arabic, declared: the editor right to left; a paragraph in English within it left to right, its own way.
  await openDocument(page, 'lang-rtl', `---\ntitle: المد\nlang: ar\n---\n\n${ARABIC}\n\n${ENGLISH}\n`);
  await expect.poll(async () => (await editorLanguage(page)).dir).toBe('rtl');
  expect(await direction(page, 'ارتفع المد')).toBe('rtl');
  expect(await direction(page, 'The tide came in')).toBe('ltr');

  // English, told: an Arabic paragraph in it right to left all the same.
  await openDocument(page, 'lang-mixed', `---\ntitle: Tides\n---\n\n${ENGLISH}\n\n${ENGLISH}\n\n${ARABIC}\n`);
  await expect.poll(async () => (await editorLanguage(page)).lang).toBe('en');
  expect((await editorLanguage(page)).dir).toBe('ltr');
  expect(await direction(page, 'ارتفع المد')).toBe('rtl');
});

/**
 * Where the characters `at` and `at - 1` of the `nth` paragraph are drawn (counted in its text, which a decoration does
 * not change): their tops and right edges, and the paragraph's right edge.
 */
const drawnAt = (page: Page, nth: number, at: number) => page.evaluate(([nth, at]) => {
  const p = document.querySelectorAll('.editor-prose > p')[nth]!;
  const rectOf = (k: number) => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(), seen = 0; node; seen += node.textContent!.length, node = walker.nextNode()) {
      if (k < seen + node.textContent!.length) {
        const range = document.createRange();
        range.setStart(node, k - seen);
        range.setEnd(node, k - seen + 1);
        const r = range.getBoundingClientRect();
        return { top: Math.round(r.top), right: r.right };
      }
    }
    return null;
  };
  return { before: rectOf(at - 1), char: rectOf(at), column: p.getBoundingClientRect().right };
}, [nth, at] as const);

test('a space typed at a line’s end is seen typed (0652): carried to the next line with the cursor, hung again at the next letter', async ({ page }) => {
  await openDocument(page, 'typed-spaces', LONG);
  await expect(page.locator('.editor-prose > p').nth(20)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // A line's last space that hangs past the column (0274): its paragraph, and where it is in the paragraph's text.
  const found = await page.evaluate(() => {
    const paragraphs = [...document.querySelectorAll('.editor-prose > p')];
    const seen = { lineEnds: 0, least: Infinity, width: 0 };
    for (let nth = 0; nth < paragraphs.length; nth++) {
      const p = paragraphs[nth]!;
      // Each character of the paragraph's text, in whichever text node (a link, a mark) it is.
      const chars: [Text, number][] = [];
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        for (let k = 0; k < node.length; k++) chars.push([node, k]);
      }
      const charOf = (i: number) => chars[i]![0].data[chars[i]![1]];
      const right = p.getBoundingClientRect().right;
      const range = document.createRange();
      const rect = (i: number) => { range.setStart(chars[i]![0], chars[i]![1]); range.setEnd(chars[i]![0], chars[i]![1] + 1); return range.getBoundingClientRect(); };
      // Less room left after the line's last word than a space takes (where it fits, a space is drawn the same either
      // way). A hanging space's own box is drawn cut to the column, so its width is read from one within a line.
      let width = 0;
      for (let i = 1; i < chars.length - 1; i++) {
        if (charOf(i) !== ' ' || charOf(i - 1) === ' ') continue;
        const space = rect(i);
        const nextLine = rect(i + 1).top > space.top + space.height / 2;
        if (!nextLine) { width ||= space.width; continue; }
        const left = right - rect(i - 1).right;
        seen.lineEnds++;
        seen.least = Math.min(seen.least, left);
        seen.width = width;
        if (width && left < width - 0.5) return { nth, at: i };
      }
    }
    return seen;
  });
  expect('nth' in found, `a space hanging past the column at a line’s end: ${JSON.stringify(found)}`).toBe(true);
  const { nth, at } = found as { nth: number; at: number };
  // The cursor put after its word, the space deleted: the word ends the line.
  await page.locator('.editor-prose > p').nth(nth).click();
  await page.evaluate(([nth, at]) => {
    const p = document.querySelectorAll('.editor-prose > p')[nth]!;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let rest = at + 1;
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (rest <= node.length) { getSelection()!.collapse(node, rest); return; }
      rest -= node.length;
    }
  }, [nth, at] as const);
  // The editor has the cursor there: the space before it marked.
  await expect(page.locator('.editor-typed-spaces')).toHaveCount(1);
  await page.keyboard.press('Backspace');
  // A space typed: drawn at the next line's start, inside the column, the cursor after it; the word kept on its line.
  await page.keyboard.press('Space');
  await expect.poll(async () => {
    const { before, char, column } = await drawnAt(page, nth, at);
    return char!.top > before!.top && char!.right <= column + 0.5;
  }).toBe(true);
  // Another: beside it on that line, where the cursor is seen to move on.
  await page.keyboard.press('Space');
  await expect.poll(async () => {
    const { before, char } = await drawnAt(page, nth, at + 1);
    return char!.top === before!.top && char!.right > before!.right;
  }).toBe(true);
  // Backspace takes the space before the cursor. The next letter: the space hangs at the line's end again (0274), the
  // letter begins the next line.
  await page.keyboard.press('Backspace');
  await expect.poll(() => page.locator('.editor-prose > p').nth(nth).evaluate((p, at) => p.textContent!.slice(at, at + 2), at)).not.toBe('  ');
  await page.keyboard.type('x');
  await expect.poll(async () => {
    const space = await drawnAt(page, nth, at);
    const letter = await drawnAt(page, nth, at + 1);
    return space.char!.top === space.before!.top && letter.char!.top > space.char!.top;
  }).toBe(true);
  expect(await page.locator('.editor-typed-spaces').count()).toBe(0);
});

test('smart punctuation (0274, step 4): quotation marks by the document’s language, dashes and the ellipsis, in the file as typed; Undo gives back what was typed; off in Settings › You', async ({ page }) => {
  const path = `runs/smart-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: '---\ntitle: Gezeiten\nlang: de\n---\n\nAnfang.\n' }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await expect(editor).toHaveAttribute('lang', 'de');
  const onDisk = () => readFileSync(join(E2E.dir, path), 'utf8');

  await editor.locator('p', { hasText: 'Anfang.' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Er sagte "geht\'s?" -- und ging...');
  await expect.poll(onDisk, { timeout: 10_000 }).toContain('Anfang. Er sagte „geht’s?“ – und ging…\n');

  // Undo straight after one: the mark as it was typed.
  await page.keyboard.type(' "');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(onDisk, { timeout: 10_000 }).toContain('und ging… "\n');

  // Off: typed as typed.
  await chooseSmart(page, false);
  await editor.locator('p', { hasText: 'Anfang.' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type('x" -- ...');
  await expect.poll(onDisk, { timeout: 10_000 }).toContain('und ging… "x" -- ...\n');
  await chooseSmart(page, true);
});

test('fine detail (0274, step 5): old-style figures in text, lining in headings, tables and code; punctuation hung where the engine can', async ({ page }) => {
  const opening = '“The tide came in at 10:45,” she wrote in 1888, “and by noon the harbour was full to its wall, the boats lifted one after another and the lights coming on along the shore.”';
  await openDocument(page, 'fine-detail', `---\ntitle: Tides\nlang: en\n---\n\n## The year 1888\n\n${opening}\n\n| Year | Height |\n|------|--------|\n| 1888 | 4.25 |\n\nRun \`tide 1888\` to see it.\n`);
  const editor = page.getByTestId('editor');
  await expect(editor.locator('table')).toBeVisible();

  const figures = await editor.evaluate((e) => {
    const numeric = (sel: string) => getComputedStyle(e.querySelector(sel)!).fontVariantNumeric;
    return { text: numeric('p'), heading: numeric('h2'), cell: numeric('td'), code: numeric('p code') };
  });
  expect(figures).toEqual({ text: 'oldstyle-nums', heading: 'lining-nums', cell: 'lining-nums tabular-nums', code: 'lining-nums' });

  // The opening quote before the column's edge where the engine hangs punctuation (WebKit, the desktop app on macOS);
  // at it elsewhere.
  const hung = await editor.locator('p', { hasText: 'The tide came in' }).evaluate((p) => {
    const text = p.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 1);
    const quote = range.getBoundingClientRect();
    const box = p.getBoundingClientRect();
    return { supported: CSS.supports('hanging-punctuation', 'first'), by: box.left - quote.left, width: quote.width };
  });
  // Not before a heading's first line, nor the title's (0904): "[4] 1.3.1: …" read as set too far left.
  const headings = await editor.locator('h1, h2, h3').evaluateAll((hs) => hs.map((h) => getComputedStyle(h).getPropertyValue('hanging-punctuation')));
  if (hung.supported) {
    expect(hung.by).toBeGreaterThan(hung.width * 0.8);
    expect(headings.length).toBeGreaterThan(0);
    for (const h of headings) expect(h).not.toContain('first');
  } else {
    expect(Math.abs(hung.by)).toBeLessThan(0.5);
  }
});

test('the Source view’s markup (0274, step 6): the rich view’s face and column, Markdown dimmed, line markers hung in the margin', async ({ page }) => {
  await openDocument(page, 'source-markup', `---\ntitle: Tides\nlang: en\n---\n\n## The year 1888\n\nThe tide came in **slowly** over the harbour wall, and the boats rose with it, one after another, until the evening came and the lights along the shore came on, one by one.\n\n- First item\n- Second item\n\n> A quotation.\n`);
  const columnOf = (sel: string) => page.locator(sel).evaluate((e) => {
    const style = getComputedStyle(e);
    return { width: e.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), font: style.fontFamily };
  });
  await expect(page.locator('.editor-prose > p').first()).toBeVisible();
  const rich = await columnOf('.editor-mount');
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-source').click();
  const source = page.getByTestId('source-editor');
  await expect(source).toContainText('## The year 1888');

  // The document's face, and its column within a few characters.
  const shown = await columnOf('.editor-source .cm-content');
  expect(shown.font).toContain('Kuraa Face Recursive');
  expect(Math.abs(shown.width - rich.width)).toBeLessThan(40);

  // Markdown's own characters dimmed: the muted colour, not the text's.
  const colours = await source.evaluate((e) => {
    const strongMark = [...e.querySelectorAll('.format-pandoc-tok-mark')].find((m) => m.textContent === '**')!;
    return { mark: getComputedStyle(strongMark).color, text: getComputedStyle(e).color };
  });
  expect(colours.mark).not.toBe(colours.text);

  // A heading's #s, a list's - and a quotation's > hung: each ends at the edge where its line's text begins.
  const hung = await source.evaluate((e) => [...e.querySelectorAll('.cm-line')].flatMap((line) => {
    const marker = line.querySelector('.format-pandoc-hung');
    if (!marker) return [];
    const edge = line.getBoundingClientRect().left + parseFloat(getComputedStyle(line).paddingLeft);
    return [{ marker: marker.textContent, right: marker.getBoundingClientRect().right - edge, left: marker.getBoundingClientRect().left - edge }];
  }));
  expect(hung.map((h) => h.marker)).toEqual(['## ', '- ', '- ', '> ']);
  for (const h of hung) {
    expect(Math.abs(h.right), h.marker!).toBeLessThan(1);
    expect(h.left, h.marker!).toBeLessThan(-4);
  }

  // Still text: typed before a marker, the heading is a paragraph, its marker no longer hung.
  await source.locator('.cm-line', { hasText: 'The year 1888' }).click();
  await page.keyboard.press('Home');
  await page.keyboard.type('X');
  await expect(source.locator('.cm-line', { hasText: 'The year 1888' })).toHaveText('X## The year 1888');
  await expect(source.locator('.format-pandoc-hung')).toHaveCount(3);
});

test('Markdown’s marks shown (0274, step 7): a theme’s choice, drawn by the page’s CSS around what they make; still the same text', async ({ page }) => {
  await openDocument(page, 'marks', `---\ntitle: Tides\nlang: en\n---\n\n## The year 1888\n\nThe tide came in **slowly**, *one after another*; see [the almanac](https://example.org/almanac) or run \`tide\`.\n\n> A quotation.\n`);
  const prose = page.getByTestId('editor');
  await expect(prose.locator('strong')).toHaveText('slowly');
  // A mark as the page draws it, else none.
  const mark = (sel: string, which: '::before' | '::after') => prose.locator(sel).first().evaluate((e, w) => getComputedStyle(e, w).content, which);
  expect(await mark('strong', '::before')).toBe('none');

  // A theme of one's own with the marks shown: shown as soon as ticked, in the editor.
  await openSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
  const editor = page.getByTestId('theme-editor');
  await editor.getByTestId('theme-editor-name').fill('Marked');
  await editor.getByTestId('theme-editor-marks-shown').check();
  await expect(page.locator('html')).toHaveAttribute('data-doc-marks', 'shown');
  await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
  await page.getByTestId('theme-window-done').click();
  await expect(editor).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);

  // Each mark around what it makes; a link's address after it; the title (the header's) unmarked.
  expect(await mark('strong', '::before')).toContain('**');
  expect(await mark('strong', '::after')).toContain('**');
  expect(await mark('em', '::before')).toContain('*');
  expect(await mark('code', '::after')).toContain('`');
  expect(await mark('a', '::before')).toContain('[');
  expect(await mark('a', '::after')).toContain('https://example.org/almanac');
  expect(await mark('h2', '::before')).toContain('##');
  expect(await mark('.editor-title', '::before')).toBe('none');

  // A heading's #s hung in the margin: its text begins at the column's edge.
  const hung = await prose.locator('h2').evaluate((h) => {
    const text = document.createRange();
    text.selectNodeContents(h);
    return { text: text.getBoundingClientRect().left, edge: h.getBoundingClientRect().left, position: getComputedStyle(h, '::before').position };
  });
  expect(hung.position).toBe('absolute');
  expect(Math.abs(hung.text - hung.edge)).toBeLessThan(1);

  // Drawn, not text: the document's text is as it was, and typing goes on in it.
  await expect(prose.locator('strong')).toHaveText('slowly');
  // (On its last line: it wraps, and the key goes to a line's end.)
  await prose.locator('p code').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' More.');
  await expect(prose.locator('p', { hasText: 'The tide came in' })).toHaveText('The tide came in slowly, one after another; see the almanac or run tide. More.');
});

test('a title font (0274, step 8): a document’s title and headings in a face of their own, the theme’s; Kuraa Default’s Literata, or the text’s where the theme names one for it and none for them (0567)', async ({ page }) => {
  const path = await openDocument(page, 'title-font', `---\ntitle: Tides\n---\n\n## The year 1888\n\n${ENGLISH}\n`);
  const prose = page.getByTestId('editor');
  await expect(prose.locator('h2')).toHaveText('The year 1888');
  const fonts = () => prose.evaluate((e) => {
    const family = (sel: string) => getComputedStyle(e.querySelector(sel)!).fontFamily.replace(/["']/g, '');
    return { title: family('.editor-title'), heading: family('h2'), text: family('p:not(.editor-title)') };
  });
  // As it starts, Kuraa Default's (0567): the title and headings in Literata, the text in Recursive.
  let now = await fonts();
  expect(now.heading).toMatch(/^Kuraa Face Literata, /);
  expect(now.title).toBe(now.heading);
  expect(now.text).toMatch(/^Kuraa Face Recursive, /);

  // A title font in the theme: the title and headings in it, the text as it was.
  await showFonts(page, path, { title: stackOf('inter') });
  await expect.poll(async () => (await fonts()).heading).toMatch(/^Kuraa Face Inter, /);
  now = await fonts();
  expect(now.title).toBe(now.heading);
  expect(now.text).toMatch(/^Kuraa Face Recursive, /);

  // The text's font changed: the headings stay in the title's; with none, they follow the text again.
  await showFonts(page, path, { serif: stackOf('newsreader'), title: stackOf('inter') });
  await expect.poll(async () => (await fonts()).text).toMatch(/^Kuraa Face Newsreader, /);
  expect((await fonts()).heading).toMatch(/^Kuraa Face Inter, /);
  await showFonts(page, path, { serif: stackOf('newsreader') });
  await expect.poll(async () => (await fonts()).heading).toMatch(/^Kuraa Face Newsreader, /);
});

// Smart punctuation, the editor's setting for you (0423 step 5): Settings › Components, the Editor's page (under the
// Workspace tab, 0614), yours, its Typing.
async function chooseSmart(page: Page, on: boolean): Promise<void> {
  await openComponents(page, 'workspace');
  await page.getByTestId('open-component-editor').click();
  await page.getByTestId('smart-punctuation').setChecked(on);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
}
