// One person's hands (dev/people): a real browser on their own device's Kuraa, in that device's network namespace, doing
// one act at a time as it is told (acts.ts), through the page alone. It is told by a socket in the file system, which the
// namespaces share: POST /act {act, args}, /glance (what the page shows now, touching nothing), /shot (a picture and the
// page as a screen reader has it), /quit.
//
//   node --import tsx dev/people/hands.ts <name> <socket> <url> <chromium|webkit> <desk|phone> <evidence folder> <seed> <profile> [<token>]
//   with a token, the page is the desktop app's (its bridge, `window.kuraa`, gives the hub's address and code)
import { chromium, devices, webkit, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { acts, perform, type Hands } from './acts.js';
import { marksIn, rngOf } from './words.js';

const [name, socket, url, engine, size, evidence, seed, profile, appToken] = process.argv.slice(2) as [string, string, string, string, string, string, string, string, string?];
const phone = size === 'phone';
mkdirSync(evidence, { recursive: true });
rmSync(socket, { force: true });

let context: BrowserContext | null = null;
let page: Page | null = null;
/** What the page said went wrong since last asked. */
let errors: string[] = [];
/** Requests the page made that were answered 500 and up, since last asked. */
let failed: string[] = [];

/** The page, opened where it is not; a browser that dies as it opens (the machine short of memory) opened once more. */
const openPage = (): Promise<Page> => (page && !page.isClosed() ? Promise.resolve(page) : newPage().catch(() => {
  context = page = null;
  return newPage();
}));

async function newPage(): Promise<Page> {
  // Its profile a folder of the device's: what a page stored is there the next time the browser is opened, as anyone's.
  if (!context) {
    const looks = phone ? { ...devices['iPhone 15'], reducedMotion: 'reduce' as const } : { viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' as const };
    const { defaultBrowserType: _, ...o } = { defaultBrowserType: '', ...looks };
    context = await (engine === 'webkit' ? webkit.launchPersistentContext(profile, o) : chromium.launchPersistentContext(profile, { ...o, args: ['--no-sandbox', '--disable-dev-shm-usage'] }));
    context.once('close', () => (context = page = null));
  }
  // It opens with an empty tab of its own, closed once ours is there: with no tab at all it would end.
  const empty = context.pages();
  page = await context.newPage();
  for (const e of empty) await e.close().catch(() => undefined);
  // tsx keeps each function's name by a helper of its own, which what is sent to the page asks for too.
  await page.addInitScript({ content: 'globalThis.__name ??= (f) => f;' });
  // What is copied is kept where an act can read it: a browser no one looks at has no clipboard to paste from.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void ((window as unknown as { copied: string }).copied = t) } });
  });
  if (appToken) {
    await page.addInitScript(({ url, token }) => {
      const nothing = async () => undefined;
      (window as unknown as { kuraa: unknown }).kuraa = { config: () => ({ hostUrl: url, token, name: '', email: '', managesHost: true }), openFolder: nothing, leave: nothing, home: nothing, join: async () => null };
    }, { url, token: appToken });
  }
  page.on('pageerror', (e) => {
    // WebKit's word for a request a reload cut short, which the page caught (as the browser specs' pageErrors.ts).
    if (!/due to access control checks/.test(e.message)) errors.push(e.stack?.split('\n').slice(0, 4).join(' | ') || e.message);
  });
  page.on('console', (m) => {
    // A request that failed is said by the browser itself, offline as much as not: the page's own errors alone.
    if (m.type() === 'error' && !/Failed to load resource|WebSocket connection|ERR_|access control checks/i.test(m.text())) errors.push(`console: ${m.text().slice(0, 400)}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 500) failed.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  return page;
}

const hands: Hands = {
  name,
  url,
  phone,
  r: rngOf(Number(seed)),
  page: openPage,
  async close() {
    await page?.close().catch(() => undefined);
    page = null;
  },
};

async function shot(as: string): Promise<{ png: string; tree: string }> {
  const png = join(evidence, `${as}.png`);
  const tree = join(evidence, `${as}.yml`);
  if (page && !page.isClosed()) {
    await page.screenshot({ path: png, timeout: 10_000 }).catch((e: Error) => writeFileSync(`${png}.txt`, e.message));
    writeFileSync(tree, await page.locator('body').ariaSnapshot({ timeout: 10_000 }).catch((e: Error) => `none: ${e.message}`));
  }
  return { png, tree };
}

/** What a person would see at a look, without touching anything. */
async function glance() {
  const said = { errors, failed };
  errors = [];
  failed = [];
  if (!page || page.isClosed()) return { open: false, ...said };
  const seen = await Promise.race([
    page.evaluate(() => {
      const editor = document.querySelector('[data-testid="editor"]');
      return {
        status: document.querySelector('[data-testid="status"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        workspace: document.querySelector('[data-testid="workspace-name"]')?.textContent?.trim() ?? null,
        path: document.querySelector('[role="treeitem"][aria-current="page"]')?.getAttribute('data-path') ?? null,
        // An alert, or a banner over the page: what the app thinks its person must know. Not one that only informs, nor what is said for a screen reader alone, a pixel wide.
        alerts: [...document.querySelectorAll('[role="alert"], .banner:not(.info)')].filter((e) => !e.closest('[data-testid="notice"]') && e.getBoundingClientRect().width > 2).filter((e) => !!(e as HTMLElement).offsetParent || getComputedStyle(e).position === 'fixed').map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean),
        text: editor?.textContent ?? null,
      };
    }),
    // A page that does not answer within so long is one its person sees frozen.
    new Promise<null>((r) => setTimeout(() => r(null), 8_000)),
  ]);
  if (!seen) return { open: true, frozen: true, ...said };
  const { text, ...rest } = seen;
  return { open: true, ...rest, marks: text === null ? null : marksIn(text), ...said };
}

/** After something went wrong: what is still open over the page closed, as anyone would before going on. */
let wrong = false;
async function tidy(): Promise<void> {
  if (!wrong || !page || page.isClosed()) return;
  wrong = false;
  const over = page.locator('[role="dialog"], [data-testid="context-menu"], [data-testid="ask"]').filter({ visible: true });
  for (let i = 0; i < 5 && (await over.count()); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  // The welcome closes for no key, and is no one's way to be stuck.
  if (await over.count() && !(await page.getByRole('dialog', { name: 'Welcome to Kuraa' }).isVisible())) await page.reload({ timeout: 30_000 });
}

/** Whether the app was ever to be open in it: before, an empty page is where someone begins. */
let begun = false;
/** One act at a time, as one person does them. */
let last: Promise<unknown> = Promise.resolve();
async function act(what: string, args: Record<string, unknown>) {
  const fn = acts[what];
  if (!fn) return { ok: false, said: `no act ${what}: ${Object.keys(acts).join(', ')}`, ms: 0 };
  const t0 = Date.now();
  try {
    await tidy().catch(() => undefined);
    // The app never came to its page (its browser died as it was opened): opened first, as anyone would.
    if (begun && page?.url() === 'about:blank' && what !== 'openApp' && what !== 'closeApp') await perform(hands, 'openApp', {});
    begun ||= what === 'openApp';
    const done = await perform(hands, what, args);
    return { ok: true, ms: Date.now() - t0, ...done };
  } catch (e) {
    wrong = true;
    return { ok: false, ms: Date.now() - t0, said: (e as Error).message.replace(/\x1b\[\d+m/g, '').split('\n').slice(0, 40).join('\n'), ...((e as { done?: object }).done ?? {}) };
  }
}

createServer((req, res) => {
  let body = '';
  req.on('data', (c: Buffer) => (body += c.toString()));
  req.on('end', () => {
    const answer = (v: unknown) => res.setHeader('content-type', 'application/json').end(JSON.stringify(v));
    const wrong = (e: unknown) => res.writeHead(500).end(JSON.stringify({ error: (e as Error).message }));
    const asked = body ? (JSON.parse(body) as { act?: string; args?: Record<string, unknown>; as?: string }) : {};
    if (req.url === '/glance') return void glance().then(answer, wrong);
    if (req.url === '/shot') return void shot(asked.as ?? 'now').then(answer, wrong);
    if (req.url === '/act') return void (last = last.then(() => act(asked.act ?? '', asked.args ?? {})).then(answer, wrong));
    if (req.url === '/quit') return void Promise.resolve(context?.close()).finally(() => (answer({}), setTimeout(() => process.exit(0), 100)));
    res.writeHead(404).end('{}');
  });
}).listen(socket, () => console.log(`hands ready: ${name}`));
process.once('SIGTERM', () => void Promise.resolve(context?.close()).finally(() => process.exit(0)));
