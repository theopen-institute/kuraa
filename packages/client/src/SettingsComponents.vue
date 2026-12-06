<script lang="ts">
import type { ComponentKind as Kind, ComponentsPlace } from './settingsSections.js';

export type ComponentsAvailable = { n: number; level: 'host' | 'workspace' | 'you' };
/** Who decides (0201, step 1b): the host's operator, the workspace, or you. */
export type ComponentsTier = 'host' | 'workspace' | 'you';
/** The tier shown last, kept while the window is open (Settings closed and opened again shows it). */
let lastTier: ComponentsTier | null = null;
/** The kinds each tier decides about, in order. */
const TIER_KINDS: Record<ComponentsTier, Kind[]> = {
  host: ['formats', 'blocks', 'features'],
  workspace: ['features'],
  you: ['formats', 'features', 'devices'],
};
</script>

<script setup lang="ts">
// Settings › Components (decisions 0083, 0084, 0095, 0104; divided by who decides since 0201, step 1b): a tab
// for each tier, Host, Workspace and You, and in each the kinds of component it decides about (document formats,
// blocks, features, devices) as subheadings, each with only that tier's switches. A component can have settings at every tier; each is in its tier's tab alone, and what one
// tier lacks is said in another's as a note, with a way to the tab that decides it. What each tier holds:
//
// - Host: what the host has and allows, for everyone using it and every
//   workspace on it (its operator's, in the host's settings, shared with Settings
//   › Host and applied with them as the window closes): running code and where;
//   a tool's Download and Remove (anyone's, where the host allows installs). No
//   format or feature is turned off for the host (0201): every one it has is on.
//   Its features are listed by where they are switched (0427: for a workspace,
//   for each person, for each device), each saying what it contributes: the
//   languages, environments, renderers and tools of those that run code (0427
//   §6), in their feature's row, with its downloads; a format's downloads in the
//   format's row.
// - Workspace: on or off for everyone in the open workspace, saved in it at once
//   (a feature, by whoever may change its settings).
// - You: on or off for you alone, on this device (a format's editor, a feature
//   shown or hidden), the host's owner too; and a person's feature (0417 §10),
//   on or off for you in every workspace and with none open, kept with your
//   settings (your personal backup's among them, its panel the open workspace's
//   backups, 0422). A device's feature is in Settings › This device, not here; and
//   neither is listed where the workspace decides.
//
// A level a kind is not switched at shows a dash. A feature's own settings, for
// the workspace or for you, open in a subpanel from its row (or are drawn under
// it, where the feature says so). Which components the host has is
// decided as it starts (--component); what may not be changed here is shown, not
// offered; a feature the workspace has on that this host lacks is said in a row
// of its own. How many are available at the highest level this person switches
// them at is said to the window, for the list (`available`): to the host's owner,
// every one the host has; to whoever may change the workspace's settings, those
// in use beneath the host; to anyone else, those on for them.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import type { FormatEditor } from '@kuraa-writer/format-kit/prosemirror';
import { POINTS, type FeatureStatus } from '@kuraa-writer/feature-kit/client';
import type { ComponentsInfo, CredentialsInfo, HostApi, ToolInfo, ToolsInfo } from './api.js';
import ComponentTool from './ComponentTool.vue';
import { chosenOn, type ActiveFeature, type FeatureChoices, type FeatureRelations } from './features.js';
import type { FeatureScope } from '@kuraa-writer/feature-kit';
import { settingsOf } from './pointsInUse.js';
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
import type { DeviceOverrides } from './you.js';
import DeviceOverride from './DeviceOverride.vue';
import ErrorBanner from './ErrorBanner.vue';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import HelpTip from './HelpTip.vue';
import CredentialRow from './CredentialRow.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';
import { blockRenderers, onBlockRenderers } from './blockDrawings.js';
import { useForApi } from './forApi.js';

const props = defineProps<{
  api: HostApi;
  /** The host's settings, as its owner changes them (shared with Settings › Host). */
  form: HostSettingsForm;
  /** The host's settings may be changed here (its owner, decision 0047). */
  canChangeSettings: boolean;
  /** Goes up when the host says a tool changed. */
  toolsKey?: number;
  /** The open workspace's name: the Workspace column is that workspace's. */
  workspaceName: string | null;
  /** Features (0082) as the open workspace's host has them: on the host, on for the workspace, who may change that. */
  features: FeatureStatus[];
  /** Every client half on for the workspace (hidden or not): for the You column and their parts of Settings. */
  featureParts: ActiveFeature[];
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it. */
  featureRelations: Map<string, FeatureRelations>;
  /** The features you hid, in this browser. */
  hiddenFeatures: string[];
  /** Features that may not be turned off or hidden now (0423 §2: the only surface in use that opens documents). */
  kept?: readonly string[];
  /** The features for you and for this device (0417 §10), with a workspace open or none; which are switched; switching one for you. */
  scopedFeatures?: FeatureStatus[];
  featureChoices?: FeatureChoices;
  setPersonFeature?: (id: string, on: boolean) => void;
  /** Turn a feature on or off for the workspace (the app's: it goes through if Settings closes meanwhile). */
  turnFeature: (id: string, on: boolean) => Promise<void>;
  /** Every editor module, by format id, and the ones you turned off (in this browser). */
  editors: Record<string, FormatEditor>;
  editorsOff: string[];
  /**
   * Your settings kept in step among your computers (0205): which are set differently on this device (0201, step 2,
   * as 0241 shows it), and setting one so or giving that up; in the You tab, for formatting as you type and the
   * features you hid. Absent where they are this device's alone anyway.
   */
  here?: DeviceOverrides | null;
  /** Where to open at (0183): a kind's tab, and one component's own settings, once the host has said it has it. */
  at?: ComponentsPlace | null;
}>();
const emit = defineEmits<{ editorsOff: [ids: string[]]; hiddenFeatures: [ids: string[]]; available: [available: ComponentsAvailable | null]; tier: [tier: ComponentsTier] }>();
const { view, f, editable, flagged } = props.form;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

