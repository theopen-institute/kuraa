// Your personal backups of the open workspace, as the page's service (0422: `kuraa.backups` 1.0), for the panel a
// feature draws (sync-git's, in Settings › Components › You): the host's `/api/backups`, read every few seconds while a
// panel listens, and as each change returns it. The credential a backup signs in with is entered in the core's own row
// (0298), drawn where the panel says, so what is typed there never passes through a component.
import { createApp } from 'vue';
import type { Backups, BackupService } from '@kuraa-writer/feature-kit/client';
import type { HostApi } from './api.js';
import SiteCredential from './SiteCredential.vue';

/** How often they are read again while a panel listens: how each stands changes as they sync. */
const READ_MS = 3000;

export interface PageBackups {
  /** The service, as components are given it. */
  service: BackupService;
  /** Another workspace opened: those listening told none, then its own. */
  workspaceChanged(): void;
}

export function pageBackups(api: () => HostApi): PageBackups {
  /** As last read, and from which workspace's host. */
  let said: { of: HostApi; backups: Backups | null } | null = null;
  const listeners = new Set<(backups: Backups | null) => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  const now = () => (said && said.of === api() ? said.backups : null);
  function tell() {
    const b = now();
    for (const fn of [...listeners]) {
      try {
        fn(b);
      } catch (e) {
        console.error('[kuraa] a component failed on the backups changing', e);
      }
    }
  }
  function take(of: HostApi, backups: Backups | null) {
    // An answer from a workspace no longer open is not this one's.
    if (of !== api()) return;
    said = { of, backups };
    tell();
  }
  async function read() {
    const of = api();
    // Not reached for a while: what was read last stays.
    take(of, await of.backups().catch(() => (said?.of === of ? said.backups : null)));
  }
  async function change(fn: (of: HostApi) => Promise<Backups>): Promise<Backups> {
    const of = api();
    const backups = await fn(of);
    take(of, backups);
    return backups;
  }
  const service: BackupService = {
    now,
    onChange(fn) {
      listeners.add(fn);
      if (!timer) {
        void read();
        timer = setInterval(() => void read(), READ_MS);
      }
      return () => {
        listeners.delete(fn);
        if (listeners.size || !timer) return;
        clearInterval(timer);
        timer = null;
      };
    },
    add: (kind, address) => change((of) => of.addBackup(kind, address)),
    remove: (name) => change((of) => of.removeBackup(name)),
    mountCredential(element, name) {
      const b = now();
      const backup = b?.backups.find((x) => x.name === name);
      // Only one of its kind's that signs in, and only by site: an https address (over SSH, the person's own key).
      if (!backup || !b!.kinds.find((k) => k.key === backup.kind)?.credential || !/^https?:\/\//i.test(backup.url)) return () => undefined;
      const app = createApp(SiteCredential, { api: api(), url: backup.url, component: backup.kind });
      app.mount(element);
      return () => app.unmount();
    },
  };
  return {
    service,
    workspaceChanged() {
      tell();
      if (timer) void read();
    },
  };
}
