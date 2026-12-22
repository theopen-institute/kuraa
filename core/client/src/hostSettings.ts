// The host's settings as its owner changes them in Settings (decisions 0047,
// 0063, 0084): one copy, made by the window and shared by its Host and
// Components sections (the core's in one, running code's and rendering's on
// their pages in the other, 1007), all applied together, once, as the window closes. No format or
// feature is turned off here (0201): every one the host has is on.
import { computed, reactive, ref, shallowRef } from 'vue';
import type { HubApi, HubSettings, SettingsView } from './api.js';
import type { ComponentOptionsView, ComponentOptionValue } from './hubDevice.js';
import type { FolderPurpose } from './shell.js';
import { S } from './strings.js';

/** The flag that sets each setting, said where a flag overrides it. */
export const FLAGS: Partial<Record<keyof HubSettings, string>> = {
  bootstrap: '--bootstrap', relays: '--relay', runCode: '--engine', environment: '--env',
  allowInstalls: '--allow-installs', memory: '--memory', cpus: '--cpus', disk: '--disk', allowWrite: '--allow-write',
  allowNetwork: '--allow-network', renderWhereCodeRuns: '--render-where-code-runs', runFor: '--run-for', renderFor: '--render-for', dataDir: '--data-dir', workspaces: '--workspaces',
  saveSeconds: '--flush-ms', versionSeconds: '--commit-ms', gitProgram: 'KURAA_GIT',
};

/** Those on a component's page in Settings › Components (1007), by whose: the rest are the core's, in Settings › Host. */
const COMPONENTS_OWN: Partial<Record<keyof HubSettings, string>> = {
  runCode: 'code', environment: 'code', allowInstalls: 'code', runFor: 'code', memory: 'code', cpus: 'code', disk: 'code', allowWrite: 'code', allowNetwork: 'code', dataDir: 'code',
  renderFor: 'render-pandoc', renderWhereCodeRuns: 'render-pandoc',
};

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const empty = (s: string) => (s.trim() === '' ? null : s.trim());

/** Load the host's settings (only where they may be changed here) and keep them as a form. */
export function useHostSettings(hub: HubApi, canChange: boolean, onSaved: () => void) {
  const view = shallowRef<SettingsView | null>(null);
  const loadError = shallowRef<unknown>(null);
  /** Why applying them was refused, if it was. */
  const error = ref('');
  const busy = ref(false);
  const f = reactive({
    bootstrap: '', relays: '', runCode: true, environment: '', allowInstalls: true,
    memory: '', cpus: '', disk: '', allowWrite: false, allowNetwork: false, renderWhereCodeRuns: false, runFor: 'nobody' as 'nobody' | 'own' | 'members', renderFor: 'own' as 'nobody' | 'own' | 'members',
    dataDir: null as string | null, workspaces: null as string | null, saveSeconds: '', versionSeconds: '', gitProgram: true,
  });
  /** The settings as loaded: changed since, they are applied as the window closes. */
  let loaded = '';

  if (canChange) hub.hostSettings.settings().then((v) => {
    const p = v.settings;
    Object.assign(f, {
      bootstrap: p.bootstrap.join('\n'), relays: p.relays.join('\n'), runCode: p.runCode, environment: p.environment ?? '',
      allowInstalls: p.allowInstalls, memory: p.memory ?? '', cpus: p.cpus === null ? '' : String(p.cpus), disk: p.disk ?? '',
      allowWrite: p.allowWrite, allowNetwork: p.allowNetwork, renderWhereCodeRuns: p.renderWhereCodeRuns, runFor: p.runFor ?? 'nobody', renderFor: p.renderFor ?? 'own', dataDir: p.dataDir, workspaces: p.workspaces,
      saveSeconds: p.saveSeconds === null ? '' : String(p.saveSeconds), versionSeconds: p.versionSeconds === null ? '' : String(p.versionSeconds),
      gitProgram: p.gitProgram,
    });
    loaded = JSON.stringify(f);
    view.value = v;
  }, (e: unknown) => {
    loadError.value = e;
  });

  /**
   * The device's components' options (1000 M1: an engine's images), drawn on each one's page in Settings › Components:
   * its owner's, as the rest here, but kept at once as each is changed (0947), not as the window closes.
   */
  const options = shallowRef<ComponentOptionsView | null>(null);
  if (canChange) hub.thisDevice.componentOptions().then((v) => (options.value = v), () => undefined);
  /** An option set, or (null) unset: why it was refused, or null. */
  async function setOption(id: string, name: string, value: ComponentOptionValue | null): Promise<string | null> {
    try {
      options.value = await hub.thisDevice.setComponentOptions(id, { [name]: value });
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  /** The folder being chosen in the page's own picker, if one is: Escape is then the picker's. */
  const pickingFolder = shallowRef<FolderPurpose | null>(null);

  /** Whose the settings changed are, a component by its id, null the core's: where to look for one refused. */
  function changedOf(): Set<string | null> {
    const was = (loaded ? JSON.parse(loaded) : {}) as Record<string, unknown>;
    return new Set((Object.keys(f) as (keyof typeof f)[]).filter((k) => JSON.stringify(f[k]) !== JSON.stringify(was[k])).map((k) => COMPONENTS_OWN[k] ?? null));
  }

  const changed = computed(() => !!view.value && JSON.stringify(f) !== loaded);
  /** Loaded, and its owner's to change here. */
  const editable = computed(() => canChange && !!view.value);
  const flagged = (key: keyof HubSettings) => !!view.value?.fromFlags.includes(key);

  /** Apply the settings (reopening every workspace, and reloading the page); false if refused. */
  async function save(): Promise<boolean> {
    const v = view.value;
    if (!v || busy.value) return false;
    error.value = '';
    busy.value = true;
    try {
      await hub.hostSettings.saveSettings({
        bootstrap: lines(f.bootstrap),
        relays: lines(f.relays),
        runCode: f.runCode,
        environment: f.environment || null,
        memory: empty(f.memory),
        cpus: empty(f.cpus) as unknown as number | null,
        disk: empty(f.disk),
        allowWrite: f.allowWrite,
        allowNetwork: f.allowNetwork,
        allowInstalls: f.allowInstalls,
        renderWhereCodeRuns: f.renderWhereCodeRuns,
        runFor: f.runFor,
        renderFor: f.renderFor,
        dataDir: f.dataDir,
        saveSeconds: empty(f.saveSeconds) as unknown as number | null,
        versionSeconds: empty(f.versionSeconds) as unknown as number | null,
        workspaces: f.workspaces,
        gitProgram: f.gitProgram,
      });
      onSaved();
      return true;
    } catch (e) {
      error.value = S.preferences.couldNotSave((e as Error).message);
      busy.value = false;
      return false;
    }
  }

  return { view, loadError, error, busy, f, changed, editable, flagged, save, options, setOption, pickingFolder, changedOf };
}

export type HostSettingsForm = ReturnType<typeof useHostSettings>;