// ── Subpanels: a feature's settings for the workspace or for you, a credential's.
type Sub = { kind: 'devices' | 'workspace' | 'you' | 'feature-key'; id: string };
const sub = ref<Sub | null>(null);
const featureSub = (s: Sub | null) => !!s && (s.kind === 'workspace' || s.kind === 'you');
const subPart = computed(() => (featureSub(sub.value) ? props.featureParts.find((p) => p.feature.id === sub.value!.id) ?? null : null));
const subPanel = computed(() => {
  const s = sub.value;
  const part = subPart.value;
  if (!s || !part) return null;
  const panel = s.kind === 'workspace' || s.kind === 'you' ? settingsOf(part)[s.kind] : undefined;
  return panel ? { label: panel.label, mount: (el: HTMLElement) => panel.mount(el, { beside: null }) } : null;
});
// A subpanel whose feature went out of use (turned off meanwhile) closes.
watch(subPart, (p) => {
  if (featureSub(sub.value) && !p) sub.value = null;
});


// ── Credentials (0298): your key, pairing or token for each component that asks for one (a device; a feature's,
// under its feature: Zotero's key, a cloud voice's, 0427), in a subpanel (yours alone), the same row for every kind. A credential added or removed
// there shows in its row.
const { value: credentials, load: loadCredentials } = useForApi<CredentialsInfo | null>('credentials', () => props.api, (api) => api.credentials(), () => null);
onMounted(() => window.addEventListener(CREDENTIALS_CHANGED, loadCredentials));
onBeforeUnmount(() => window.removeEventListener(CREDENTIALS_CHANGED, loadCredentials));
type CredentialKind = 'devices';
const credentialsOf = (kind: CredentialKind) => (credentials.value?.credentials ?? []).filter((c) => c.kind === kind);
const isCredentialKind = (k: string): k is CredentialKind => k === 'devices';
/** A feature's credentials (0417's credentials step: Header art's Unsplash key), each opened from its feature's row in You. */
const featureKeys = (feature: string) => (credentials.value?.credentials ?? []).filter((c) => c.kind === 'features' && c.component === feature);
const subCredential = computed(() => {
  const s = sub.value;
  if (s?.kind === 'feature-key') return credentials.value?.credentials.find((c) => c.kind === 'features' && c.name === s.id) ?? null;
  return s && isCredentialKind(s.kind) ? credentialsOf(s.kind).find((c) => c.component === s.id) ?? null : null;
});
const subTitle = computed(() => subCredential.value?.componentLabel ?? subPanel.value?.label ?? '');
/**
 * What features in use keep with a credential (0298: `beside`, the Devices feature's with a device's pairing), drawn
 * below it once one is added, told which component.
 */
const besideCredential = computed(() => {
  const s = sub.value;
  if (!s || !subCredential.value?.account || !isCredentialKind(s.kind)) return [];
  const kind = s.kind;
  return props.featureParts.flatMap((p) => {
    const you = settingsOf(p).you;
    return you?.beside?.includes(kind) ? [{ id: p.feature.id, mount: (el: HTMLElement) => you.mount(el, { beside: { kind, component: s.id } }) }] : [];
  });
});

// ── What the host runs: its components, and the tools it downloads, each under the feature or format it comes with.
const components = shallowRef<ComponentsInfo | null>(null);
const componentsError = shallowRef<unknown>(null);
props.api.components().then((p) => (components.value = p), (e: unknown) => (componentsError.value = e));
const title = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
/** An environment's name, without a '(not sandboxed)' its label may carry: that is shown apart. */
const envName = (label: string) => title(label.replace(/\s*\(not sandboxed\)\s*$/i, ''));
/** Where code runs, as the switch says it: the chosen environment, else the first. */
const shownEnvironment = computed(() => {
  const envs = view.value?.environments ?? [];
  return envs.find((e) => e.id === f.environment) ?? envs[0] ?? null;
});

const tools = shallowRef<ToolsInfo | null>(null);
const toolError = shallowRef<unknown>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Gone: an answer that comes after sets nothing going again. */
let gone = false;
onBeforeUnmount(() => {
  gone = true;
  clearTimeout(timer);
});
const toolBusy = (t: ToolInfo) => t.state === 'downloading' || t.state === 'adding' || t.state === 'removing';
/** How the tools stand; followed while one is being downloaded or removed. */
async function loadTools() {
  clearTimeout(timer);
  try {
    tools.value = await props.api.tools();
    if (!gone && tools.value.tools.some(toolBusy)) timer = setTimeout(() => void loadTools(), 700);
  } catch (e) {
    toolError.value = e;
  }
}
void loadTools();
watch(() => props.toolsKey, () => void loadTools());
async function toolAction(t: ToolInfo, action: 'download' | 'remove') {
  toolError.value = null;
  try {
    await (action === 'download' ? props.api.downloadTool(t.id) : props.api.removeTool(t.id));
  } catch (e) {
    toolError.value = e;
  }
  await loadTools();
}
/** What a feature contributes to running code (0427 §6): its languages, environments, renderers and tools. */
const enginesOf = (id: string) => components.value?.engines.filter((e) => e.feature === id) ?? [];
const environmentsOf = (id: string) => components.value?.environments.filter((e) => e.feature === id) ?? [];
const renderersOf = (id: string) => components.value?.renderers?.filter((r) => r.feature === id) ?? [];
/** A feature's or a format's tools and downloads; those of neither (a format the host no longer shows), after the features. */
const toolsOf = (id: string) => tools.value?.tools.filter((t) => t.component === id) ?? [];
const strayTools = computed(() => (tools.value?.tools ?? []).filter((t) => !t.component || (!featureRows.value.some((x) => x.id === t.component) && !formatRows.value.some((x) => x.id === t.component))));
/** Whether code runs at all, and where: its owner's, said with the features once any gives a language. */
const runsCode = computed(() => !!components.value?.engines.length);

