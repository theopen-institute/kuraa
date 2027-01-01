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
  /** The workspace their page was last seen at: a phone's page names it only while its drawer is out. */
  at?: string;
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
  /** The workspace it was done in. */
  workspace?: string;
  /** What it made, for the one who told it to (an invite link). */
  made?: string;
}
type Act = (h: Hands, args: Record<string, unknown>) => Promise<Done>;

const PACE = 15_000;
const nothing = (said: string): Done => ({ nothing: true, said });
const editor = (p: Page) => p.getByTestId('editor');
/** The documents in the sidebar: not a file of another kind beside them. */
const rows = (p: Page) => p.locator('[role="treeitem"] [data-testid^="file:"][data-testid$=".md"]');
const pathOf = async (row: Locator) => (await row.getAttribute('data-testid', { timeout: PACE }))!.slice('file:'.length);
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
async function outOfSettings(h: Hands, p: Page, after = 400): Promise<void> {
  await p.waitForTimeout(after);
  // Done at a desk, × on a phone.
  for (const close of [p.getByTestId('settings-close'), p.getByTestId('settings-x')]) {
    if (!(await close.isVisible())) continue;
    await press(h, close);
    await close.waitFor({ state: 'hidden', timeout: PACE });
    return;
  }
}

/** The sidebar: always there at a desk, a drawer on a phone. */
async function sidebar(h: Hands, p: Page): Promise<void> {
  await outOfSettings(h, p, 0);
  if (await p.getByTestId('sidebar-back').isVisible()) await press(h, p.getByTestId('sidebar-back'));
  if (h.phone && !(await p.getByTestId('workspace-name').isVisible().catch(() => false))) await press(h, p.getByTestId('show-navigation'));
  await p.getByTestId('workspace-name').waitFor({ timeout: PACE });
}

/** Settings, at You, or at the open workspace. */
async function atYou(h: Hands, p: Page): Promise<void> {
  await sidebar(h, p);
  await press(h, p.getByTestId('sidebar-settings'));
  await press(h, p.getByTestId('settings-tab-you'));
}
async function atWorkspace(h: Hands, p: Page): Promise<void> {
  await sidebar(h, p);
  await press(h, p.getByTestId('sidebar-settings'));
  await press(h, p.getByTestId('settings-tab-workspace'));
  await p.getByTestId('devices').waitFor({ timeout: PACE });
}

/** Scrolled to; once more where the list was drawn again just then. */
const inView = (at: Locator) => at.scrollIntoViewIfNeeded({ timeout: PACE }).catch(() => at.scrollIntoViewIfNeeded({ timeout: PACE }));

/** On a phone, the drawer over the text put away, by the page beside it: what is under it takes no finger. */
async function drawerShut(h: Hands, p: Page): Promise<void> {
  if (!h.phone || !(await p.getByTestId('workspace-name').isVisible().catch(() => false))) return;
  const { width, height } = p.viewportSize()!;
  await p.touchscreen.tap(width - 12, height * 0.6);
  await p.waitForTimeout(500);
}

