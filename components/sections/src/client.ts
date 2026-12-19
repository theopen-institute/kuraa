// Sections' page part (0685): a section's folder marked `section` (kuraa.file-marks 1.1), which the file tree draws as a
// heading over what is in it; a folder made a section, or an ordinary folder again, from its menu (a folder kind,
// 0608); a new section made from the top level's menu (＋) or a folder's (New section…). It draws nothing itself: how a
// section looks is the surface's that shows it. Each a contribution to its point (0417 §3).
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files.
import { shallowRef } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, SHELL_MENUS_2, type FeatureMenuItem, type FileMark, type PageContext } from '@kuraa-writer/page-kit';
import { MAKE_SECTION, SECTIONS, UNMAKE_SECTION } from './routes.js';
import { S } from './strings.js';

/** The folders that are sections, as the host half last said. */
const sections = shallowRef<ReadonlySet<string>>(new Set());
let asked = 0;

async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(SECTIONS);
    if (n !== asked) return;
    const same = r.folders.length === sections.value.size && r.folders.every((f) => sections.value.has(f));
    if (!same) {
      sections.value = new Set(r.folders);
      ctx.files.marksChanged();
    }
  } catch {
    // Nothing marked: the folders are drawn as folders.
  }
}

function forget(): void {
  asked++;
  sections.value = new Set();
}

/** A folder known to be a section, or no longer one, at once: its mark drawn without waiting for the host to say. */
function known(ctx: PageContext, folder: string, is: boolean): void {
  const next = new Set(sections.value);
  if (is) next.add(folder);
  else next.delete(folder);
  sections.value = next;
  ctx.files.marksChanged();
}

/** Whether a route refused a new folder's name as taken (its RouteError's code). */
const taken = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'conflict';

/** A folder made a section; false where a new one's name was taken (said by whoever asked it, not here). */
async function make(ctx: PageContext, folder: string, fresh = false): Promise<boolean> {
  try {
    await ctx.route(MAKE_SECTION, { body: { folder, ...(fresh ? { new: true } : {}) } });
    known(ctx, folder, true);
    ctx.files.changed();
  } catch (e) {
    if (fresh && taken(e)) return false;
    ctx.notify(ctx.explain(e).text, 'warn');
  }
  return true;
}

async function unmake(ctx: PageContext, folder: string): Promise<void> {
  try {
    await ctx.route(UNMAKE_SECTION, { query: { folder } });
    known(ctx, folder, false);
    ctx.files.changed();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

/** New section…, in a folder ('' the top level): its name asked, a folder of that name made there, a section. */
const create = (ctx: PageContext, parent: string): FeatureMenuItem => ({
  label: S.create,
  testid: 'context:create-section',
  makes: true,
  run: () => void (async () => {
    let asked = S.createAsk;
    let name: string | undefined = '';
    while ((name = (await ctx.window.ask(asked, name, S.createOk))?.trim().replace(/^\/+|\/+$/g, ''))) {
      if (await make(ctx, parent ? `${parent}/${name}` : name, true)) return;
      asked = S.createTaken(name);
    }
  })(),
});

export const sectionsPage = definePage('sections', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      contribute(SHELL_MENUS_2, {
        fileMenu(path): FeatureMenuItem[] {
          if (path === '/') return [create(ctx, '')];
          const folder = path.replace(/\/+$/, '');
          if (!path.endsWith('/') || !folder) return [];
          if (sections.value.has(folder)) {
            return [{ label: S.unmake, testid: 'context:unmake-section', folderKind: 'unmake', run: () => void unmake(ctx, folder) }, create(ctx, folder)];
          }
          return [{ label: S.make, testid: 'context:make-section', folderKind: 'make', run: () => void make(ctx, folder) }, create(ctx, folder)];
        },
      }),
      // A fact, not a look (0417 §6): the file tree draws a section as a heading; another surface, as headings are drawn there.
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          if (!path.endsWith('/')) return null;
          const folder = path.replace(/\/+$/, '');
          return sections.value.has(folder) ? { label: S.mark, section: true, testid: `mark:section:${folder}` } : null;
        },
      }),
    ],
    close: forget,
  };
});

// Its manifest's page module (0333): the feature's page part.
export default sectionsPage;
