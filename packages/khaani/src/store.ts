// What Kuraa Khaani's page half knows of the workspace (0570): which folders are projects, for their marks in the file
// tree, their menus, and which folders the dashboard is offered for. Asked as it comes into use, and again whenever its
// host half says something changed.
import { shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { MAKE_PROJECT, PROJECTS } from './routes.js';
import { S } from './strings.js';

export const projects = shallowRef<ReadonlySet<string>>(new Set());

let asked = 0;
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(PROJECTS);
    if (n !== asked) return;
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

/** A folder made a project: shown as its dashboard at once. */
export async function makeProject(ctx: PageContext, folder: string): Promise<void> {
  try {
    await ctx.route(MAKE_PROJECT, { body: { folder } });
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
}
