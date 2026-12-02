// Files renamed or moved, and the tabs that show them (App.vue's): a rename made here followed by its tabs once the
// host has answered, and kept where it is going meanwhile; one cut off unanswered settled by the next file list; a
// file shown renamed or deleted elsewhere followed by its editor (0136, 0178); and the edits its room had that the
// host never did, carried to the editor at its new path.
import { computed, shallowRef, type Ref, type ShallowRef } from 'vue';
import { ApiError, type HostApi, type TreeFile } from './api.js';
import type { CarriedEdits } from './Editor.vue';
import * as L from './layout.js';

export interface RenamesContext {
  api: Readonly<Ref<HostApi>>;
  files: Readonly<Ref<TreeFile[]>>;
  layout: ShallowRef<L.Layout>;
  refreshTree: () => Promise<void>;
  /** The tabs, and where the person was in each, follow a file or folder renamed or moved (tab places). */
  followRename: (from: string, to: string, skip?: (t: L.Tab) => boolean) => void;
  /** The panes kept for this browser (with the renames not yet answered as made). */
  keepLayout: () => void;
}

/**
 * Renames and moves made here that the host has not answered yet: their tabs follow them once it has (filesApi),
 * and are kept where they are going meanwhile, so a page reloaded (or closed) before the answer finds them there.
 * Kept only once answered, a new document's tab (left, its file named after its title) was closed by a reload just
 * after, as a file gone, the person back at a blank page; or not, by whether the answer came first.
 */
/** A rename or move asked of the host: `cut` once its request is cut off unanswered. */
export interface Renaming { from: string; to: string; cut?: boolean }

export function useRenames(ctx: RenamesContext) {
  const { api, files, layout, refreshTree, followRename, keepLayout } = ctx;

  const renaming = new Set<Renaming>();
  /** Renames whose answer never came, settled by a file list: the tabs follow where it was made; kept as they are where not. */
  function settleCutOff(now: Set<string>, shown: Set<string>) {
    for (const m of [...renaming]) {
      if (!m.cut) continue;
      renaming.delete(m);
      const made = ![...now].some((p) => p === m.from || p.startsWith(`${m.from}/`));
      if (made) followRename(m.from, m.to, (t) => t.kind === 'file' && shown.has(t.path));
      keepLayout();
    }
  }

  /**
   * A file shown in a pane was renamed (to `to`) or deleted (null), here or on another device, and its room closed:
   * its tabs, in every pane, show it where it went, once the file list has it there (a rename made on this host is
   * said as it starts); else they close.
   */
  async function followGone(from: string, to: string | null) {
    const asked = api.value;
    for (let i = 0; i < 20; i++) {
      await refreshTree();
      if (asked !== api.value) return;
      if (!to || files.value.some((f) => f.path === to)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (to && files.value.some((f) => f.path === to)) followRename(from, to);
    else layout.value = L.closeWhere(layout.value, (t) => t.kind === 'file' && t.path === from);
  }

  /**
   * The host's API as what changes files uses it (navigation, components): a file or folder renamed or moved, its
   * tabs not shown follow it at once (0178); one shown follows its editor, which is told (followGone), so what was
   * typed in it on its way to the host goes with it (0136).
   */
  const filesApi = computed(() => {
    const a = api.value;
    return new Proxy(a, {
      get(target, key) {
        if (key === 'renameFile') {
          return async (from: string, to: string, ...rest: unknown[]) => {
            const move: Renaming = { from: from.replace(/\/+$/, ''), to: to.replace(/\/+$/, '') };
            renaming.add(move);
            keepLayout();
            try {
              const r = await (target.renameFile as (...args: unknown[]) => Promise<unknown>).call(target, from, to, ...rest);
              const shown = new Set(Object.keys(layout.value.groups).map((g) => layout.value.groups[g]!.shown));
              renaming.delete(move);
              followRename(move.from, move.to, (t) => t.kind === 'file' && shown.has(t.id));
              return r;
            } catch (e) {
              // Refused by the host: kept as they are. Not answered (the page going away cuts the request off, as it
              // reloads): whether it was made is not known here, so kept as made, for a page that comes next, until
              // the next file list says (settleCutOff).
              if (e instanceof ApiError && e.status) {
                renaming.delete(move);
                keepLayout();
              } else move.cut = true;
              throw e;
            }
          };
        }
        const v = Reflect.get(target, key, target) as unknown;
        return typeof v === 'function' ? (v as (...args: unknown[]) => unknown).bind(target) : v;
      },
    }) as typeof a;
  });
  /** Edits typed in a file's room before it was renamed or moved, which the host never had: for the editor of the file at its new path. */
  const carriedEdits = shallowRef<{ path: string; edits: CarriedEdits } | null>(null);

  return { renaming, settleCutOff, followGone, filesApi, carriedEdits };
}
