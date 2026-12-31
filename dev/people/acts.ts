// What the sim's people do in Kuraa (dev/people), each as a person does it: by what is on the page, at a person's pace,
// with a slip now and then. An act says what it wrote and what it took out (words.ts's marks), so the watch can tell a
// sentence lost from one removed. An act that cannot be done (nothing to open, no comment to answer) says `nothing`: no
// fault. One that throws is a finding: the page did not do what a person expects, or the act itself is wrong.
import type { Locator, Page } from '@playwright/test';
import { between, mark, marksIn, pick, sentence, title, wordFor, type Rng } from './words.js';

export interface Hands {
  name: string;
  url: string;
  phone: boolean;
  r: Rng;
  page(): Promise<Page>;
  close(): Promise<void>;
}
export interface Done {
  /** What happened, in a line. */
  said?: string;
  /** There was nothing to do it to. */
  nothing?: boolean;
  wrote?: string[];
  removed?: string[];
  /** Marks whose fate this act leaves open (an undo). */
  unsure?: string[];
  /** The document it was done in. */
  path?: string | null;
  /** What it made, for the one who told it to (an invite link). */
  made?: string;
}
type Act = (h: Hands, args: Record<string, unknown>) => Promise<Done>;

const PACE = 15_000;
const nothing = (said: string): Done => ({ nothing: true, said });
const editor = (p: Page) => p.getByTestId('editor');
const rows = (p: Page) => p.locator('[role="treeitem"][data-path][data-testid^="file:"]');
const current = async (p: Page) => p.locator('[role="treeitem"][aria-current="page"]').first().getAttribute('data-path', { timeout: 1_000 }).catch(() => null);
const pause = (h: Hands, p: Page, lo = 200, hi = 900) => p.waitForTimeout(between(h.r, lo, hi));
const press = (h: Hands, at: Locator) => (h.phone ? at.tap({ timeout: PACE }) : at.click({ timeout: PACE }));

/** Typed at a person's pace, a slip now and then put right. */
async function type(h: Hands, p: Page, text: string): Promise<void> {
  for (const part of text.match(/\S+\s*/g) ?? []) {
    if (h.r() < 0.04 && !/\d/.test(part)) {
      await p.keyboard.type('xq', { delay: 60 });
      await pause(h, p, 100, 300);
      await p.keyboard.press('Backspace');
      await p.keyboard.press('Backspace');
    }
    await p.keyboard.type(part, { delay: between(h.r, 18, 70) });
  }
}

/** Settings closed, where it is open (some of what is asked for in it closes it by itself). */
async function outOfSettings(h: Hands, p: Page): Promise<void> {
  await p.waitForTimeout(400);
  if (await p.getByTestId('settings-close').isVisible()) await press(h, p.getByTestId('settings-close'));
}

/** The sidebar: always there at a desk, a drawer on a phone. */
async function sidebar(h: Hands, p: Page): Promise<void> {
  if (await p.getByTestId('settings-close').isVisible()) await press(h, p.getByTestId('settings-close'));
  if (await p.getByTestId('sidebar-back').isVisible()) await press(h, p.getByTestId('sidebar-back'));
  if (h.phone && !(await p.getByTestId('workspace-name').isVisible().catch(() => false))) await press(h, p.getByTestId('show-navigation'));
  await p.getByTestId('workspace-name').waitFor({ timeout: PACE });
}

async function menuOf(h: Hands, p: Page, row: Locator): Promise<Locator> {
  await row.scrollIntoViewIfNeeded({ timeout: PACE });
  if (h.phone) {
    // A finger held: as touch.spec.ts's press, Playwright having no long press of its own.
    const box = (await row.boundingBox())!;
    const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: box.x + Math.min(box.width / 2, 60), clientY: box.y + box.height / 2 };
    await row.dispatchEvent('pointerdown', touch);
    await p.waitForTimeout(750);
    await row.dispatchEvent('pointerup', touch);
  } else await row.click({ button: 'right', timeout: PACE });
  const menu = p.getByTestId('context-menu');
  await menu.waitFor({ timeout: PACE });
  return menu;
}

