// A copy of a workspace that was backed up, itself backed up nowhere yet (1077): one of the window's own that wait
// (the mark and the list, 1114 §1; ownNotifications.ts), with a button that asks for the address of a repository for
// it, until one is added; dismissed here, out of the mark. Which backup is asked for
// comes with how the workspace syncs (its link).
import { computed, type Ref } from 'vue';
import { askText } from './ask.js';
import { useDismissed } from './claims.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { WorkspaceLink } from './types.js';

export interface BackupWantedContext {
  link: Readonly<Ref<WorkspaceLink | null | undefined>>;
  /** How the open workspace syncs, asked again: whether a backup is still asked for, with it. */
  loadLink: () => Promise<unknown>;
}

export function useBackupWanted({ link, loadLink }: BackupWantedContext) {
  const { api, chosen } = useShellState();
  const { isDismissed, dismiss } = useDismissed();
  const key = () => `backup:${chosen.value ?? ''}`;
  const backupWanted = computed(() => link.value?.backupWanted ?? null);
  const backupDismissed = computed(() => isDismissed(key()));

  async function addWantedBackup() {
    const { value: wanted } = backupWanted;
    const { value: host } = api;
    let [asked, address] = [S.copies.backupAddress, ''];
    // Asked again with why, what was typed kept, where it was refused (another workspace's, say).
    while (wanted) {
      address = (await askText(asked, address, S.copies.backUp))?.trim() ?? '';
      if (!address) return;
      try {
        await host.addBackup(wanted.kind, address);
        await loadLink();
        return;
      } catch (e) {
        asked = `${(e as Error).message}\n\n${S.copies.backupAddress}`;
      }
    }
  }
  return { backupWanted, backupDismissed, addWantedBackup, dismissWantedBackup: () => dismiss(key()) };
}
