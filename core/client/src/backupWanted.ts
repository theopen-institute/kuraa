// A copy of a workspace that was backed up, itself backed up nowhere yet (1077): its host raises it in the device's
// list (1114 §3), and its button, the window's to do, asks for the address of a repository for it, until one is
// added. Which backup is asked for comes with how the workspace syncs (its link), else is asked of its host.
import { computed, type Ref } from 'vue';
import { askText } from './ask.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { WorkspaceLink } from './types.js';

export interface BackupWantedContext {
  link: Readonly<Ref<WorkspaceLink | null | undefined>>;
  /** How the open workspace syncs, asked again: whether a backup is still asked for, with it. */
  loadLink: () => Promise<unknown>;
}

export function useBackupWanted({ link, loadLink }: BackupWantedContext) {
  const { api } = useShellState();
  const backupWanted = computed(() => link.value?.backupWanted ?? null);

  async function addWantedBackup() {
    const { value: host } = api;
    // As the link has it; not read yet (the workspace just gone to for this), as its host says.
    const wanted = backupWanted.value ?? (await host.backups().catch(() => null))?.wanted ?? null;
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
  return { backupWanted, addWantedBackup };
}