// ── Formats: every one the host has, each on (0201); their editors, yours.
const formatRows = computed(() => components.value?.formats
  ?? view.value?.formats.map((x) => ({ ...x, description: '', extensions: [] as string[] }))
  ?? []);
// ── Blocks (0196, step 12): the block renderers the page has, as components' are added to it.
const blockRows = ref(blockRenderers().map((r) => ({ id: r.id, label: r.label, languages: [...r.languages] })));
const stopBlocks = onBlockRenderers(() => {
  blockRows.value = blockRenderers().map((r) => ({ id: r.id, label: r.label, languages: [...r.languages] }));
});
onBeforeUnmount(stopBlocks);

/** An editor module that does something in the editor, to be turned off (one with only node looks still draws them). */
const edits = (e: FormatEditor) => !!(e.plugins || e.nodeViews || e.views || e.commands || e.help);
function toggleEditor(id: string, on: boolean) {
  emit('editorsOff', on ? props.editorsOff.filter((x) => x !== id) : [...props.editorsOff, id]);
}

// ── Features: every one the host has (0201: none off for the host), on for the workspace, and shown for you; each
// with its own settings, if it has them. And any the workspace has on that this host lacks, said so.
type FeatureRow = { id: string; label: string; description: string; status: FeatureStatus | null; part: ActiveFeature | null; scope: FeatureScope };
const featureRows = computed<FeatureRow[]>(() => {
  const parts = new Map(props.featureParts.map((p) => [p.feature.id, p]));
  const row = (x: FeatureStatus): FeatureRow => ({ id: x.id, label: x.label, description: x.description, status: x, part: parts.get(x.id) ?? null, scope: x.scope ?? 'workspace' });
  const rows: FeatureRow[] = props.features.map(row);
  // The features for you and for this device, with no workspace open too (0417 §10).
  for (const x of props.scopedFeatures ?? []) if (!rows.some((r) => r.id === x.id)) rows.push(row(x));
  // With no workspace open, its owner still sees every feature the host has.
  for (const x of view.value?.features ?? []) if (!rows.some((r) => r.id === x.id)) rows.push({ id: x.id, label: x.label, description: x.description, status: null, part: null, scope: x.scope ?? 'workspace' });
  return rows;
});
/**
 * The features a tier lists (0417 §10): the host every one it has; the workspace those it turns on; you those you hide
 * or show and those for you. A device's is in Settings › This device.
 */
const rowsOf = (t: ComponentsTier) => featureRows.value.filter((x) => t === 'host' || x.scope === 'workspace' || (t === 'you' && x.scope === 'person'));
/** The host's features by where each is switched (0427): for a workspace, for each person, for each device; other tiers' in one. */
const SCOPES: FeatureScope[] = ['workspace', 'person', 'device'];
const groupsOf = (t: ComponentsTier): { scope: FeatureScope | null; rows: FeatureRow[] }[] => (t === 'host'
  ? SCOPES.map((scope) => ({ scope, rows: rowsOf(t).filter((x) => x.scope === scope) })).filter((g) => g.rows.length)
  : [{ scope: null, rows: rowsOf(t) }]);
const choices = computed(() => props.featureChoices ?? { person: {}, device: {} });
const missingFeatures = shallowRef<string[]>([]);
watch(() => [props.api, props.workspaceName] as const, ([api, name]) => {
  missingFeatures.value = [];
  if (name) api.missingFeatures().then((ids) => {
    if (api === props.api) missingFeatures.value = ids;
  }, () => undefined);
}, { immediate: true });
const featureBusy = ref<string | null>(null);
const featureError = ref<string | null>(null);
async function setFeature(x: FeatureRow, on: boolean) {
  featureBusy.value = x.id;
  featureError.value = null;
  try {
    await props.turnFeature(x.id, on);
  } catch (e) {
    featureError.value = S.features.failed(x.label, (e as Error).message);
  } finally {
    featureBusy.value = null;
  }
}
function toggleShown(id: string, shown: boolean) {
  emit('hiddenFeatures', shown ? props.hiddenFeatures.filter((x) => x !== id) : [...props.hiddenFeatures, id]);
}
/** A feature's settings for the workspace drawn in its row instead of a subpanel: mounted once while it is on. */
const inlineMounts = computed(() => {
  const out = new Map<string, (el: HTMLElement) => () => void>();
  for (const part of props.featureParts) {
    const panel = settingsOf(part).workspace;
    if (panel?.inline) out.set(part.feature.id, (el: HTMLElement) => panel.mount(el, { beside: null }));
  }
  return out;
});

