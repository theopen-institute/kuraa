// What Kuraa Khaani's page half knows of the workspace (0570): which folders are projects, for their marks in the file
// tree, their menus, and which folders the dashboard is offered for. Asked as it comes into use, and again whenever its
// host half says something changed.
import { shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE } from '@kuraa-writer/coding/contract';
import { MAKE_PROJECT, PROJECT_CODE, PROJECTS } from './routes.js';
import { S } from './strings.js';

export const projects = shallowRef<ReadonlySet<string>>(new Set());
/** Each project's code (step 2), by its folder: its codes are those under it. */
export let projectCodes: Readonly<Record<string, string>> = {};

/** The project a document is in (the deepest, where one is in another), or null. */
export function projectOf(path: string): string | null {
  let best: string | null = null;
  for (const f of projects.value) if (path.startsWith(`${f}/`) && (best === null || f.length > best.length)) best = f;
  return best;
}

let asked = 0;
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(PROJECTS);
    if (n !== asked) return;
    projectCodes = r.codes;
    const next = new Set(r.projects);
    if (next.size !== projects.value.size || [...next].some((p) => !projects.value.has(p))) {
      projects.value = next;
      ctx.files.marksChanged();
    }
  } catch {
    // Said where it matters: the dashboard, when shown, asks for itself.
  }
}

/** A project just made or unmade here, at once (the host's word follows). */
export function projectKnown(ctx: PageContext, folder: string, is: boolean): void {
  const next = new Set(projects.value);
  if (is) next.add(folder);
  else next.delete(folder);
  projects.value = next;
  ctx.files.marksChanged();
}

/**
 * A project's code made (step 2): a code named as its folder, at the codebook's top, its codes to be made under it; null
 * where Coding is not in use, or the code was not made (Coding said why).
 */
export async function makeProjectCode(ctx: PageContext, folder: string): Promise<string | null> {
  const codebook = ctx.service(CODEBOOK_SERVICE);
  if (!codebook) return null;
  await codebook.ready();
  const id = await codebook.add(folder.slice(folder.lastIndexOf('/') + 1));
  if (id) await setProjectCode(ctx, folder, id);
  return id;
}

/** A project's code set (null: none). */
export async function setProjectCode(ctx: PageContext, folder: string, code: string | null): Promise<void> {
  await ctx.route(PROJECT_CODE, { body: { folder, code } });
  projectCodes = code ? { ...projectCodes, [folder]: code } : Object.fromEntries(Object.entries(projectCodes).filter(([f]) => f !== folder));
}

/** A folder made a project, with a code of its own where Coding is in use: shown as its dashboard at once. */
export async function makeProject(ctx: PageContext, folder: string, fresh = false): Promise<void> {
  try {
    await ctx.route(MAKE_PROJECT, { body: { folder, ...(fresh ? { new: true } : {}) } });
    await makeProjectCode(ctx, folder);
    projectKnown(ctx, folder, true);
    ctx.files.changed();
    if (!ctx.window.showFolder(folder, 'khaani:dashboard')) ctx.notify(S.made(folder.slice(folder.lastIndexOf('/') + 1)));
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

export function forget(): void {
  asked++;
  projects.value = new Set();
  projectCodes = {};
}