async function menuOf(h: Hands, p: Page, row: Locator): Promise<Locator> {
  await inView(row);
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
  await outOfSettings(h, p, 0);
  await drawerShut(h, p);
  // On a phone a panel left open (History, say) lies over the text and its bar: put away first, as anyone would.
  const over = p.getByRole('button', { name: /^Close (?!the )/ }).first();
  if (h.phone && (await over.isVisible().catch(() => false))) await press(h, over);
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

/** What changes a workspace's documents: not done where someone may only read. */
const CHANGES = new Set(['write', 'addTo', 'newDocument', 'cut', 'embolden', 'rename', 'bin', 'workIn']);

/** An act, in the workspace it is for (`in`), and where it was done said with it. `reads`: those they may only read. */
export async function perform(h: Hands, what: string, args: Record<string, unknown>): Promise<Done> {
  const p = await h.page();
  const at = async () => (h.at = (await p.getByTestId('workspace-name').textContent({ timeout: 300 }).catch(() => null))?.trim() || h.at);
  if (args.in) {
    const went = await acts.switchWorkspace!(h, { to: args.in });
    if (went.nothing && went.said !== 'there already') throw new Error(`${String(args.in)} is not among their workspaces`);
    h.at = String(args.in);
  } else if (!p.isClosed()) await at();
  if (CHANGES.has(what) && ((args.reads as string[] | undefined) ?? []).includes(h.at ?? '')) {
    // Known by the page to be so, or a finding: the text of what they may only read takes no typing.
    if ((await editor(p).isVisible()) && (await editor(p).getAttribute('contenteditable', { timeout: 1_000 }).catch(() => null)) === 'true') throw new Error(`They may only read ${h.at}, and its text can be typed in`);
    return nothing('only reads here');
  }
  const done = await acts[what]!(h, args);
  if (!p.isClosed()) await at();
  return { workspace: h.at, ...done };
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

  async makeWorkspace(h, { called, sealed }) {
    const p = await h.page();
    if (await p.getByTestId('no-workspace').isVisible()) await press(h, p.getByTestId('add-workspace-button'));
    else {
      await sidebar(h, p);
      await press(h, p.getByTestId('workspace-switcher'));
      await press(h, p.getByTestId('workspace-add'));
    }
    const dialog = p.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-name').fill(String(called));
    if (sealed) await dialog.getByTestId('add-workspace-sealed-box').check({ timeout: PACE });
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
    // Longer than the app itself tries (two minutes), so that what it says then is heard.
    await Promise.race([dialog.waitFor({ state: 'detached', timeout: 150_000 }), failed.waitFor({ timeout: 150_000 })]);
    if (await failed.isVisible().catch(() => false)) {
      const said = (await failed.textContent())?.trim();
      // Read, and closed: left open it is in the way of all they do next.
      await p.keyboard.press('Escape');
      throw new Error(`Joining failed, saying: ${said}`);
    }
    return { said: 'joined' };
  },

  /** A link for a person (`onlyRead`: one who changes nothing) or a server, made in Settings › Workspace › People. */
  async invite(h, { server, onlyRead }) {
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
      if (onlyRead) await press(h, dialog.getByTestId('invite-only-read'));
      await press(h, dialog.getByTestId('invite-create'));
      made = await dialog.getByTestId('invite-code').inputValue({ timeout: 30_000 });
      await press(h, dialog.getByRole('button', { name: 'Done' }));
    }
    await outOfSettings(h, p);
    return { made };
  },

  /** To another of theirs: `to`, or any but those of `not` (which they are out of). */
  async switchWorkspace(h, { to, not }) {
    const p = await h.page();
    await sidebar(h, p);
    const now = (await p.getByTestId('workspace-name').textContent())?.trim();
    if (to && now?.includes(String(to))) return nothing('there already');
    await press(h, p.getByTestId('workspace-switcher'));
    const menu = p.getByTestId('context-menu');
    const all = menu.locator('[data-testid^="workspace:"]');
    await all.first().waitFor({ timeout: PACE });
    const names = (await all.allTextContents()).map((t) => t.trim());
    const others = names.map((n, i) => ({ n, i })).filter(({ n }) => (to ? n.includes(String(to)) : !(now && n.includes(now)) && !((not as string[] | undefined) ?? []).some((x) => n.includes(x))));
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
    const to = await pathOf(row);
    const called = (await row.textContent())?.trim() ?? '';
    await inView(row);
    await press(h, row);
    // By its path, or by its name where its file is renamed meanwhile (a new document's, after its title).
    await p.waitForFunction(([w, name]) => {
      const now = document.querySelector('[role="treeitem"][aria-current="page"]');
      return now?.getAttribute('data-path') === w || (!!name && now?.textContent?.trim() === name);
    }, [to, called] as const, { timeout: PACE });
    await editor(p).waitFor({ timeout: PACE });
    return { path: (await current(p)) ?? to };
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
    // Drawn again under the hand, as what others wrote comes: reached for once more, as anyone would.
    await inView(at);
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
    await inView(at);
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
    // A hand's pace: the caret seen where the click put it, before the passage is selected (the same one as last time, say).
    await p.waitForTimeout(250);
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
    const path = await pathOf(row);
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
    // One typed a moment ago has no version yet, and the panel is empty.
    const some = await list.first().waitFor({ timeout: 5_000 }).then(() => true, () => false);
    const n = some ? await list.count() : 0;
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
    await outOfSettings(h, p, 0);
    return { said };
  },

  // A folder only some of them read.

  /** The owner's box: what only some can read is kept from the servers too. */
  async sealPrivate(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    const privacy = p.getByTestId('privacy');
    await privacy.getByTestId('private-sealed').getByRole('checkbox').click({ timeout: PACE });
    await press(h, p.getByTestId('ask').getByRole('button', { name: 'Encrypt' }));
    await privacy.getByTestId('reading-line').filter({ hasText: 'Only private files are end-to-end encrypted.' }).waitFor({ timeout: PACE });
    await outOfSettings(h, p);
    return { said: 'private files encrypted' };
  },
  async makeFolder(h, { folder }) {
    const p = await h.page();
    await sidebar(h, p);
    await menuOf(h, p, p.getByTestId('new-menu'));
    await press(h, p.getByTestId('context:new-folder'));
    const ask = p.getByTestId('ask');
    await ask.locator('input').fill(String(folder), { timeout: PACE });
    await press(h, ask.getByRole('button', { name: 'Create' }));
    await p.getByTestId(`folder:${String(folder)}`).waitFor({ timeout: PACE });
    return { said: `made ${String(folder)}/` };
  },
  /** Who can read a folder, chosen by name, in its Permissions. */
  async limitFolder(h, { folder, to }) {
    const p = await h.page();
    await sidebar(h, p);
    await menuOf(h, p, p.getByTestId(`folder:${String(folder)}`));
    await press(h, p.getByTestId('context:folder-permissions'));
    const dialog = p.getByTestId('permissions-dialog');
    await dialog.getByTestId('read-chosen').check({ timeout: PACE });
    const boxes = dialog.locator('[data-testid^="read-person:"]');
    await boxes.first().waitFor({ timeout: PACE });
    const names = await boxes.evaluateAll((all) => all.map((b) => b.getAttribute('data-testid')!.slice('read-person:'.length)));
    const missing = (to as string[]).filter((n) => !names.includes(n));
    if (missing.length) throw new Error(`${missing.join(' and ')} cannot be chosen: there are ${names.join(', ')}`);
    for (const [i, n] of names.entries()) await boxes.nth(i).setChecked((to as string[]).includes(n), { timeout: PACE });
    await pause(h, p);
    await press(h, dialog.getByTestId('permissions-save'));
    await dialog.waitFor({ state: 'detached', timeout: 30_000 });
    return { said: `${String(folder)}/ is read by ${(to as string[]).join(', ')}` };
  },
  /** At a document in a folder, one there or a new one, a sentence written in it. */
  async workIn(h, { folder }) {
    const p = await h.page();
    await sidebar(h, p);
    const row = p.getByTestId(`folder:${String(folder)}`);
    if (!(await row.waitFor({ timeout: 5_000 }).then(() => true, () => false))) return nothing(`no folder ${String(folder)} here`);
    if ((await p.locator('[role="treeitem"]').filter({ has: row }).last().getAttribute('aria-expanded')) === 'false') await press(h, p.getByTestId(`fold:${String(folder)}`));
    const inside = p.locator(`[role="treeitem"] [data-testid^="file:${String(folder)}/"][data-testid$=".md"]`);
    const n = await inside.count();
    if (!n || h.r() < 0.25) {
      await menuOf(h, p, row);
      await press(h, p.getByTestId('context:new-file'));
      const dialog = p.getByTestId('new-file');
      await dialog.locator('input[name="title"]').fill(title(h.r), { timeout: PACE });
      await press(h, dialog.getByRole('button', { name: 'Create' }));
      await dialog.waitFor({ state: 'detached', timeout: PACE });
      await p.waitForFunction((f) => document.querySelector('[role="treeitem"][aria-current="page"][data-path$=".md"]')?.getAttribute('data-path')?.startsWith(f), `${String(folder)}/`, { timeout: PACE });
      await editor(p).waitFor({ timeout: PACE });
    } else await acts.openDocument!(h, { path: await pathOf(inside.nth(Math.floor(h.r() * n))) });
    return acts.write!(h, { sentences: 1 });
  },

  // Who they are, and on which devices.

  /** Someone who uses Kuraa already, on a new device: the words it shows, for their other device to take. */
  async showWords(h, { token }) {
    const p = await h.page();
    await p.goto(`${h.url}/#token=${encodeURIComponent(String(token))}`);
    await press(h, p.getByTestId('welcome-existing'));
    await press(h, p.getByTestId('welcome-other-device'));
    const words = p.getByTestId('pairing-code');
    await words.waitFor({ timeout: 60_000 });
    return { made: (await words.textContent())!.trim() };
  },
  /** Those words typed on the device that has their identity, and yes said to the device asking. */
  async letDeviceIn(h, { words }) {
    const p = await h.page();
    await atYou(h, p);
    await press(h, p.getByTestId('open-add-device'));
    await press(h, p.getByTestId('add-kind-device'));
    await p.getByTestId('add-device-words').fill(String(words));
    await press(h, p.getByTestId('add-device'));
    const yes = p.getByTestId('device-asking-yes');
    const wrong = p.getByRole('dialog', { name: 'Settings' }).getByRole('status').filter({ hasText: /\S{3}/ });
    await Promise.race([yes.waitFor({ timeout: 150_000 }), wrong.first().waitFor({ timeout: 150_000 })]);
    if (!(await yes.isVisible())) {
      const said = (await wrong.first().textContent())?.trim();
      await outOfSettings(h, p, 0);
      throw new Error(`Adding the device failed, saying: ${said}`);
    }
    await press(h, yes);
    await p.getByTestId('device-asking').waitFor({ state: 'detached', timeout: 60_000 });
    await outOfSettings(h, p);
    return { said: 'let in' };
  },
  /** On the new device, once it is in: its name, and every workspace of theirs copied to it. */
  async signedIn(h, { called, workspaces }) {
    const p = await h.page();
    await p.getByTestId('welcome-signed-in').waitFor({ timeout: 120_000 });
    if (await p.getByTestId('device-name').isVisible()) await p.getByTestId('device-name').fill(String(called));
    const offered = p.locator('[data-testid^="welcome-yours:"]');
    // Their settings bring the list a moment after.
    await p.waitForFunction((n) => document.querySelectorAll('[data-testid^="welcome-yours:"]').length >= n, Number(workspaces ?? 1), { timeout: 90_000 });
    for (const box of await offered.all()) await box.check();
    const n = await offered.count();
    await press(h, p.getByTestId('welcome-start'));
    await p.getByTestId('welcome-signed-in').waitFor({ state: 'detached', timeout: 60_000 });
    // The first of them copied before it is put down, as anyone would wait to see: one switched off sooner has none.
    if (n) await p.getByTestId('no-workspace').waitFor({ state: 'detached', timeout: 90_000 });
    return { said: `signed in, ${n} workspaces to copy` };
  },
  /** Their recovery key copied, and said to be kept elsewhere. */
  async saveRecovery(h) {
    const p = await h.page();
    await atYou(h, p);
    // Your identity comes a moment after the section: the key to save with it, where it is on this device only.
    if (!(await p.getByTestId('recovery-save').waitFor({ timeout: 10_000 }).then(() => true, () => false))) {
      await outOfSettings(h, p);
      return nothing('no recovery key here to save');
    }
    await press(h, p.getByTestId('recovery-save'));
    await press(h, p.getByTestId('recovery-copy'));
    await p.waitForFunction(() => /^kuraa-recovery:/.test((window as unknown as { copied?: string }).copied ?? ''), undefined, { timeout: PACE });
    const made = await p.evaluate(() => (window as unknown as { copied: string }).copied);
    await press(h, p.getByTestId('recovery-saved'));
    await p.waitForTimeout(1_000);
    await outOfSettings(h, p);
    return { made, said: 'saved' };
  },
  /** Every other device lost: their recovery key alone, on a new one. */
  async recover(h, { key, address }) {
    const p = await h.page();
    await p.goto(`${h.url}/`);
    await press(h, p.getByTestId('welcome-existing'));
    await press(h, p.getByTestId('welcome-recovery-key'));
    if (address) await p.getByTestId('welcome-recover-address').fill(String(address));
    await p.getByTestId('welcome-recover-line').fill(String(key));
    await press(h, p.getByTestId('welcome-recover-check'));
    const ready = p.getByTestId('welcome-recover-confirm');
    const wrong = p.getByTestId('welcome-recover-error');
    await Promise.race([ready.waitFor({ timeout: 120_000 }), wrong.waitFor({ timeout: 120_000 })]);
    if (await wrong.isVisible()) throw new Error(`Recovering failed, saying: ${(await wrong.textContent())?.trim()}`);
    const found = await p.getByTestId('welcome-recover-found').textContent().catch(() => null);
    await press(h, p.getByTestId('welcome-recover-go'));
    await p.getByTestId('welcome-signed-in').waitFor({ timeout: 120_000 });
    return { said: found?.trim() };
  },
  async removeDevice(h, { device }) {
    const p = await h.page();
    await atYou(h, p);
    await p.getByTestId(`device-row:${String(device)}`).getByRole('button').first().click({ timeout: PACE });
    await press(h, p.getByTestId(`remove-device:${String(device)}`));
    await press(h, p.getByTestId('remove-device-confirm'));
    await p.getByTestId('remove-device-dialog').waitFor({ state: 'detached', timeout: 60_000 });
    await outOfSettings(h, p);
    return { said: `${String(device)} removed` };
  },

  // Who is in the workspace, and what they may do.

  async setRole(h, { who, to }) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId(`person:${String(who)}`));
    await p.getByTestId('member-role').selectOption(String(to), { timeout: PACE });
    if (to === 'owner') await press(h, p.getByTestId('ask').getByRole('button', { name: 'Transfer ownership' }));
    await p.waitForFunction((t) => {
      const e = document.querySelector('[data-testid="member-role"]');
      return (e instanceof HTMLSelectElement ? e.value : e?.textContent?.trim()) === t;
    }, String(to), { timeout: 30_000 });
    await press(h, p.getByTestId('member-back'));
    await outOfSettings(h, p);
    return { said: `${String(who)} is ${String(to)}` };
  },
  async takeOut(h, { who }) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId(`person:${String(who)}`));
    await press(h, p.getByTestId('member-remove'));
    await press(h, p.getByTestId('ask').getByRole('button', { name: 'Remove' }));
    await p.getByTestId(`person:${String(who)}`).waitFor({ state: 'detached', timeout: 30_000 });
    await outOfSettings(h, p);
    return { said: `${String(who)} taken out` };
  },
  async leave(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId('menu-leave-workspace'));
    await press(h, p.getByTestId('ask').getByRole('button', { name: 'Leave' }));
    await p.getByTestId('device-removed').waitFor({ timeout: 60_000 });
    await outOfSettings(h, p);
    return { said: 'left' };
  },
  /** A workspace they are out of joined again, by its own Join again and the new link they were sent. */
  async rejoin(h, { link }) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId('rejoin'));
    const dialog = p.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-invitation').fill(String(link));
    await press(h, dialog.getByTestId('add-workspace-submit'));
    const failed = dialog.getByRole('alert');
    await Promise.race([dialog.waitFor({ state: 'detached', timeout: 120_000 }), failed.waitFor({ timeout: 120_000 })]);
    if (await failed.isVisible().catch(() => false)) throw new Error(`Joining again failed, saying: ${(await failed.textContent())?.trim()}`);
    await p.getByTestId('device-removed').waitFor({ state: 'detached', timeout: 60_000 });
    await outOfSettings(h, p);
    return { said: 'joined again' };
  },
  /** Its copy on this device taken away, its folder too. */
  async removeCopy(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId('menu-remove-workspace'));
    const ask = p.getByTestId('ask');
    await ask.waitFor({ timeout: PACE });
    if (await ask.getByTestId('ask-check').isVisible()) await ask.getByTestId('ask-check').check();
    await press(h, ask.getByRole('button', { name: 'Remove this device' }));
    await ask.waitFor({ state: 'detached', timeout: 30_000 });
    await p.waitForTimeout(2_000);
    await outOfSettings(h, p);
    h.at = undefined;
    return { said: 'its copy removed' };
  },
  /** A device given up for now: what is on it stays, and whoever opens it next is asked who they are. */
  async signOut(h) {
    const p = await h.page();
    await atYou(h, p);
    await press(h, p.getByTestId('device-sign-out'));
    const dialog = p.getByTestId('sign-out-dialog');
    await press(h, dialog.getByTestId('sign-out-confirm'));
    await p.getByRole('dialog', { name: 'Welcome to Kuraa' }).waitFor({ timeout: 60_000 });
    return { said: 'signed out' };
  },
  /** And theirs again: chosen by name among those who used it. */
  async signInAgain(h, { called }) {
    const p = await h.page();
    const welcome = p.getByRole('dialog', { name: 'Welcome to Kuraa' });
    await press(h, welcome.getByTestId('welcome-existing'));
    await press(h, welcome.getByTestId(`who-is:${String(called)}`));
    await welcome.waitFor({ state: 'detached', timeout: 60_000 });
    await p.locator('[data-testid="workspace-name"], [data-testid="show-navigation"]').first().waitFor({ state: 'attached', timeout: 60_000 });
    return { said: `${String(called)} again` };
  },
  /** A link made and its words said aloud, the dialog left open while someone types them (`wordsTaken`). */
  async sayWords(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId('invite-button'));
    const dialog = p.getByTestId('invite');
    await press(h, dialog.getByTestId('invite-create'));
    // Through a server, the words are shown only if asked for (0850).
    const words = dialog.getByTestId('pairing-code');
    const ask = dialog.getByTestId('invite-words');
    await words.or(ask).first().waitFor({ timeout: 60_000 });
    if (await ask.isVisible()) await press(h, ask);
    await words.waitFor({ timeout: 60_000 });
    return { made: (await words.textContent())!.trim() };
  },
  /** Who joined by them is said there. */
  async wordsTaken(h) {
    const p = await h.page();
    const dialog = p.getByTestId('invite');
    const handed = dialog.getByTestId('invite-handed');
    try {
      await p.locator('[data-testid="invite-handed"][data-state="in"]').waitFor({ timeout: 60_000 });
      return { said: (await handed.textContent())?.replace(/\s+/g, ' ').trim() };
    } finally {
      await dialog.getByRole('button', { name: 'Done' }).click({ timeout: PACE }).catch(() => undefined);
      await outOfSettings(h, p);
    }
  },
  /** A server taken out of the workspace: it stops, and deletes its copy. */
  async takeServerOut(h, { called }) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId(`server:${String(called)}`));
    await press(h, p.getByTestId('member-remove'));
    await press(h, p.getByTestId('ask').getByRole('button', { name: 'Remove' }));
    await p.getByTestId(`server:${String(called)}`).waitFor({ state: 'detached', timeout: 30_000 });
    await outOfSettings(h, p);
    return { said: `${String(called)} taken out` };
  },
  /** That this device is out of the workspace is said to its person. */
  async toldOut(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    await p.getByTestId('device-removed').waitFor({ timeout: 60_000 });
    const said = (await p.getByTestId('device-removed').textContent())?.replace(/\s+/g, ' ').trim();
    await outOfSettings(h, p);
    return { said };
  },
  /** The newest link of theirs that still works, revoked. */
  async revokeLink(h) {
    const p = await h.page();
    await atWorkspace(h, p);
    await press(h, p.getByTestId('invite-button'));
    const dialog = p.getByTestId('invite');
    await press(h, dialog.getByTestId('invite-links-open'));
    await press(h, dialog.getByTestId('invite-links-active').locator('[data-testid^="revoke:"]').first());
    await dialog.getByTestId('invite-links-revoked').waitFor({ timeout: 30_000 });
    await press(h, dialog.getByTestId('invite-links-back'));
    await press(h, dialog.getByRole('button', { name: 'Cancel' }));
    await outOfSettings(h, p);
    return { said: 'revoked' };
  },

  /** A server paired with them, by the words it shows. */
  async pairServer(h, { words }) {
    const p = await h.page();
    await atYou(h, p);
    await press(h, p.getByTestId('your-servers-pair-open'));
    await p.getByTestId('your-servers-words').fill(String(words));
    await press(h, p.getByTestId('your-servers-pair-submit'));
    const row = p.locator('[data-testid="settings-your-servers"] [data-testid^="your-server:"]').first();
    await row.waitFor({ timeout: 90_000 });
    const said = (await row.textContent())?.replace(/\s+/g, ' ').trim();
    await outOfSettings(h, p);
    return { said };
  },

  // With a browser alone, at a server's own page.

  /** An account made on the server: an address proved by a passcode it mails (`code`, once it has come), and a passkey. */
  async askForAccount(h, { email }) {
    const p = await h.page();
    // A passkey authenticator of this browser's own: a laptop's, unlocked by its owner's touch.
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } as never });
    await p.goto(`${h.url}/auth/`);
    await press(h, p.getByTestId('auth-new-account'));
    await p.getByTestId('auth-email').fill(String(email));
    await press(h, p.getByTestId('auth-send-passcode'));
    await p.getByTestId('auth-passcode').waitFor({ timeout: PACE });
    return { said: 'asked for a passcode' };
  },
  async makeAccount(h, { code, called }) {
    const p = await h.page();
    await p.getByTestId('auth-passcode').fill(String(code));
    await press(h, p.getByTestId('auth-passcode-go'));
    await p.getByTestId('auth-name').fill(String(called));
    await press(h, p.getByTestId('auth-make-account'));
    await p.getByTestId('auth-saved').check({ timeout: 60_000 });
    await press(h, p.getByTestId('auth-recovery-continue'));
    await p.getByRole('heading', { name: `Welcome, ${String(called)}` }).waitFor({ timeout: 60_000 });
    return { said: 'account made' };
  },
  async signInAtServer(h) {
    const p = await h.page();
    await p.goto(`${h.url}/auth/`);
    await press(h, p.getByTestId('auth-passkey'));
    const wrong = p.getByRole('alert').filter({ hasText: /\S/ });
    await p.locator('[data-testid="workspace-name"], [data-testid="no-workspace"]').or(wrong).first().waitFor({ timeout: 90_000 });
    if (await wrong.first().isVisible()) throw new Error(`Signing in failed, saying: ${(await wrong.first().textContent())?.trim()}`);
    return { said: 'signed in' };
  },
  async signOutAtServer(h) {
    const p = await h.page();
    await atYou(h, p);
    await press(h, p.getByTestId('sign-out'));
    await p.waitForURL(/\/auth\//, { timeout: 60_000 });
    return { said: 'signed out' };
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