/** A document open to write in: the one open, or one opened. */
async function inDocument(h: Hands, p: Page): Promise<boolean> {
  if (await p.getByTestId('settings-close').isVisible()) await press(h, p.getByTestId('settings-close'));
  if ((await current(p)) && (await editor(p).isVisible())) return true;
  return !(await acts.openDocument!(h, {})).nothing;
}

/** The paragraphs with words in them. */
const paragraphs = (p: Page) => editor(p).locator('p').filter({ hasText: /\S/ });

/** The caret at the end of the document's text. */
async function toEnd(h: Hands, p: Page): Promise<void> {
  const ps = editor(p).locator('p');
  const n = await ps.count();
  if (n) await press(h, ps.nth(n - 1));
  else await press(h, editor(p));
  await p.keyboard.press('Control+End');
  await p.waitForTimeout(150);
}

/** The text the caret is in has the editor's focus: a sentence typed elsewhere would be lost by the act, not the app. */
async function focused(p: Page): Promise<void> {
  const at = await editor(p).evaluate((e) => e.contains(document.activeElement) || e === document.activeElement);
  if (!at) throw new Error('The text was clicked, and the editor does not have the focus');
}

/** What was typed is on the page. */
async function shown(p: Page, words: string, within = 5_000): Promise<number> {
  const t0 = Date.now();
  await editor(p).getByText(words).first().waitFor({ state: 'attached', timeout: within });
  return Date.now() - t0;
}