/** Each kind the host has any of, with how many, for its tab. */
const kinds = computed(() => {
  const all: [Kind, number][] = [
    ['formats', formatRows.value.length],
    ['blocks', blockRows.value.length],
    ['features', featureRows.value.length + missingFeatures.value.length],
    ['devices', credentialsOf('devices').length],
  ];
  return all.filter(([, n]) => n > 0).map(([id, n]) => ({ id, n, label: S.components.kinds[id] }));
});
/** How many components are available at the highest level this person switches them at; null until the host has said. */
const available = computed<ComponentsAvailable | null>(() => {
  const c = components.value;
  if (!c) return null;
  if (editable.value) return { n: kinds.value.reduce((sum, k) => sum + k.n, 0), level: 'host' };
  // Beneath the host: what it has on (every format, every device of yours); features as the workspace and you have them.
  const below = c.formats.length + (credentials.value?.credentials.filter((x) => x.kind !== 'backups' && x.kind !== 'features').length ?? 0);
  if (props.workspaceName && props.features.some((x) => x.mayChange)) return { n: below + props.features.length, level: 'workspace' };
  return { n: below + props.features.filter((x) => x.on).length, level: 'you' };
});
watch(available, (a) => emit('available', a), { immediate: true });

// ── One tier at a time (0201, step 1b): a tab each; the one chosen last in this window, else the highest this person
// decides at (the host's owner: Host; whoever may change the workspace's settings: Workspace; anyone else: You).
const root = ref<HTMLElement | null>(null);
const owner = computed(() => props.canChangeSettings);
const TIERS: ComponentsTier[] = ['host', 'workspace', 'you'];
const firstTier = computed<ComponentsTier>(() => (owner.value ? 'host' : props.workspaceName && props.features.some((x) => x.mayChange) ? 'workspace' : 'you'));
const chosenTier = ref<ComponentsTier | null>(lastTier);
const tier = computed<ComponentsTier>(() => chosenTier.value ?? firstTier.value);
watch(tier, (t) => emit('tier', t), { immediate: true });
/** The kinds the tier shown decides about, those the host has any of. */
const tierKinds = computed(() => {
  const has = new Map(kinds.value.map((k) => [k.id, k]));
  // The host lists what it has: features it lacks are the workspace's to say. A tier lists only the features it
  // switches (0417 §10: a device's in Settings › This device).
  return TIER_KINDS[tier.value].filter((k) => has.has(k) && !(k === 'features' && !rowsOf(tier.value).length && !(tier.value === 'workspace' && missingFeatures.value.length)));
});
const panelTestId = (kind: Kind) => `components-${kind}`;
function showTier(t: ComponentsTier) {
  if (t !== tier.value) root.value?.closest('.settings-content')?.scrollTo({ top: 0 });
  chosenTier.value = lastTier = t;
  waiting = null;
}
/** Which tier a place names (0183): the one that decides about the kind, a feature's by its settings. */
function tierOf(kind: Kind, id?: string): ComponentsTier {
  if (kind === 'devices') return 'you';
  if (kind === 'features') {
    const settings = settingsOf(id ? props.featureParts.find((p) => p.feature.id === id) : null);
    return settings.you && !settings.workspace ? 'you' : 'workspace';
  }
  return 'host';
}

// ── Opened at a place (0183: a component's link to where something is set): its kind's tab, and the component's
// own settings once the host has said it has it; anything chosen here meanwhile is not taken from the person.
/** A component's own settings, as its row opens them: a feature's for the workspace, else yours; null if none (yet). */
function subAt(kind: Kind, id: string): Sub | null {
  switch (kind) {
    case 'devices': return credentialsOf(kind).some((x) => x.component === id) ? { kind, id } : null;
    case 'features': {
      const settings = settingsOf(props.featureParts.find((p) => p.feature.id === id));
      // A feature with no settings of its own but a credential: the credential's (Header art's picker sends you there).
      const key = featureKeys(id)[0];
      return settings.workspace && !settings.workspace.inline ? { kind: 'workspace', id } : settings.you ? { kind: 'you', id } : key ? { kind: 'feature-key', id: key.name } : null;
    }
    default: return null;
  }
}
if (props.at?.kind) {
  lastTier = tierOf(props.at.kind, props.at.id);
  chosenTier.value = lastTier;
}
let waiting: { kind: Kind; id: string } | null = props.at?.kind && props.at.id ? { kind: props.at.kind, id: props.at.id } : null;
watch([credentials, () => props.featureParts], () => {
  const s = waiting && subAt(waiting.kind, waiting.id);
  if (!s) return;
  waiting = null;
  // A credential is yours: back from it is the You tab.
  if (s.kind === 'feature-key') chosenTier.value = lastTier = 'you';
  sub.value = s;
}, { immediate: true });
watch(sub, () => (waiting = null));
// Another place asked for while Settings is open (a panel's link to another component's key, 0427: References' to its
// provider's): gone to, as one opening Settings is.
watch(() => props.at, (at) => {
  if (!at?.kind) return;
  chosenTier.value = lastTier = tierOf(at.kind, at.id);
  const s = at.id ? subAt(at.kind, at.id) : null;
  if (s?.kind === 'feature-key') chosenTier.value = lastTier = 'you';
  sub.value = s;
  // Its settings not known yet: opened once they are (after the change of `sub` has cleared what was waiting).
  const id = at.id;
  if (!s && id) void nextTick(() => (waiting = { kind: at.kind!, id }));
});
const L = S.components.levels;

