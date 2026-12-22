// Choosing a folder of the host's settings (0047): where new workspaces go (Settings › Host), where packages and tools are
// kept (Running code's page in Settings › Components). The system's dialog where the app has one for its host (0369), else
// the page's own (FolderPicker), one at a time, known to the Settings window by the form both share.
import { computed } from 'vue';
import type { HostSettingsForm } from './hostSettings.js';
import type { FolderPurpose, Shell } from './shell.js';
import { S } from './strings.js';

export function useFolderChoice(form: HostSettingsForm, shell: () => Shell, purpose: Extract<FolderPurpose, 'workspaces' | 'data'>) {
  const { f, view, pickingFolder } = form;
  /** Where the page's picker starts: at the folder now used. */
  const start = () => (purpose === 'data' ? f.dataDir ?? view.value?.defaultDataDir : f.workspaces ?? view.value?.defaultWorkspaces) ?? null;
  function chosen(path: string) {
    pickingFolder.value = null;
    if (purpose === 'data') f.dataDir = path;
    else f.workspaces = path;
  }
  async function choose() {
    const folder = shell().platform?.get('pick')?.folder;
    if (!folder) {
      pickingFolder.value = purpose;
      return;
    }
    const picked = await folder(purpose);
    if (picked) chosen(picked);
  }
  return {
    /** The page's own picker is open for this one. */
    picking: computed(() => pickingFolder.value === purpose),
    title: purpose === 'data' ? S.preferences.whereData : S.preferences.whereNew,
    start,
    choose,
    chosen,
    cancel: () => {
      pickingFolder.value = null;
    },
  };
}
