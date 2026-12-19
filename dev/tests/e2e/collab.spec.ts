// M2: two browser pages type into the same paragraph at once, converge to the
// same text, and show each other's cursors. Also checks, through the real UI,
// that the host writes the file (M3) and the history panel shows the commit (M4).
import { expect, test, type Browser, type Page, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, NOTES } from './env.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

// Contexts a test opens are closed when it ends: left open, each keeps a page connected to the host for the rest of the run.
const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});
async function ownContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  contexts.push(context);
  return context;
}

const PARAGRAPH = 'The tide was already on the turn when we arrived.';

/** A fresh file per run, so the test does not depend on earlier runs against the same host. */
async function createNotes(): Promise<string> {
  const path = `runs/notes-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: NOTES }),
  });
  expect(res.status).toBe(201);
  return path;
}

async function open(browser: Browser, name: string, email: string, path: string): Promise<Page> {
  const context = await ownContext(browser);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(`[${name}] page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('status')).toContainText('Connected');
  return page;
}

const MAC = process.platform === 'darwin';

/** Put the caret at the start or end of the paragraph that starts with `text`. */
async function caretIn(page: Page, text: string, where: 'start' | 'end'): Promise<void> {
  await page.getByTestId('editor').locator('p', { hasText: text }).click();
  const key = where === 'end' ? (MAC ? 'Meta+ArrowRight' : 'End') : MAC ? 'Meta+ArrowLeft' : 'Home';
  await page.keyboard.press(key);
  await page.waitForTimeout(100); // see desktop.spec.ts typeAtEnd
}

test('two browsers co-edit one paragraph and see each other', async ({ browser }) => {
  const path = await createNotes();
  const alice = await open(browser, 'Alice Ng', 'alice@example.org', path);
  const bob = await open(browser, 'Bob Ferreira', 'bob@example.org', path);

  // Presence: each sees both people.
  for (const page of [alice, bob]) {
    await expect(page.getByTestId('peers')).toContainText('Alice Ng');
    await expect(page.getByTestId('peers')).toContainText('Bob Ferreira');
  }

  // Same paragraph, different places. (Two carets at exactly the same position
  // interleave keystrokes, as in other Yjs editors; the text still converges.)
  await caretIn(alice, 'The tide', 'end');
  await caretIn(bob, 'The tide', 'start');

  // Type at the same time, into the same paragraph: while they type, each sees the other's caret (0436).
  const bobsCaret = alice.getByTestId('editor').locator('.ProseMirror-yjs-cursor');
  const alicesCaret = bob.getByTestId('editor').locator('.ProseMirror-yjs-cursor');
  const typing = Promise.all([
    alice.keyboard.type(' Alice saw herons.', { delay: 25 }),
    bob.keyboard.type('Bob counted crabs. ', { delay: 25 }),
  ]);
  await expect(bobsCaret).toHaveClass(/ProseMirror-yjs-cursor-typing/);
  await expect(alicesCaret).toHaveClass(/ProseMirror-yjs-cursor-typing/);
  await typing;

  const paragraph = (page: Page) => page.getByTestId('editor').locator('p', { hasText: 'turn when we arrived' });
  const expected = `Bob counted crabs. ${PARAGRAPH} Alice saw herons.`;
  for (const page of [alice, bob]) {
    await expect(paragraph(page)).toContainText('Alice saw herons.');
    await expect(paragraph(page)).toContainText('Bob counted crabs.');
  }
  // Converged: the text (without the other person's caret) is identical on both pages.
  const text = (page: Page) => paragraph(page).evaluate((p) => {
    const clone = p.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.ProseMirror-yjs-cursor').forEach((c) => c.remove());
    return clone.textContent;
  });
  await expect.poll(() => text(alice)).toBe(expected);
  await expect.poll(() => text(bob)).toBe(expected);

  // Who is where (0436): the other person's monogram in the left margin, on their line; their caret, no name on it,
  // gone a moment after they stop typing.
  for (const [page, name, letter] of [[alice, 'Bob Ferreira', 'B'], [bob, 'Alice Ng', 'A']] as const) {
    const avatar = page.locator(`.editor-presence-avatar[title="${name}"]`);
    await expect(avatar).toHaveText(letter);
    await expect.poll(async () => {
      const a = await avatar.boundingBox();
      const p = await paragraph(page).boundingBox();
      return !!a && !!p && a.x + a.width <= p.x && a.y + a.height / 2 > p.y && a.y + a.height / 2 < p.y + p.height;
    }).toBe(true);
  }
  await expect(bobsCaret).not.toHaveClass(/ProseMirror-yjs-cursor-typing/);
  await expect(alicesCaret).not.toHaveClass(/ProseMirror-yjs-cursor-typing/);
  await expect(bobsCaret).not.toContainText('Bob');

  // M3 through the UI: the file on disk catches up, and untouched blocks are byte-identical.
  const file = join(E2E.dir, path);
  await expect.poll(() => readFileSync(file, 'utf8'), { timeout: 10_000 }).toContain('Bob counted crabs.');
  const onDisk = readFileSync(file, 'utf8');
  expect(onDisk).toContain('Alice saw herons.');
  const untouched = NOTES.split('\n\n').filter((block) => !block.includes(PARAGRAPH));
  expect(onDisk).toContain(`\n${expected}\n`);
  for (const block of untouched) expect(withoutId(onDisk)).toContain(block);
  await alice.getByTestId('document-menu-button').click();
  await expect(alice.getByTestId('save-state')).toHaveText('All changes saved');

  // M4 through the UI: the idle commit appears in the history panel with both people.
  // The panel starts closed.
  await expect(alice.getByTestId('last-commit')).toContainText('Last version', { timeout: 15_000 });
  await expect(alice.getByTestId('history')).toHaveCount(0);
  await alice.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' }).click();
  const latest = alice.getByTestId('history').locator('li').first();
  await expect(latest).toContainText('Alice Ng');
  await expect(latest).toContainText('Bob Ferreira');

  // The earlier version opens read-only.
  await alice.getByTestId('history').locator('li').last().click();
  await expect(alice.getByTestId('past-version')).toContainText(PARAGRAPH);
  await expect(alice.getByTestId('past-version')).not.toContainText('Alice saw herons.');
});

