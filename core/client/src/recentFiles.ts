// The files opened lately (0953): each file shown in the active pane, by workspace, on this device, most recent first,
// for Go to file to list first before anything is typed (`ctx.files.recent()`, kuraa.page.files 1.5). Kept in the
// page's own storage (a browser's, the desktop app's webview's), as it is this device's habit, not the workspace's:
// never synced, and a workspace's are its own. A file renamed as it is shown is shown again by its new name, so noted
// so; one renamed elsewhere, or deleted, is let go of (only those the workspace still has are listed).
import { browserStorage, type BrowserStore } from '@kuraa-writer/feature-kit/storage';

/** The most kept for a workspace. */
export const RECENT_KEPT = 20;

const keyOf = (workspace: string) => `kuraa.recent:${workspace}`;

export class RecentFiles {
  constructor(private readonly store: () => BrowserStore = () => browserStorage().local) {}

  /** The workspace's, most recent first. */
  read(workspace: string): string[] {
    try {
      const v = JSON.parse(this.store().get(keyOf(workspace)) ?? '[]') as unknown;
      return Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string').slice(0, RECENT_KEPT) : [];
    } catch {
      return [];
    }
  }

  /** A file shown: first, once. */
  shown(workspace: string, path: string): void {
    const now = this.read(workspace);
    if (now[0] === path) return;
    this.write(workspace, [path, ...now.filter((p) => p !== path)]);
  }

  /**
   * Those to list (`ctx.files.recent()`): the workspace's, but for the one shown now, and those it no longer has.
   */
  listed(workspace: string, shown: string | null, has: (path: string) => boolean): string[] {
    return this.read(workspace).filter((p) => p !== shown && has(p));
  }

  private write(workspace: string, paths: string[]): void {
    try {
      this.store().set(keyOf(workspace), JSON.stringify(paths.slice(0, RECENT_KEPT)));
    } catch {
      // A store that is full or refused: nothing kept, Go to file lists by name as before.
    }
  }
}
