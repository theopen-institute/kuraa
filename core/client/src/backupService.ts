// Your personal backups of the open workspace, as the page's service (0422: `kuraa.backups` 1.0), for the panel a
// feature draws (sync-git's, in Settings › Components): the host's `/api/backups`, read as its change feed says they
// changed (0622), or every few seconds while a panel listens where it does not (a host of an earlier release), and as
// each change returns it. The credential a backup signs in with is entered in the core's own row
// (0298), drawn where the panel says, so what is typed there never passes through a component.
//
// Read through the page's query cache (0363, 0497), as Settings' parts read a host: kept under the host it is from, so
// an answer from a workspace no longer open never lands on the one open; read once at a time, for every panel listening.
import { createApp } from 'vue';
import { QueryObserver, type QueryClient } from '@tanstack/vue-query';
import type { Backups, BackupService } from '@kuraa-writer/page-kit';
import type { HostApi } from './api.js';
import { hostQueryKey } from './forApi.js';
import { pollUnlessFed } from './feedSays.js';
import SiteCredential from './SiteCredential.vue';

/** How often they are read again while a panel listens, from a host whose feed does not say: how each stands changes as they sync. */
const READ_MS = 3000;

export interface PageBackups {
  /** The service, as components are given it. */
  service: BackupService;
  /** Another workspace opened: those listening told none, then its own. */
  workspaceChanged(): void;
}

export function pageBackups(api: () => HostApi, client: QueryClient): PageBackups {
  const keyOf = (of: HostApi) => hostQueryKey(of, 'backups');
  // Asked of the host the key is for: not reached for a while, what was read last stays (Query keeps it on an error).
  const options = (of: HostApi) => ({ queryKey: keyOf(of), queryFn: () => of.backups(), refetchInterval: pollUnlessFed(() => of, 'backups', READ_MS), notifyOnChangeProps: ['data' as const] });
  const observer = new QueryObserver<Backups>(client, options(api()));
  const listeners = new Set<(backups: Backups | null) => void>();
  let unsubscribe: (() => void) | null = null;
  const now = () => client.getQueryData<Backups>(keyOf(api())) ?? null;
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
  async function change(fn: (of: HostApi) => Promise<Backups>): Promise<Backups> {
    const of = api();
    const backups = await fn(of);
    // A read begun before the change landed (the feed saying a sync's progress) would otherwise answer after it, with
    // the backups as they were: one removed shown again, until the next change.
    await client.cancelQueries({ queryKey: keyOf(of), exact: true });
    // Under the workspace it was changed in: told, where that is the one open.
    client.setQueryData(keyOf(of), backups);
    return backups;
  }
  const service: BackupService = {
    now,
    onChange(fn) {
      listeners.add(fn);
      // Read now and as they change while anyone listens (the observer reads again while it has a subscriber).
      unsubscribe ??= observer.subscribe(() => tell());
      return () => {
        listeners.delete(fn);
        if (listeners.size || !unsubscribe) return;
        unsubscribe();
        unsubscribe = null;
      };
    },
    add: (kind, address) => change((of) => of.addBackup(kind, address)),
    remove: (name, options) => change((of) => of.removeBackup(name, options?.repository === true)),
    mountCredential(element, name) {
      const b = now();
      const backup = b?.backups.find((x) => x.name === name);
      // Only one of its kind's that signs in, and only by site: an https address (over SSH, the person's own key).
      if (!backup || !b!.kinds.find((k) => k.key === backup.kind)?.credential || !/^https?:\/\//i.test(backup.url)) return () => undefined;
      const app = createApp(SiteCredential, { api: api(), url: backup.url });
      app.mount(element);
      return () => app.unmount();
    },
  };
  return {
    service,
    workspaceChanged() {
      // The open workspace's own answers from now on (read at once, where anyone listens).
      observer.setOptions(options(api()));
      tell();
    },
  };
}