export const acts: Record<string, Act> = {
  /** The first time: the page opened with the device's code, the welcome answered. */
  async begin(h, { token, called }) {
    const p = await h.page();
    await p.goto(`${h.url}/#token=${encodeURIComponent(String(token))}`);
    const name = p.getByLabel('Your name');
    await Promise.race([name.waitFor({ timeout: 60_000 }), p.getByTestId('no-workspace').waitFor({ timeout: 60_000 })]);
    if (!(await name.isVisible())) return { said: 'no welcome was shown' };
    await name.fill(String(called));
    const device = p.getByLabel('This device’s name');
    if (await device.isVisible()) await device.fill(`${String(called)}’s ${h.phone ? 'phone' : 'laptop'}`);
    await press(h, p.getByRole('button', { name: 'Start writing' }));
    await p.getByTestId('no-workspace').waitFor({ timeout: 30_000 });
    return { said: 'welcomed' };
  },

  /** The app opened again: its page as it was left. */
  async openApp(h) {
    const p = await h.page();
    await p.goto(`${h.url}/`, { timeout: 60_000 });
    await p.locator('[data-testid="workspace-name"], [data-testid="no-workspace"], [data-testid="show-navigation"]').first().waitFor({ state: 'attached', timeout: 60_000 });
    return { said: 'opened' };
  },
  async closeApp(h) {
    await h.close();
    return { said: 'closed' };
  },
  async reload(h) {
    const p = await h.page();
    const path = await current(p);
    await p.reload({ timeout: 60_000 });
    await p.locator('[data-testid="workspace-name"], [data-testid="show-navigation"]').first().waitFor({ state: 'attached', timeout: 30_000 });
    return { path };
  },

  async makeWorkspace(h, { called }) {
    const p = await h.page();
    if (await p.getByTestId('no-workspace').isVisible()) await press(h, p.getByTestId('add-workspace-button'));
    else {
      await sidebar(h, p);
      await press(h, p.getByTestId('workspace-switcher'));
      await press(h, p.getByTestId('workspace-add'));
    }
    const dialog = p.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-name').fill(String(called));
    await press(h, dialog.getByTestId('add-workspace-submit'));
    await dialog.waitFor({ state: 'detached', timeout: 30_000 });
    return { said: `made ${String(called)}` };
  },

  async join(h, { link }) {
    const p = await h.page();
    if (await p.getByTestId('no-workspace').isVisible()) await press(h, p.getByTestId('add-workspace-button'));
    else {
      await sidebar(h, p);
      await press(h, p.getByTestId('workspace-switcher'));
      await press(h, p.getByTestId('workspace-add'));
    }
    const dialog = p.getByTestId('add-workspace');
    await press(h, dialog.getByTestId('add-workspace-join'));
    await dialog.getByTestId('add-workspace-invitation').fill(String(link));
    await press(h, dialog.getByTestId('add-workspace-submit'));
    const failed = dialog.getByRole('alert');
    await Promise.race([dialog.waitFor({ state: 'detached', timeout: 120_000 }), failed.waitFor({ timeout: 120_000 })]);
    if (await failed.isVisible().catch(() => false)) throw new Error(`Joining failed, saying: ${(await failed.textContent())?.trim()}`);
    return { said: 'joined' };
  },

  /** A link for a person or a server, made in Settings › Workspace › People. */
  async invite(h, { server }) {
    const p = await h.page();
    await sidebar(h, p);
    await press(h, p.getByTestId('sidebar-settings'));
    await press(h, p.getByTestId('settings-tab-workspace'));
    let made: string;
    if (server) {
      await press(h, p.getByTestId('add-server'));
      const box = p.getByTestId('server-link');
      await p.waitForFunction(() => /^kuraa-invite:/.test((document.querySelector('[data-testid="server-link"]') as HTMLTextAreaElement | null)?.value ?? ''), undefined, { timeout: 30_000 });
      made = await box.inputValue();
      await press(h, p.getByTestId('add-server-done'));
    } else {
      await press(h, p.getByTestId('invite-button'));
      const dialog = p.getByTestId('invite');
      await press(h, dialog.getByTestId('invite-create'));
      made = await dialog.getByTestId('invite-code').inputValue({ timeout: 30_000 });
      await press(h, dialog.getByRole('button', { name: 'Done' }));
    }
    await outOfSettings(h, p);
    return { made };
  },

  async switchWorkspace(h, { to }) {
    const p = await h.page();
    await sidebar(h, p);
    const now = (await p.getByTestId('workspace-name').textContent())?.trim();
    await press(h, p.getByTestId('workspace-switcher'));
    const menu = p.getByTestId('context-menu');
    const all = menu.locator('[data-testid^="workspace:"]');
    await all.first().waitFor({ timeout: PACE });
    const names = (await all.allTextContents()).map((t) => t.trim());
    const others = names.map((n, i) => ({ n, i })).filter(({ n }) => (to ? n.includes(String(to)) : !(now && n.includes(now))));
    if (!others.length) {
      await p.keyboard.press('Escape');
      return nothing('no other workspace');
    }
    const it = pick(h.r, others);
    await press(h, all.nth(it.i));
    await p.waitForFunction((was) => document.querySelector('[data-testid="workspace-name"]')?.textContent?.trim() !== was, now, { timeout: 30_000 });
    return { said: `to ${it.n}` };
  },

  async newDocument(h, { titled }) {
    const p = await h.page();
    await sidebar(h, p);
    const was = await current(p);
    await press(h, p.getByRole('button', { name: /^New document/ }).first());
    await p.waitForFunction((w) => {
      const now = document.querySelector('[role="treeitem"][aria-current="page"]')?.getAttribute('data-path');
      return !!now && now !== w;
    }, was, { timeout: PACE });
    const t = String(titled ?? title(h.r));
    await press(h, editor(p).locator('h1.editor-title'));
    await type(h, p, t);
    await p.keyboard.press('Enter');
    const m = mark(h.r);
    await focused(p);
    await type(h, p, sentence(h.r, m));
    await shown(p, m);
    return { said: `“${t}”`, wrote: [m], path: await current(p) };
  },

  async openDocument(h, { path, titled }) {
    const p = await h.page();
    await sidebar(h, p);
    const all = titled ? rows(p).filter({ hasText: String(titled) }) : path ? p.getByTestId(`file:${String(path)}`) : rows(p);
    const n = await all.count();
    if (!n) return nothing('no document to open');
    const row = all.nth(Math.floor(h.r() * n));
    const to = await row.getAttribute('data-path', { timeout: PACE });
    await row.scrollIntoViewIfNeeded({ timeout: PACE });
    await press(h, row);
    await p.waitForFunction((w) => document.querySelector('[role="treeitem"][aria-current="page"]')?.getAttribute('data-path') === w, to, { timeout: PACE });
    await editor(p).waitFor({ timeout: PACE });
    return { path: to };
  },

  /** A new paragraph, or several, at the document's end. */
  async write(h, { sentences }) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to write in');
    await pause(h, p);
    const path = await current(p);
    const wrote: string[] = [];
    try {
      for (let i = 0; i < Number(sentences ?? Math.ceil(between(h.r, 0, 3))); i++) {
        await toEnd(h, p);
        await focused(p);
        await p.keyboard.press('Enter');
        const m = mark(h.r);
        wrote.push(m);
        await type(h, p, sentence(h.r, m));
        await shown(p, m);
        await pause(h, p, 300, 2_500);
      }
    } catch (e) {
      throw Object.assign(e as Error, { done: { unsure: wrote, path } });
    }
    return { wrote, path };
  },

  /** A sentence added to a paragraph that is there, whoever wrote it. */
  async addTo(h) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to write in');
    const ps = paragraphs(p);
    const n = await ps.count();
    if (!n) return nothing('no paragraph yet');
    const at = ps.nth(Math.floor(h.r() * n));
    await at.scrollIntoViewIfNeeded({ timeout: PACE });
    await press(h, at);
    await p.keyboard.press('End');
    await p.waitForTimeout(150);
    await focused(p);
    const path = await current(p);
    const m = mark(h.r);
    try {
      // From the end of the line the click fell on, which a long paragraph has several of: to the paragraph's end.
      await p.keyboard.press('Control+ArrowDown').catch(() => undefined);
      await at.evaluate((e) => document.getSelection()?.collapse(e, e.childNodes.length));
      await p.waitForTimeout(100);
      await type(h, p, ` ${sentence(h.r, m)}`);
      await shown(p, m);
    } catch (e) {
      throw Object.assign(e as Error, { done: { unsure: [m], path } });
    }
    return { wrote: [m], path };
  },

  /** A paragraph taken out, now and then thought better of. */
  async cut(h, { undone }) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to cut');
    const ps = paragraphs(p);
    const n = await ps.count();
    if (n < 3) return nothing('too little written to cut from');
    const at = ps.nth(Math.floor(h.r() * n));
    await at.scrollIntoViewIfNeeded({ timeout: PACE });
    await press(h, at);
    await at.selectText({ timeout: PACE });
    await p.waitForTimeout(200);
    const gone = marksIn((await p.evaluate(() => document.getSelection()?.toString())) ?? '');
    const path = await current(p);
    await p.keyboard.press('Backspace');
    if (undone ?? h.r() < 0.4) {
      await pause(h, p, 500, 2_000);
      await p.keyboard.press('Control+z');
      for (const m of gone) await shown(p, m);
      return { said: 'undone', path };
    }
    return { removed: gone, path };
  },

  async embolden(h) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to format');
    const ps = paragraphs(p);
    const n = await ps.count();
    if (!n) return nothing('no paragraph yet');
    const at = ps.nth(Math.floor(h.r() * n));
    await press(h, at);
    await at.selectText({ timeout: PACE });
    await p.waitForTimeout(150);
    await p.keyboard.press('Control+b');
    return { path: await current(p) };
  },

  async comment(h) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to comment on');
    const ps = paragraphs(p);
    const n = await ps.count();
    if (!n) return nothing('no paragraph yet');
    const at = ps.nth(Math.floor(h.r() * n));
    await press(h, at);
    await at.selectText({ timeout: PACE });
    await p.waitForTimeout(300);
    await press(h, h.phone ? p.getByTestId('annotations-comment').first() : p.getByTestId('comment-new').first());
    const box = p.getByTestId('comment-box');
    await box.waitFor({ timeout: PACE });
    const m = mark(h.r);
    await type(h, p, `Is this right? (ref ${m})`);
    if (h.phone) await press(h, box.getByRole('button').last());
    else await p.keyboard.press('Enter');
    await box.waitFor({ state: 'detached', timeout: PACE });
    return { wrote: [m], path: await current(p) };
  },

  async answer(h) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing open');
    const marks = p.getByTestId('feature-mark');
    const n = await marks.count();
    if (!n) return nothing('no comment here');
    await press(h, marks.nth(Math.floor(h.r() * n)));
    const card = p.getByTestId('comment-thread');
    await card.waitFor({ timeout: PACE });
    const m = mark(h.r);
    const field = card.getByTestId('thread-reply-text');
    await press(h, field);
    await type(h, p, `I think so (ref ${m})`);
    await p.keyboard.press('Enter');
    await card.getByTestId('thread-reply').filter({ hasText: m }).waitFor({ timeout: PACE });
    await p.keyboard.press('Escape');
    return { wrote: [m], path: await current(p) };
  },

  async rename(h) {
    const p = await h.page();
    await sidebar(h, p);
    const n = await rows(p).count();
    if (!n) return nothing('no document to rename');
    const row = rows(p).nth(Math.floor(h.r() * n));
    const path = await row.getAttribute('data-path');
    const menu = await menuOf(h, p, row);
    await press(h, menu.getByTestId('context:rename'));
    const dialog = p.getByTestId('rename');
    const t = title(h.r);
    await dialog.getByLabel('Title').fill(t, { timeout: PACE });
    await press(h, dialog.getByRole('button', { name: 'Rename' }));
    await dialog.waitFor({ state: 'detached', timeout: PACE });
    return { said: `to “${t}”`, path };
  },

  /** Deleted, and most often brought back: Undo, in what the app says of it. */
  async bin(h, { kept }) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing to delete');
    const path = await current(p);
    if ((await rows(p).count()) < 4) return nothing('too few documents to delete one');
    const gone = marksIn((await editor(p).textContent()) ?? '');
    await press(h, p.getByTestId('document-menu-button'));
    await press(h, p.getByTestId('menu-delete'));
    const undo = p.getByTestId('notice-undo');
    await undo.waitFor({ timeout: PACE });
    if (!(kept ?? h.r() < 0.3)) {
      await pause(h, p, 500, 1_500);
      await press(h, undo);
      await p.waitForFunction((w) => [...document.querySelectorAll('[role="treeitem"]')].some((e) => e.getAttribute('data-path') === w), path, { timeout: PACE });
      return { said: 'undone', path };
    }
    return { removed: gone, path };
  },

  /** A word searched for; or a mark the watch knows to be in the files (`word`), which must be found. */
  async search(h, { word }) {
    const p = await h.page();
    await sidebar(h, p);
    await press(h, p.getByTestId('sidebar-search'));
    const w = String(word ?? wordFor(h.r));
    await p.getByTestId('search-input').fill(w, { timeout: PACE });
    const summary = p.getByTestId('search-summary');
    await summary.waitFor({ timeout: PACE });
    if (word) await summary.filter({ hasText: /Found in \d/ }).waitFor({ timeout: 10_000 });
    const said = (await summary.textContent())?.trim();
    await press(h, p.getByTestId('sidebar-back'));
    return { said: `“${w}”: ${said}` };
  },

  /** The document's past looked at. */
  async history(h) {
    const p = await h.page();
    if (!(await inDocument(h, p))) return nothing('nothing open');
    const item = () => p.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' });
    await press(h, p.getByTestId('document-menu-button'));
    await press(h, item());
    const list = p.getByTestId('history').locator('li');
    await list.first().waitFor({ timeout: PACE });
    const n = await list.count();
    await pause(h, p, 500, 2_000);
    if (h.phone) await p.keyboard.press('Escape');
    else {
      await press(h, p.getByTestId('document-menu-button'));
      await press(h, item());
    }
    return { said: `${n} entries` };
  },

  /** Who is here, and are they online: Settings › Workspace › People. */
  async people(h) {
    const p = await h.page();
    await sidebar(h, p);
    await press(h, p.getByTestId('sidebar-settings'));
    await press(h, p.getByTestId('settings-tab-workspace'));
    await p.getByTestId('devices').waitFor({ timeout: PACE });
    await p.waitForTimeout(1_500);
    const said = (await p.getByTestId('devices').locator('[data-testid^="person:"]').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim()).join('; ');
    await press(h, p.getByTestId('settings-close'));
    return { said };
  },

  // For a person played by hand (people.mjs do): one click, tap or typing, by what the page calls it.
  async click(h, { on, text, role, called }) {
    const p = await h.page();
    const at = on ? p.getByTestId(String(on)) : text ? p.getByText(String(text)) : p.getByRole(role as 'button', called ? { name: String(called) } : {});
    await press(h, at.first());
    return {};
  },
  async type(h, { text }) {
    const p = await h.page();
    await type(h, p, String(text));
    return { wrote: marksIn(String(text)), path: await current(p) };
  },
  async key(h, { key }) {
    await (await h.page()).keyboard.press(String(key));
    return {};
  },
};
