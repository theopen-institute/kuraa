// Files renamed or moved, and the tabs that show them (App.vue's): a rename made here followed by its tabs once the
// host has answered, and kept where it is going meanwhile; one cut off unanswered settled by the next file list; a
// file shown renamed or deleted elsewhere followed once its room says so (0136, 0178). The edits its room had that the
// host never did are carried to the room at its new path by the core's rooms (rooms.ts).
import { computed } from 'vue';
import { ApiError } from './api.js';
import { wentOf } from './hostApi.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';
import { scopeKind } from './workspaceScope.js';

/**
 * Renames and moves made here that the host has not answered yet: their tabs follow them once it has (filesApi),
 * and are kept where they are going meanwhile, so a page reloaded (or closed) before the answer finds them there.
 * Kept only once answered, a new document's tab (left, its file named after its title) was closed by a reload just
 * after, as a file gone, the person back at a blank page; or not, by whether the answer came first.
 */
/** A rename or move asked of the host: `cut` once its request is cut off unanswered. */
export interface Renaming { from: string; to: string; cut?: boolean }
/** The renames on their way, the open workspace's (1000 R6): another's panes are kept, and its file list settles, without them. */
const RENAMING = scopeKind('the renames on their way', () => new Set<Renaming>());

/**
 * Takes the window's shared state (0635): the host, its files by path, the panes; the file list asked again, and the
 * tabs following a rename and the panes kept (tabPlaces.ts), late-bound. Gives it the renames on their way.
 */
export function useRenames() {
  const state = useShellState();
  const { api, fileByPath, layout, refreshTree, followRename, keepLayout } = state;

  /** The open workspace's renames on their way (RENAMING). */
  const renaming = () => state.scope.value.of(RENAMING);
  /** Renames whose answer never came, settled by a file list: the tabs follow where it was made; kept as they are where not. */
  function settleCutOff(now: Set<string>, shown: Set<string>) {
    const renaming = state.scope.value.of(RENAMING);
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
      if (!to || fileByPath.value.has(to)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (to && fileByPath.value.has(to)) followRename(from, to);
    else layout.value = L.closeWhere(layout.value, (t) => t.kind === 'file' && t.path === from);
  }

  /**
   * A file shown that the file list no longer has, the list come before its room's word (or its room never opened: it
   * was renamed just then): its editor is gone with it, so the host is asked where it went (1125).
   */
  async function followMissing(path: string) {
    const asked = api.value;
    try {
      await asked.room(path);
    } catch (e) {
      if (asked === api.value && e instanceof ApiError && e.status === 404) await followGone(path, wentOf(e)?.to ?? null);
    }
  }

  /**
   * The host's API as what changes files uses it (navigation, components): a file or folder renamed or moved, its
   * tabs not shown follow it at once (0178); one shown follows its room, which is told (followGone), so what was
   * typed in it on its way to the host goes with it (0136).
   */
  const filesApi = computed(() => {
    const a = api.value;
    return new Proxy(a, {
      get(target, key) {
        if (key === 'renameFile') {
          return async (from: string, to: string, ...rest: unknown[]) => {
            const move: Renaming = { from: from.replace(/\/+$/, ''), to: to.replace(/\/+$/, '') };
            // Followed in the panes of the workspace it was asked in, while they are the ones shown (1000 C1); kept as
            // made in that workspace's panes meanwhile (keepLayout).
            const here = state.scope.value;
            const renaming = here.of(RENAMING);
            renaming.add(move);
            keepLayout();
            try {
              const r = await (target.renameFile as (...args: unknown[]) => Promise<unknown>).call(target, from, to, ...rest);
              renaming.delete(move);
              if (!here.isOpen()) return r;
              const shown = new Set(Object.keys(layout.value.groups).map((g) => layout.value.groups[g]!.shown));
              followRename(move.from, move.to, (t) => t.kind === 'file' && shown.has(t.id));
              return r;
            } catch (e) {
              // Refused by the host: kept as they are. Not answered (the page going away cuts the request off, as it
              // reloads): whether it was made is not known here, so kept as made, for a page that comes next, until
              // the next file list says (settleCutOff).
              if (e instanceof ApiError && e.status) {
                renaming.delete(move);
                if (here.isOpen()) keepLayout();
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
  state.give({ renaming, settleCutOff });
  return { renaming, settleCutOff, followGone, followMissing, filesApi };
}
