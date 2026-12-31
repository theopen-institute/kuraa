// Windows of their own opened again (1137): the desktop app keeps what each shows (its `windowShows`), and gives the
// windows a person had as it last quit to the page they are of, once (`windowsBefore`), which opens each again. A
// browser's windows are its own to bring back.
import { onBeforeUnmount, watch } from 'vue';
import type { Json } from '@kuraa-writer/page-kit';
import type { Shell, WindowOpens } from './shell.js';

export interface OwnWindowsContext {
  shell: Pick<Shell, 'openWindow' | 'windowsBefore' | 'windowShows'>;
  /** What this window was opened for, where it is one of its own. */
  own: { id: string } | null;
  /** The workspaces here by id, once they are known; null until then. */
  workspaces: () => readonly string[] | null;
  /** What this window shows now, and in which workspace; null while nothing another window could show. */
  shown: () => { workspace?: string; shows: Json } | null;
}

export function useOwnWindows(ctx: OwnWindowsContext): void {
  const { shell, own } = ctx;
  if (own) {
    watch(() => {
      const now = ctx.shown();
      return now && JSON.stringify({ id: own.id, ...now });
    }, (now) => {
      if (now) shell.windowShows?.(JSON.parse(now) as WindowOpens);
    }, { immediate: true });
    return;
  }
  if (!shell.windowsBefore) return;
  // Asked again as the window comes in sight: the app gives none to one kept out of sight (started at login, 0244).
  const again = async () => {
    const here = ctx.workspaces();
    if (!here) return;
    for (const o of await shell.windowsBefore!()) if (o.workspace === undefined || here.includes(o.workspace)) shell.openWindow?.(o);
  };
  const seen = () => {
    if (document.visibilityState === 'visible') void again();
  };
  const stop = watch(() => ctx.workspaces() !== null, (known) => known && void again(), { immediate: true });
  document.addEventListener('visibilitychange', seen);
  onBeforeUnmount(() => {
    stop();
    document.removeEventListener('visibilitychange', seen);
  });
}