// ── Each kind's one column in a tier (0201, step 1b): what that tier switches, or none where it only lists. The host
// lists formats and features it has (every one on); the workspace turns features on; you show or hide them, and have
// formatting as you type.
type Level = 'host' | 'workspace' | 'you' | 'editing';
function columnsFor(kind: Kind): Level[] {
  if (tier.value === 'host') return kind === 'formats' || kind === 'blocks' || kind === 'features' ? [] : ['host'];
  if (tier.value === 'workspace') return ['workspace'];
  return kind === 'formats' ? ['editing'] : ['you'];
}
const heads = computed<Record<Level, { label: string; who: string; about: string }>>(() => ({
  host: owner.value ? { label: L.thisComputer, who: L.thisComputerWho, about: L.thisComputerAbout } : { label: L.host, who: L.hostWho, about: L.hostAbout },
  workspace: { label: L.workspace, who: L.workspaceWho, about: L.workspaceAbout },
  // Yours: in this browser, or on every device of yours where they follow you (0205), or this device's where set differently here (0241).
  you: { label: L.you, who: !props.here ? L.youWho : props.here.on.includes('featuresHidden') ? L.youWhoHere : L.youWhoKept, about: props.here && !props.here.on.includes('featuresHidden') ? L.youAboutKept : L.youAbout },
  editing: { label: L.editing, who: L.editingWho, about: props.here && !props.here.on.includes('editorsOff') ? L.editingAboutKept : L.editingAbout },
}));
/** What a feature's settings for you say they apply to: on every device of yours where your settings follow you (0205). */
const featureSettingsYou = computed(() => (props.here ? S.components.featureSettingsYouKept : S.components.featureSettingsYou));
</script>