test('marks on an image and on maths survive two people editing: in the file and on both pages', async ({ browser }) => {
  const path = `runs/marks-${Date.now().toString(36)}.md`;
  const text = '# Marks\n\nSee *![a gull](gull.png)* and **$x^2$** here.\n\nWe counted.\n';
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: text }),
  });
  expect(res.status).toBe(201);
  const alice = await open(browser, 'Alice Ng', 'alice@example.org', path);
  const bob = await open(browser, 'Bob Ferreira', 'bob@example.org', path);
  await caretIn(alice, 'We counted', 'end');
  await alice.keyboard.type(' Alice.', { delay: 25 });
  await expect(bob.getByTestId('editor').locator('p', { hasText: 'We counted' })).toContainText('Alice.');
  await caretIn(bob, 'We counted', 'start');
  await bob.keyboard.type('Bob: ', { delay: 25 });
  const file = () => readFileSync(join(E2E.dir, path), 'utf8');
  await expect.poll(file, { timeout: 15_000 }).toBe('# Marks\n\nSee *![a gull](gull.png)* and **$x^2$** here.\n\nBob: We counted. Alice.\n');
  for (const page of [alice, bob]) await expect(page.getByTestId('editor').locator('em img')).toHaveCount(1);
});

// A change from another device never scrolls the page (0558, the tester's "jerks upwards and downwards… even doing
// nothing"): the room's binding asked ProseMirror to scroll to the caret for each, and the caret low on the screen was
// lifted to where typing keeps it, as someone else typed.
test('someone else typing does not scroll the page of whoever has their caret low on it', async ({ browser }) => {
  const path = `runs/long-${Date.now().toString(36)}.md`;
  const paragraphs = Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1} of the long notes, a line of its own.`);
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: `---\ntitle: Long notes\n---\n\n${paragraphs.join('\n\n')}\n` }),
  });
  expect(res.status).toBe(201);
  const alice = await open(browser, 'Alice Ng', 'alice@example.org', path);
  const bob = await open(browser, 'Bob Ferreira', 'bob@example.org', path);

  // Alice's caret on a line in the bottom part of what her page shows (a click never scrolls).
  const scroller = alice.locator('.editor-scroll:not(.editor-preview)');
  await scroller.evaluate((el) => (el.scrollTop = 600));
  const box = (await scroller.boundingBox())!;
  const low = await alice.evaluate(({ top, height }) => {
    const ps = [...document.querySelectorAll('[data-testid="editor"] p')];
    const p = ps.find((e) => {
      const r = e.getBoundingClientRect();
      return r.top > top + height * 0.8 && r.bottom < top + height * 0.95;
    });
    return p?.textContent ?? null;
  }, { top: box.y, height: box.height });
  expect(low).not.toBeNull();
  await alice.getByTestId('editor').locator('p', { hasText: low! }).click();
  await alice.waitForTimeout(300);
  const before = await scroller.evaluate((el) => el.scrollTop);

  // Bob types into a paragraph near the top, on a line of its own that does not wrap.
  await caretIn(bob, 'Paragraph 2 of', 'end');
  await bob.keyboard.type(' Bob');
  await expect(alice.getByTestId('editor').locator('p', { hasText: 'Paragraph 2 of' })).toContainText('Bob');
  await alice.waitForTimeout(500);
  expect(Math.abs((await scroller.evaluate((el) => el.scrollTop)) - before)).toBeLessThan(2);
});