<template>
  <div ref="root" class="settings-components">
    <template v-if="sub">
      <div class="subpanel-head">
        <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="sub = null">{{ S.person.back(S.sections.components) }}</button>
        <h4 data-testid="subpanel-title">{{ subTitle }}</h4>
      </div>
      <section v-if="subCredential" class="settings-part" :data-testid="`subpanel-${sub.kind}:${sub.id}`">
        <p class="pref-note">{{ featureSettingsYou }}</p>
        <CredentialRow :api="api" :view="subCredential" :can-connect="!!credentials?.canConnect" :on-server="!!credentials?.onServer" />
        <FeatureMount v-for="b in besideCredential" :key="`${b.id}:${sub.kind}:${sub.id}`" :mount="b.mount" :testid="`beside-${b.id}`" />
      </section>
      <section v-else-if="subPanel" class="settings-part" :data-testid="sub.kind === 'workspace' ? `feature-settings-${sub.id}` : `feature-you-${sub.id}`">
        <p class="pref-note">{{ sub.kind === 'workspace' ? S.components.featureSettingsFor(workspaceName ?? '') : featureSettingsYou }}</p>
        <FeatureMount :key="`${sub.kind}:${sub.id}`" :mount="subPanel.mount" />
      </section>
    </template>
    <!-- The owner's switches in the Host tab are the host's settings: applied with Settings › Host's, as the window closes. -->
    <form v-show="!sub" :data-testid="canChangeSettings ? 'preferences-components' : undefined" novalidate @submit.prevent>
      <section class="settings-part components-part" data-testid="components">
        <ErrorBanner v-if="componentsError" :error="componentsError" inline />
        <!-- A tab for each tier (0201, step 1b), kept in view as it scrolls; reka-ui's tabs (0353): arrows, Home and End
             go between them, each shown as it is reached. -->
        <TabsRoot :model-value="tier" @update:model-value="(t) => showTier(t as ComponentsTier)">
          <TabsList class="component-kinds" :aria-label="S.components.tiersLabel" data-testid="component-tiers" loop>
            <TabsTrigger
              v-for="t in TIERS"
              :key="t"
              :value="t"
              class="component-kind-tab"
              :title="S.components.tierAbout[t]"
              :data-testid="`tier:${t}`"
            >
              {{ S.components.tiers[t] }}
            </TabsTrigger>
          </TabsList>

          <!-- Only the tier shown has its content. -->
          <TabsContent v-for="t in TIERS" :key="t" :value="t" class="component-tier" :data-tier="t" :data-testid="`components-tier-${t}`">
            <!-- Whose the tier's decisions are, and for whom. -->
            <p class="pref-note component-tier-about" data-testid="component-tier-about">
              {{ tier === 'host' ? (owner ? S.components.tierHostOwner : S.components.tierHostOther) : tier === 'workspace' ? (workspaceName ? S.components.tierWorkspace(workspaceName) : S.components.noWorkspace) : S.components.tierYou }}
            </p>
            <p v-if="!tierKinds.length && (tier !== 'workspace' || workspaceName)" class="muted components-note" data-testid="component-tier-empty">{{ S.components.tierEmpty }}</p>

            <div
              v-for="kind in tierKinds"
              :key="kind"
              class="component-panel"
              :data-kind="kind"
              :data-testid="panelTestId(kind)"
            >
              <!-- The kind: its name and how it stands here, what it is, and the tier's switches for the whole kind. -->
              <header class="component-kind-intro">
                <div class="component-kind-head">
                  <h4>{{ S.components.kinds[kind] }}<HelpTip :key="`${tier}:${kind}`" :text="S.components.kindAbout[kind]" :about="S.components.kinds[kind]" /></h4>
                  <span v-if="tier === 'workspace' && kind === 'features' && workspaceName" class="component-kind-state">{{ S.components.onOf(rowsOf('workspace').filter((x) => x.status?.workspace).length, rowsOf('workspace').length) }}</span>

                  <DeviceOverride v-if="tier === 'you' && here && (kind === 'formats' || kind === 'features')" :setting="kind === 'formats' ? 'editorsOff' : 'featuresHidden'" :overrides="here" part="offer" offered />
                </div>
                <!-- Whether documents' code runs at all, and where (its owner's), with the features once one gives a language (0427 §6). -->
                <div v-if="tier === 'host' && kind === 'features' && runsCode && editable" class="component-switches" data-testid="components-run">
                  <label class="pref-check"><input v-model="f.runCode" type="checkbox" :disabled="flagged('runCode')" data-testid="pref-run"> {{ S.preferences.run }}
                    <span :class="['pref-status', shownEnvironment ? (shownEnvironment.available ? 'ok' : 'no') : '']" data-testid="pref-environments">
                      {{ shownEnvironment ? (shownEnvironment.available ? S.preferences.runsIn(shownEnvironment.label) : shownEnvironment.message) : S.preferences.noEnvironment }}
                    </span>
                    <span v-if="flagged('runCode')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.runCode!) }}</span>
                  </label>
                  <label v-if="view!.environments.length > 1" class="field">
                    <span>{{ S.preferences.where }}</span>
                    <select v-model="f.environment" :disabled="flagged('environment')" data-testid="pref-environment">
                      <option value="">{{ S.preferences.onlyOne }}</option>
                      <option v-for="e in view!.environments" :key="e.id" :value="e.id">{{ e.label }}</option>
                    </select>
                    <span v-if="flagged('environment')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.environment!) }}</span>
                  </label>
                </div>
                <template v-if="tier === 'host' && kind === 'features'">
                  <p v-if="runsCode && !components!.environments.length" class="muted components-note">{{ S.components.noEnvironment }}</p>
                  <ErrorBanner v-if="toolError" :error="toolError" inline />
                  <p v-if="tools && tools.tools.some((t) => !t.always) && !tools.allowInstalls" class="muted components-note">{{ S.components.toolsOff }}</p>
                </template>
                <!-- Yours, set differently on this device (0201, step 2, as 0241 shows it), where your settings follow you (0205). -->
                <DeviceOverride v-if="tier === 'you' && here && (kind === 'formats' || kind === 'features')" :setting="kind === 'formats' ? 'editorsOff' : 'featuresHidden'" :overrides="here" part="note" kind="choices" />
              </header>

              <table class="component-table">
                <thead>
                  <tr>
                    <th scope="col" class="component-col-name">{{ S.components.component }}</th>
                    <th v-for="c in columnsFor(kind)" :key="c" scope="col" :title="heads[c].about" :data-testid="`column:${c}`"><span>{{ heads[c].label }}</span><span class="component-col-about">{{ heads[c].who }}</span></th>
                  </tr>
                </thead>

                <!-- Document formats: every one the host has, on (0201), listed by the host; formatting as you type, yours. -->
                <tbody v-if="kind === 'formats'">
                  <tr v-for="t in formatRows" :key="t.id" class="component-row" :data-testid="`component:format:${t.id}`">
                    <td class="component-text">
                      <span class="component-name">{{ t.label }}<HelpTip v-if="t.description" :text="t.description" :about="t.label" /></span>
                      <span v-if="t.extensions.length" class="component-about">{{ S.components.files(t.extensions.join(', ')) }}</span>
                      <!-- What it downloads when first needed (LibreOffice), listed by the host. -->
                      <template v-if="tier === 'host' && tools">
                        <ComponentTool v-for="d in toolsOf(t.id)" :key="d.id" :tool="d" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(d, a)" />
                      </template>
                    </td>
                    <td v-if="tier === 'you'" class="component-cell">
                      <label v-if="editors[t.id] && edits(editors[t.id]!)" class="component-check">
                        <input
                          type="checkbox"
                          :checked="!editorsOff.includes(t.id)"
                          :aria-label="editors[t.id]!.label ?? t.label"
                          :title="S.components.editorTitle(editors[t.id]!.label ?? t.label, editors[t.id]!.description ?? '')"
                          :data-testid="`editor-${t.id}`"
                          @change="toggleEditor(t.id, checked($event))"
                        >
                      </label>
                      <span v-else class="component-none" :title="L.notHere">–</span>
                    </td>
                  </tr>
                </tbody>

                <!-- Blocks (0196, step 12): the block renderers this page has, Kuraa's own and components', listed. -->
                <tbody v-else-if="kind === 'blocks'">
                  <tr v-for="r in blockRows" :key="r.id" class="component-row" :data-testid="`component:block:${r.id}`">
                    <td class="component-text">
                      <span class="component-name">{{ r.label }}</span>
                      <span class="component-about">{{ S.components.blockLanguages(r.languages) }}</span>
                    </td>
                  </tr>
                </tbody>

                <!-- Features: listed by the host; on for the workspace (and those it has on that this host lacks); shown for you. -->
                <tbody v-else-if="kind === 'features'">
                  <template v-for="g in groupsOf(tier)" :key="g.scope ?? 'all'">
                  <!-- Where it is switched, a heading over each where the host lists every one (0427). -->
                  <tr v-if="g.scope" class="component-group-row" :data-testid="`feature-group-${g.scope}`">
                    <th scope="rowgroup" :colspan="columnsFor(kind).length + 1">{{ S.components.scopes[g.scope] }}</th>
                  </tr>
                  <template v-for="x in g.rows" :key="x.id">
                    <tr class="component-row" :data-testid="`component:feature:${x.id}`">
                      <td class="component-text">
                        <span class="component-name">{{ x.label }}<HelpTip v-if="x.description || featureRelations.get(x.id)?.needs.length || featureRelations.get(x.id)?.addsTo.length || featureRelations.get(x.id)?.builtOnBy.length" :about="x.label">
                          <span v-if="x.description">{{ x.description }}</span>
                          <!-- How it stands with other components (0146); what it waits for is said in the row. -->
                          <template v-if="featureRelations.get(x.id)">
                            <span v-if="featureRelations.get(x.id)!.needs.length && !featureRelations.get(x.id)!.waitingFor.length" :data-testid="`feature-needs-${x.id}`">{{ S.components.needs(featureRelations.get(x.id)!.needs) }}</span>
                            <span v-if="featureRelations.get(x.id)!.addsTo.length" :data-testid="`feature-adds-to-${x.id}`">{{ S.components.addsTo(featureRelations.get(x.id)!.addsTo) }}</span>
                            <span v-if="featureRelations.get(x.id)!.builtOnBy.length" :data-testid="`feature-built-on-${x.id}`">{{ S.components.builtOnBy(featureRelations.get(x.id)!.builtOnBy) }}</span>
                          </template>
                        </HelpTip></span>
                        <!-- What keeps it from working, in the row (0146): where the workspace turns it on. -->
                        <template v-if="tier === 'workspace' && featureRelations.get(x.id)">
                          <span v-if="featureRelations.get(x.id)!.waitingFor.length" class="component-about component-unavailable" :data-testid="`feature-needs-${x.id}`">{{ S.components.waitsFor(featureRelations.get(x.id)!.waitingFor) }}</span>
                          <span v-if="featureRelations.get(x.id)!.otherVersion !== null" class="component-about component-unavailable" :data-testid="`feature-other-version-${x.id}`">{{ S.components.otherVersion(featureRelations.get(x.id)!.otherVersion!, POINTS['kuraa.page']) }}</span>
                          <span v-for="p in featureRelations.get(x.id)!.passedOver" :key="`${p.point}@${p.version}`" class="component-about component-unavailable" :data-testid="`feature-passed-over-${x.id}`">{{ S.components.passedOver(p.point, p.version, p.owner, p.offered) }}</span>
                        </template>
                        <!-- What this device lacks that it needs (0369): not used here, whichever tier is shown, as it is this device's. -->
                        <span v-if="featureRelations.get(x.id)?.lacks.length" class="component-about component-unavailable" :data-testid="`feature-lacks-${x.id}`">{{ S.components.lacks(featureRelations.get(x.id)!.lacks) }}</span>
                        <!-- What the shell refused of it on this page (0417 §2): keys something else has, a surface it cannot place. -->
                        <span v-for="r in featureRelations.get(x.id)?.refused ?? []" :key="r" class="component-about component-unavailable" :data-testid="`feature-refused-${x.id}`">{{ S.components.refused(r) }}</span>
                        <!-- Where it is switched, where the host lists it (0417 §10). -->
                        <span v-if="tier === 'host' && x.scope !== 'workspace'" class="component-about" :data-testid="`feature-scope-${x.id}`">{{ S.components.scopeNote[x.scope] }}</span>
                        <span v-if="tier === 'you' && x.scope === 'person'" class="component-about">{{ S.components.forYou }}</span>
                        <!-- What it contributes, where the host lists it (0427): to running code, its languages, environments,
                             renderers and tools (§6), with their state; to other features, theirs (0146). -->
                        <template v-if="tier === 'host'">
                          <span v-for="e in enginesOf(x.id)" :key="`engine:${e.id}`" class="component-about" :data-testid="`engine:${e.id}`">{{ S.components.gives.engine(e.label, e.on) }}</span>
                          <span v-for="e in environmentsOf(x.id)" :key="`environment:${e.id}`" class="component-about" :data-testid="`environment:${e.id}`">
                            {{ S.components.gives.environment(envName(e.label), e.on) }}<span v-if="!e.sandboxed" class="component-warn">{{ S.components.notSandboxed }}</span><HelpTip v-if="e.description" :text="e.description" :about="envName(e.label)" />
                            <span v-if="e.on && !e.available" class="component-unavailable">{{ ' ' + S.components.unavailable(e.message) }}</span>
                          </span>
                          <span v-for="r in renderersOf(x.id)" :key="`renderer:${r.id}`" class="component-about" :data-testid="`renderer:${r.id}`">{{ S.components.gives.renderer(r.label) }}</span>
                          <span v-if="featureRelations.get(x.id)?.addsTo.length" class="component-about" :data-testid="`feature-contributes-${x.id}`">{{ S.components.addsTo(featureRelations.get(x.id)!.addsTo) }}</span>
                          <template v-if="tools">
                            <ComponentTool v-for="t in toolsOf(x.id)" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
                          </template>
                        </template>
                        <!-- Yours to show only once the workspace has it on: said, with the way to where that is decided. -->
                        <span v-if="tier === 'you' && x.scope === 'workspace' && workspaceName && x.status && !x.status.workspace" class="component-about component-unavailable" :data-testid="`feature-off-for-workspace-${x.id}`">
                          {{ S.components.offForWorkspace }}
                          <button type="button" class="link" :data-testid="`to-workspace-${x.id}`" @click="showTier('workspace')">{{ S.components.tiers.workspace }} ›</button>
                        </span>
                        <span v-if="tier === 'workspace' && settingsOf(x.part).workspace && !settingsOf(x.part).workspace!.inline" class="component-links">
                          <button type="button" class="link" :data-testid="`open-feature-${x.id}`" @click="sub = { kind: 'workspace', id: x.id }">{{ settingsOf(x.part).workspace!.label }} ›</button>
                        </span>
                        <span v-if="tier === 'you' && settingsOf(x.part).you" class="component-links">
                          <button type="button" class="link" :data-testid="`open-feature-you-${x.id}`" @click="sub = { kind: 'you', id: x.id }">{{ settingsOf(x.part).you!.label }} ›</button>
                        </span>
                        <!-- Its credentials (0417's credentials step), yours whether or not a workspace has it on: each in a subpanel, as a device's. -->
                        <template v-if="tier === 'you'">
                          <span v-for="c in featureKeys(x.id)" :key="c.name" class="component-links" :data-testid="`feature-key-${c.name}`">
                            <span class="component-about">{{ c.account ? S.components.credentialYours(c.account.name) : S.components.credentialNone }}</span>
                            <button type="button" class="link" :data-testid="`open-feature-key-${c.name}`" @click="sub = { kind: 'feature-key', id: c.name }">{{ S.components.featureKey(c.credential.label) }} ›</button>
                          </span>
                        </template>
                      </td>
                      <td v-if="tier === 'workspace'" class="component-cell">
                        <label v-if="x.status && workspaceName" class="component-check">
                          <input
                            type="checkbox"
                            :checked="x.status.workspace"
                            :disabled="!x.status.mayChange || featureBusy !== null || (x.status.workspace && !!kept?.includes(x.id))"
                            :aria-label="S.components.forLevel(x.label, L.workspace)"
                            :title="x.status.workspace && kept?.includes(x.id) ? S.components.onlyEditor : x.status.mayChange ? undefined : S.components.workspaceMayNot"
                            :data-testid="`feature-${x.id}`"
                            @change="setFeature(x, checked($event))"
                          >
                        </label>
                        <span v-else class="component-none" :title="workspaceName ? L.notHere : S.components.noWorkspace">–</span>
                      </td>
                      <td v-else-if="tier === 'you' && x.scope === 'person'" class="component-cell">
                        <!-- A person's feature (0417 §10): on or off for you, with a workspace open or none, kept with your settings. -->
                        <label v-if="x.status" class="component-check">
                          <input
                            type="checkbox"
                            :checked="chosenOn(x.status, choices)"
                            :aria-label="S.components.onForYou(x.label)"
                            :data-testid="`feature-person-${x.id}`"
                            @change="setPersonFeature?.(x.id, checked($event))"
                          >
                        </label>
                        <span v-else class="component-none" :title="L.notHere">–</span>
                      </td>
                      <td v-else-if="tier === 'you'" class="component-cell">
                        <label v-if="x.status && workspaceName" class="component-check">
                          <input
                            type="checkbox"
                            :checked="!hiddenFeatures.includes(x.id)"
                            :disabled="!x.part || (!hiddenFeatures.includes(x.id) && !!kept?.includes(x.id))"
                            :aria-label="S.components.forLevel(x.label, L.you)"
                            :title="!x.part ? S.components.shownWhenOn : kept?.includes(x.id) ? S.components.onlyEditor : undefined"
                            :data-testid="`feature-shown-${x.id}`"
                            @change="toggleShown(x.id, checked($event))"
                          >
                        </label>
                        <span v-else class="component-none" :title="workspaceName ? L.notHere : S.components.noWorkspace">–</span>
                      </td>
                    </tr>
                    <tr v-if="tier === 'workspace' && x.status?.workspace && inlineMounts.get(x.id)" class="component-more">
                      <td :colspan="columnsFor(kind).length + 1">
                        <FeatureMount class="feature-inline" :mount="inlineMounts.get(x.id)!" :testid="`feature-inline-${x.id}`" />
                      </td>
                    </tr>
                  </template>
                  </template>
                  <!-- Tools and downloads neither a feature nor a format here gives, listed by the host all the same. -->
                  <tr v-if="tier === 'host' && tools && strayTools.length" class="component-row">
                    <td class="component-text">
                      <ComponentTool v-for="t in strayTools" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
                    </td>
                  </tr>
                  <!-- What the workspace has on that this host lacks (0201): said where the workspace decides. -->
                  <template v-if="tier === 'workspace'">
                    <tr v-for="id in missingFeatures" :key="`missing:${id}`" class="component-row" :data-testid="`component:feature-missing:${id}`">
                      <td class="component-text">
                        <span class="component-name">{{ id }}</span>
                        <span class="component-about component-unavailable" :data-testid="`feature-missing-${id}`">{{ S.components.featureMissing }}</span>
                      </td>
                      <td class="component-cell"><span class="component-none" :title="S.components.featureMissing">–</span></td>
                    </tr>
                  </template>
                  <tr v-if="tier !== 'host' && (featureError || (workspaceName && features.some((x) => !x.mayChange) && tier === 'workspace') || !workspaceName)" class="component-more">
                    <td :colspan="columnsFor(kind).length + 1">
                      <p v-if="!workspaceName" class="muted components-note">{{ S.components.noWorkspace }}</p>
                      <p v-else-if="features.some((x) => !x.mayChange)" class="muted components-note">{{ S.components.workspaceMayNot }}</p>
                      <div v-if="featureError" class="components-error" role="alert">{{ featureError }}</div>
                    </td>
                  </tr>
                </tbody>

                <!-- Credentials (0298): your key, pairing or token for each component that asks for one, in a subpanel (yours alone). -->
                <tbody v-else-if="isCredentialKind(kind)">
                  <tr v-for="x in credentialsOf(kind)" :key="x.name" class="component-row" :data-testid="`component-${kind}:${x.component}`">
                    <td class="component-text">
                      <span class="component-name">{{ x.componentLabel }}<HelpTip v-if="x.description" :text="x.description" :about="x.componentLabel" /></span>
                      <span class="component-about">{{ x.account ? S.components.credentialYours(x.account.name) : S.components.credentialNone }}</span>
                    </td>
                    <td class="component-cell">
                      <button
                        type="button"
                        class="component-action"
                        :data-testid="`${kind}-settings:${x.component}`"
                        @click="sub = { kind, id: x.component }"
                      >{{ S.components.syncSettings }}</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </TabsContent>
        </TabsRoot>
      </section>
    </form>
  </div>
</template>
