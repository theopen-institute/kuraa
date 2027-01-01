<script lang="ts">
import type { ComponentKind as Kind, ComponentsPlace } from './settingsSections.js';

/** How many components are on for this person, out of how many the host has, and how many need attention (0585, step 3): said beside the section's name. */
export type ComponentsAvailable = { on: number; of: number; attention: number };
/** The feature whose settings are whether code runs, and where (0585, step 3): Running code's. */
const RUN_FEATURE = 'code';
/** The feature whose settings are whom this computer renders for, and with what (1007): Pandoc's. */
const RENDER_FEATURE = 'render-pandoc';
</script>

<script setup lang="ts">
// Settings › Components (decisions 0083, 0084, 0095, 0104, 0201; listed by what they are since 0585, by level since
// 0592): every component, a tab for each level a feature is switched at (0614), each feature being at one; under each
// tab, every group a card of its own, the features grouped by what each does (0585 §6, 0610):
//
// - You: a person's features, on or off for you in every workspace (kept with your settings, 0417 §10), on this
//   browser, or your devices (0205), or this device only (0486); then Document formats (every one the host has, on,
//   0201) and the blocks no feature brings; the app's own last, folded.
// - Workspace: the open workspace's features, on or off for everyone in it, saved in it at once by whoever may change
//   its settings (disabled for anyone else, who sees who sets it); first, those it has on that this host lacks.
// - Device: a device's features, on or off here, their settings for it on their pages (1007); then the
//   downloads no component here gives, and Components from elsewhere (SettingsWindow's), the host's.
//
// Needs attention (0585 §5) is the count at the head: pressed, the list shows only what keeps from working here
// (waiting for a feature it needs while wanted on, written for another version, refused by the shell, an environment
// of its not available, and what the workspace has on that this host lacks), each with its switch where it is
// switched; pressed again, everything. Each row says what keeps it from working wherever it is listed.
//
// What only serves another component is listed with it (0585, step 1): a feature's block renderers in its row; a
// part (a source, a voice, an import plan, a kind of annotation or of device: partsOf) straight after the feature it
// serves, set in, with its own switch. A feature people reach only through another (0667, its manifest's `listedWith`:
// Library sources, through the Library) has no row: its parts are that one's, its settings and keys on that one's page.
//
// A component whose manifest names a topic (1009, `settingsTopic`) has its settings in that topic of Settings, drawn from
// here (SettingsTopic) in place of the list, and the same cards on its page (1027); a place asking for them goes there. With
// them, your keys for it, and what this computer's owner sets of it. What only serves another and has a key alone is in
// that one's card (Zotero, in the Library's). Running code is a topic only where code can run: on a phone, Pandoc's
// settings are on its page.
//
// A component's name opens its page (0585, step 2, ComponentPage), in place of the list: the level it is switched
// at, its settings for the workspace and for you, your keys for it, what it gives to running code, its downloads; a
// device's component's options, its owner's (1000 M1), under This computer. Which components the host has
// is decided as it starts (--component); what may not be changed here is shown, not offered. How many are on for
// this person, and how many need attention, is said to the window and at the head of the list (`available`).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { POINTS, type FeatureStatus, type SettingsPanel, type SettingsPanelPlace } from '@kuraa-writer/page-kit';
import type { ComponentSet, ComponentsInfo, CredentialsInfo, HostApi, HubApi, ToolInfo, ToolsInfo } from './api.js';
import type { Shell } from './shell.js';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { SlotOffer } from './featureHost.js';
import ComponentTool from './ComponentTool.vue';
import ComputerSettings from './ComputerSettings.vue';
import ComponentPage, { type PageException, type PageLevel, type PageLine } from './ComponentPage.vue';
import SettingsTopicPage from './SettingsTopic.vue';
import type { OpensAsPlace, PagePanel, PagePlace, TopicCard } from './settingsPanels.js';
import { topicOf } from './settingsSections.js';
import SettingsNoticeKinds from './SettingsNoticeKinds.vue';
import { chosenOn, defaultOn, fixedOn, partsOf, type ActiveFeature, type FeatureChoices, type FeatureRelations, type PersonExceptionsView } from './features.js';
import { FEATURE_CATEGORIES, SETTINGS_TOPICS, type FeatureCategory, type FeatureScope, type SettingsTopic } from '@kuraa-writer/feature-kit';
import { settingsOf } from './pointsInUse.js';
import type { HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
import type { DeviceOverrides, YouPlacesView } from './you.js';
import type { YouPlace } from './youLayers.js';
import ErrorBanner from './ErrorBanner.vue';
import { explain } from './errors.js';
import SlotChoices from './SlotChoices.vue';
import HelpTip from './HelpTip.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';
import { blockRendererFrom, blockRenderers, onBlockRenderers } from './blockDrawings.js';
import { useForApi } from './forApi.js';

const props = defineProps<{
  api: HostApi;
  hub: HubApi;
  shell: Shell;
  /** The host's settings, as its owner changes them (shared with Settings › Host: the core's there, the components' here, 1007). */
  form: HostSettingsForm;
  /** The host's settings may be changed here (its owner, decision 0047). */
  canChangeSettings: boolean;
  /** Goes up when the host says a tool changed. */
  toolsKey?: number;
  /** The open workspace's name: the Workspace column is that workspace's. */
  workspaceName: string | null;
  /** Features (0082) as the open workspace's host has them: on the host, on for the workspace, who may change that. */
  features: FeatureStatus[];
  /** Every client half in use: for their parts of Settings. */
  featureParts: ActiveFeature[];
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it. */
  featureRelations: Map<string, FeatureRelations>;
  /** Features that may not be turned off now (0423 §2: the only surface in use that opens documents). */
  kept?: readonly string[];
  /** The features for you and for this device (0417 §10), with a workspace open or none; which are switched; switching one for you. */
  scopedFeatures?: FeatureStatus[];
  featureChoices?: FeatureChoices;
  setPersonFeature?: (id: string, on: boolean) => void;
  /** Turn a feature on or off for the workspace (the app's: it goes through if Settings closes meanwhile). */
  turnFeature: (id: string, on: boolean) => Promise<void>;
  /** Every editor module, by format id, and the formats whose documents open in the Source view for you (1019). */
  editors: Record<string, FormatEditor>;
  editorsOff: string[];
  /**
   * Your settings kept in step among your computers (0205): which are set differently on this device (0201, step 2,
   * as 0486 shows it here), and setting one so or giving that up; under For you, for how documents open and the
   * features you switch (0592). Absent where they are this device's alone anyway.
   */
  here?: DeviceOverrides | null;
  /** Where to open at (0183): a kind's tab, and one component's page, once the host has said it has it. */
  at?: ComponentsPlace | null;
  /** The topic shown in place of the list (1009), and the component whose card was asked for in it. */
  topic?: SettingsTopic | null;
  topicAt?: { id: string } | null;
  /** The component whose page was asked for from its card in Workspace (1086): a new object each time. */
  pageAsked?: { id: string } | null;
  /** Turn a device's feature on or off for this device (0417 §10): in the Device tab, and on its page (0585). */
  setDeviceFeature?: (id: string, on: boolean) => Promise<void>;
  /** This device's hub keeps those choices (else this browser does). */
  deviceKeptByHub: boolean;
  /** The slots (0417 §7): which component fills each, chosen at the head of the Workspace tab and of the Device tab. */
  slotOffers: SlotOffer[];
  setSlot: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
  /**
   * A person's features set otherwise than your default (0657): for a workspace, yours; on this device, its own. The
   * workspaces of this hub to offer it for, by the key the exceptions name them by. Absent with no hub (none offered).
   */
  exceptions?: PersonExceptionsView | null;
  /** How documents open set otherwise than your default (0662), the same way: in Settings › Editor. */
  formatExceptions?: PersonExceptionsView | null;
  /**
   * A component's settings for you set otherwise in a workspace or on this device (0669), where its `you` panel says
   * `varies`. Absent where your settings do not follow you (none offered).
   */
  youPlaces?: YouPlacesView | null;
}>();
const emit = defineEmits<{ editing: [format: string, on: boolean]; available: [available: ComponentsAvailable | null]; listed: [listed: boolean]; topics: [topics: SettingsTopic[], known: boolean]; topic: [topic: SettingsTopic, id: string | null]; list: []; you: []; workspace: [id: string | null]; add: [from: NonNullable<ComponentSet['git']>] }>();
const { view, editable, options } = props.form;
/** A device's component's options (1000 M1), or a format's (1109), where it has some: its owner's, drawn on its page. */
const optionsOf = (id: string) => options.value?.components.find((c) => c.id === id) ?? null;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;
const L = S.components.levels;
const P = S.components.page;

// ── A component's page (0585, step 2), in place of the list: everything about one component. Back, the list is where
// it was left.
type Opened = { kind: 'feature' | 'format'; id: string };
const opened = ref<Opened | null>(null);
let listScroll = 0;
/** Opened from another place (0183), not from the list: back is the whole list, from its head. */
let placed = false;
const scroller = () => root.value?.closest('.settings-content') ?? null;
function openPage(kind: Opened['kind'], id: string) {
  if (!opened.value) listScroll = scroller()?.scrollTop ?? 0;
  placed = false;
  opened.value = { kind, id };
  void nextTick(() => scroller()?.scrollTo({ top: 0 }));
}
function back() {
  const o = opened.value;
  opened.value = null;
  if (o && placed) {
    attention.value = false;
    listScroll = 0;
  }
  placed = false;
  void nextTick(() => scroller()?.scrollTo({ top: listScroll }));
}


// ── Credentials (0298): your key, pairing or token for each feature that asks for one (Zotero's key, a cloud voice's, a
// reMarkable's pairing: 0427), on its feature's page (yours alone), the same row for every one; how each stands said in
// its row in You. A credential added or removed there shows in its row.
const { value: credentials, load: loadCredentials } = useForApi<CredentialsInfo | null>('credentials', () => props.api, (api) => api.credentials(), () => null);
onMounted(() => window.addEventListener(CREDENTIALS_CHANGED, loadCredentials));
onBeforeUnmount(() => window.removeEventListener(CREDENTIALS_CHANGED, loadCredentials));
/** A feature's credentials (0417's credentials step: Header art's Unsplash key), on its page. */
const featureKeys = (feature: string) => (credentials.value?.credentials ?? []).filter((c) => c.kind === 'features' && c.component === feature);

// ── What the host runs: its components, and the tools it downloads, each under the feature or format it comes with.
const components = shallowRef<ComponentsInfo | null>(null);
const componentsError = shallowRef<unknown>(null);
// Asked of the open workspace's host: with none open there is none to ask (a hub answers that it is one), and the
// formats are the hub's, from its settings (formatRows).
/** The components asked for last: an answer to an earlier asking (another workspace's host's, or overtaken) is not taken. */
let componentsAsked = 0;
function loadComponents(api: HostApi, name: string | null | undefined) {
  const n = ++componentsAsked;
  componentsError.value = null;
  if (name) api.components().then((p) => {
    if (n === componentsAsked && api === props.api) components.value = p;
  }, (e: unknown) => {
    if (n === componentsAsked && api === props.api) componentsError.value = e;
  });
}
watch(() => [props.api, props.workspaceName] as const, ([api, name]) => {
  components.value = null;
  loadComponents(api, name);
}, { immediate: true });
const title = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
/**
 * A component and Kuraa's catalogue (0944), on its page: the version in use where it is one from the catalogue; a newer
 * one downloaded, or that could not be, or out (for a newer Kuraa); one that did not work here.
 */
const offeredOf = (id: string): PageLine[] => {
  const c = view.value?.catalogue;
  if (!c) return [];
  const lines: PageLine[] = [];
  const inUse = c.inUse[id];
  if (inUse) lines.push({ text: S.components.updated(inUse.version), testid: `component-updated-${id}` });
  const o = c.offered[id];
  const ready = c.ready[id];
  if (ready) lines.push({ text: S.components.ready(ready), testid: `component-offered-${id}` });
  else if (o && !o.problem && c.unfetched[id]) lines.push({ text: S.components.notFetched(o.version), testid: `component-offered-${id}`, problem: true });
  else if (o) lines.push({ text: o.problem ? S.components.outForNewer(o.version) : S.components.out(o.version), testid: `component-offered-${id}` });
  const failed = Object.keys(c.failed[id] ?? {}).at(-1);
  if (failed) lines.push({ text: S.components.failedHere(failed), testid: `component-failed-${id}`, problem: true });
  return lines;
};
/** An environment's name, without a '(not sandboxed)' its label may carry: that is shown apart. */
const envName = (label: string) => title(label.replace(/\s*\(not sandboxed\)\s*$/i, ''));
const tools = shallowRef<ToolsInfo | null>(null);
const toolError = shallowRef<unknown>(null);
const sameProblem = computed(() => !!componentsError.value && !!toolError.value && explain(componentsError.value).text === explain(toolError.value).text);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Gone: an answer that comes after sets nothing going again. */
let gone = false;
onBeforeUnmount(() => {
  gone = true;
  clearTimeout(timer);
});
const toolBusy = (t: ToolInfo) => t.state === 'downloading' || t.state === 'adding' || t.state === 'removing';
/** The tools asked for last: an answer to an earlier asking (another workspace's host's, or overtaken) is not taken. */
let toolsAsked = 0;
/** How the tools stand; followed while one is being downloaded or removed. */
async function loadTools() {
  clearTimeout(timer);
  const n = ++toolsAsked;
  toolError.value = null;
  // The tools are the open workspace's host's too: none to ask with no workspace open.
  if (!props.workspaceName) {
    tools.value = null;
    return;
  }
  const api = props.api;
  try {
    const now = await api.tools();
    if (gone || n !== toolsAsked || api !== props.api) return;
    tools.value = now;
    clearTimeout(timer);
    if (now.tools.some(toolBusy)) timer = setTimeout(() => void loadTools(), 700);
  } catch (e) {
    if (gone || n !== toolsAsked || api !== props.api) return;
    toolError.value = e;
  }
}
void loadTools();
watch(() => [props.toolsKey, props.api, props.workspaceName], () => void loadTools());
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
/** Its environments that would be used but are not there (0427 §6): said only while it is switched on. */
const unavailableOf = (x: FeatureRow) => (wanted(x) ? environmentsOf(x.id).filter((e) => e.on && !e.available) : []);
const renderersOf = (id: string) => components.value?.renderers?.filter((r) => r.feature === id) ?? [];
/** A feature's or a format's tools and downloads; those of neither (a format the host no longer shows), after the features. */
const toolsOf = (id: string) => tools.value?.tools.filter((t) => t.component === id) ?? [];
const strayTools = computed(() => (tools.value?.tools ?? []).filter((t) => !t.component || (!featureRows.value.some((x) => x.id === t.component) && !formatRows.value.some((x) => x.id === t.component))));
/** Code can run here: a component gives a language, or somewhere to run (known with no workspace open too). None on a phone. */
const runsCode = computed(() => !!components.value?.engines.length || !!view.value?.environments.length);
/** Whether that is known yet: what the host runs asked and answered, or its owner's settings read. */
const runsCodeKnown = computed(() => !!components.value || !!componentsError.value || !!view.value || (!props.workspaceName && !props.canChangeSettings));
/** A component has something set for this computer, besides its downloads: its options, or running code's or rendering's settings. */
function hasComputer(id: string): boolean {
  if (id === RUN_FEATURE) return props.canChangeSettings ? editable.value && runsCode.value : !!components.value?.allows;
  return editable.value && (id === RENDER_FEATURE || !!optionsOf(id));
}
/** What draws a component's settings for this computer is given (ComputerSettings). */
const computerOf = (id: string) => ({
  id, is: id === RUN_FEATURE ? ('run' as const) : id === RENDER_FEATURE ? ('render' as const) : null,
  hub: props.hub, shell: props.shell, form: props.form, allows: props.canChangeSettings ? null : components.value?.allows ?? null, options: editable.value ? optionsOf(id) : null,
});
/** The topic a manifest names, where this Kuraa has it, and here: Running code only where code can run (1009). */
const topicHere = (name: string | null | undefined): SettingsTopic | null => (name === 'running-code' && !runsCode.value ? null : topicOf(name));

// ── Formats: every one the host has, each on (0201); their editors, yours.
const formatRows = computed(() => components.value?.formats
  ?? view.value?.formats.map((x) => ({ ...x, description: '', extensions: [] as string[] }))
  ?? []);
// ── Blocks (0196, step 12): the block renderers the page has, as components' are added to it.
const blockRowsNow = () => blockRenderers().map((r) => ({ id: r.id, label: r.label, languages: [...r.languages], from: blockRendererFrom(r.id) }));
const blockRows = ref(blockRowsNow());
const stopBlocks = onBlockRenderers(() => {
  blockRows.value = blockRowsNow();
});
onBeforeUnmount(stopBlocks);

/** An editor module that does something in the editor, so that its formatted text and its source are two ways to write. */
const edits = (e: FormatEditor) => !!(e.plugins || e.nodeViews || e.views || e.commands || e.help);

// ── Features: every one the host has (0201: none off for the host), on for the workspace, and shown for you; each
// with its own settings, if it has them. And any the workspace has on that this host lacks, said so.
// A server's (1001) runs in its server's own process alone, switched by whoever runs it: never one of these tabs' (no
// host lists one: FeatureStatus's scope is never a server's).
type FeatureRow = { id: string; label: string; description: string; status: FeatureStatus | null; part: ActiveFeature | null; scope: Exclude<FeatureScope, 'server'>; category: FeatureCategory | null; listedWith: string | null; topic: SettingsTopic | null };
const featureRows = computed<FeatureRow[]>(() => {
  const parts = new Map(props.featureParts.map((p) => [p.feature.id, p]));
  const row = (x: FeatureStatus): FeatureRow => ({ id: x.id, label: x.label, description: x.description, status: x, part: parts.get(x.id) ?? null, scope: x.scope ?? 'workspace', category: x.category ?? null, listedWith: x.listedWith ?? null, topic: topicHere(x.settingsTopic) });
  const rows: FeatureRow[] = props.features.map(row);
  // The features for you and for this device, with no workspace open too (0417 §10).
  for (const x of props.scopedFeatures ?? []) if (!rows.some((r) => r.id === x.id)) rows.push(row(x));
  // With no workspace open, its owner still sees every feature the host has.
  for (const x of view.value?.features ?? []) if (!rows.some((r) => r.id === x.id)) rows.push({ id: x.id, label: x.label, description: x.description, status: null, part: null, scope: x.scope ?? 'workspace', category: x.category ?? null, listedWith: x.listedWith ?? null, topic: topicHere(x.settingsTopic) });
  return rows;
});
/** Which feature each part serves (0585, step 1), among those the host lists. */
const partOf = computed(() => partsOf(featureRows.value.flatMap((x) => (x.status ? [x.status] : []))));
/** A feature's block renderers, said in its row (0585); and those no listed feature brings, left under Blocks. */
const blocksOf = (id: string) => blockRows.value.filter((b) => b.from === id);
const ownBlocks = computed(() => blockRows.value.filter((b) => !b.from || !featureRows.value.some((x) => x.id === b.from)));
/**
 * The feature one is listed with (0667, its manifest's `listedWith`), where that is listed among `rows` and has it as a
 * part: Library sources' the Library. Null for most, and for one whose feature is not there (listed as any other).
 */
function listedWithIn(x: FeatureRow, rows: readonly FeatureRow[]): FeatureRow | null {
  return (x.listedWith && partOf.value.get(x.id) === x.listedWith && rows.find((r) => r.id === x.listedWith)) || null;
}
/**
 * A feature's rows in the order listed: each not a part, then its parts, set in; a part whose feature is not among them
 * stays where it is. One listed with another (0667) has no row of its own: its parts are that one's.
 */
function withParts(rows: FeatureRow[]): { row: FeatureRow; serves: FeatureRow | null }[] {
  const listed = new Map(rows.map((x) => [x.id, x]));
  const servedHere = (x: FeatureRow) => listed.get(partOf.value.get(x.id) ?? '') ?? null;
  return rows
    .filter((x) => !servedHere(x))
    .flatMap((x) => [{ row: x, serves: null }, ...rows.filter((p) => servedHere(p) === x && !listedWithIn(p, rows)).map((p) => ({ row: p, serves: x }))]);
}
/** What a feature adds to, but the feature it is listed under. */
const addsToBesides = (x: FeatureRow, serves: FeatureRow | null) => (props.featureRelations.get(x.id)?.addsTo ?? []).filter((l) => l !== serves?.label);
/** How many are listed, a part or a block counted with what it serves. */
const unfolded = (rows: FeatureRow[]) => rows.filter((x) => !partOf.value.has(x.id) || !rows.some((y) => y.id === partOf.value.get(x.id))).length;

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
    // What it needs and the workspace has off turned on with it (0780), so it works as it is turned on rather than
    // waiting: Comments turned on turns on Annotations. Turned off, nothing else is.
    const needed = on ? featureRows.value.filter((y) => y.scope === 'workspace' && !wanted(y) && !!x.status?.requires?.includes(y.id)) : [];
    for (const y of needed) await props.turnFeature(y.id, true);
    await props.turnFeature(x.id, on);
  } catch (e) {
    featureError.value = S.features.failed(x.label, (e as Error).message);
  } finally {
    featureBusy.value = null;
  }
}

// ── How each stands for this person (0585, step 3): on or off where it is switched, and what needs attention.
/** Whether a feature is wanted on where it is switched: by the workspace, or as chosen for you or this device. */
const wanted = (x: FeatureRow) => !!x.status && (x.scope === 'workspace' ? x.status.workspace : chosenOn(x.status, choices.value));
/** Whether a feature is on for this person: wanted, and the host's say (what it needs on). */
const onForMe = (x: FeatureRow) => wanted(x) && !!x.status?.on;
/**
 * What keeps a feature from working here that someone can see to (0585, step 3): wanted on, it waits for a feature it
 * needs; written for another version of the page; refused by the shell; an environment of its not available. Not what
 * this device lacks (a device's own, as a browser lacks a menu bar) nor a key not added yet (its page and row say so).
 * With no workspace open nothing waits (0874): what a feature needs is off because there is no workspace to have it on
 * in, and nothing here is to be seen to but opening one.
 */
function needsAttention(x: FeatureRow): boolean {
  const rel = props.featureRelations.get(x.id);
  return (!!props.workspaceName && wanted(x) && !!rel?.waitingFor.length) || (wanted(x) && !!rel?.unprovided.length) || (rel?.otherVersion ?? null) !== null || !!rel?.refused.length || unavailableOf(x).length > 0;
}
/** What a feature waits for (0146), said only with a workspace open (0874): with none, its row and page say what it needs. */
const waitingFor = (x: FeatureRow): string[] => (props.workspaceName ? props.featureRelations.get(x.id)?.waitingFor ?? [] : []);
/** How many need attention: the features that do, and those the workspace has on that this host lacks. */
const attentionCount = computed(() => featureRows.value.filter(needsAttention).length + missingFeatures.value.length);
/** How many are on for this person (every format the host has, a block no feature brings, the features on for them), out of how many are listed, and how many need attention; null until the host has said. */
const available = computed<ComponentsAvailable | null>(() => {
  if (!components.value) return null;
  const fixed = formatRows.value.length + ownBlocks.value.length;
  return { on: fixed + unfolded(featureRows.value.filter(onForMe)), of: fixed + unfolded(featureRows.value), attention: attentionCount.value };
});
watch(available, (a) => emit('available', a), { immediate: true });

// ── The list by level (0592, step 3): each part a level's features with its one switch column. Needs attention, the
// count at the head, pressed, shows only what keeps from working here, each with its switch where it is switched.
const root = ref<HTMLElement | null>(null);
const attention = ref(false);
watch(attentionCount, (n) => {
  if (!n) attention.value = false;
});
function toggleAttention() {
  attention.value = !attention.value;
  scroller()?.scrollTo({ top: 0 });
}

type Level = 'on' | 'workspace' | 'you' | 'device';
/**
 * For you, the features by what each does for the writer (0585, step 4): its manifest's `category`, a part under the
 * group of the feature it is listed with; in the fixed list's order, those that say none (Other) before the app's own
 * (`system`), which are last, folded at first (Editor, Sidebar, File tree…: what nobody need turn off).
 */
type Group = FeatureCategory | 'other';
const GROUP_ORDER: Group[] = [...FEATURE_CATEGORIES.filter((c) => c !== 'system'), 'other', 'system'];
type Entries = ReturnType<typeof withParts>;
function groupsOf(entries: Entries): { id: Group; entries: Entries; n: number }[] {
  const by = new Map<Group, Entries>();
  for (const e of entries) {
    const g: Group = (e.serves ?? e.row).category ?? 'other';
    by.set(g, [...(by.get(g) ?? []), e]);
  }
  return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ id: g, entries: by.get(g)!, n: by.get(g)!.filter((e) => !e.serves).length }));
}
// ── A tab for each level (0614): You, Workspace, Device, each switch being at one of them (0592). Under each, every
// group a card of its own: its features by what each does (0585 §6, 0610), and what is switched or kept at that level
// besides (Document formats; the downloads no component gives, the host's).
type Tab = 'you' | 'workspace' | 'device';
const TABS: Tab[] = ['you', 'workspace', 'device'];
const SCOPE_OF: Record<Tab, FeatureRow['scope']> = { you: 'person', workspace: 'workspace', device: 'device' };
const tabOf = (x: FeatureRow): Tab => (x.scope === 'person' ? 'you' : x.scope);
const tab = ref<Tab>('you');
const rowsOf = (t: Tab) => featureRows.value.filter((x) => x.scope === SCOPE_OF[t]);
/** How many need attention in each tab: said beside its name. */
const tabAttention = computed<Record<Tab, number>>(() => {
  const n = (t: Tab) => rowsOf(t).filter(needsAttention).length;
  return { you: n('you'), workspace: n('workspace') + missingFeatures.value.length, device: n('device') };
});
/**
 * How each card was left, folded or open, by its key (1007): kept in this browser. Every one folds; at first all are open
 * but what this device cannot use.
 */
const FOLDS_KEY = 'kuraa:components-folds';
function keptFolds(): Record<string, boolean> {
  try {
    const v = JSON.parse(browserStorage().local.get(FOLDS_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}
const folds = ref(keptFolds());
/** Whether a card's rows are folded away. */
const isFolded = (c: Card) => c.foldable && (folds.value[c.key] ?? c.key.endsWith(':lacking'));
function toggleGroup(c: Card) {
  folds.value = { ...folds.value, [c.key]: !isFolded(c) };
  browserStorage().local.set(FOLDS_KEY, JSON.stringify(folds.value));
}
/** A card: a group of features; the features the workspace has on that this host lacks; the formats; the blocks no feature brings; the other downloads. */
type CardHead = {
  key: string;
  title: string;
  /** How many it lists, a part counted with what it serves. */
  n: number;
  /** Folded and opened from its head: every card but Needs attention's, the only one shown then. */
  foldable: boolean;
  about: string | null;
  testid: string;
};
type FeatureCard = CardHead & {
  kind: 'features';
  /** The group it is, by what each does (0585 §6); null for Needs attention and what this host lacks. */
  group: Group | null;
  level: Level;
  entries: Entries;
  /** Those the workspace has on that this host lacks (0201). */
  missing: string[];
};
type Card = FeatureCard | (CardHead & { kind: 'server' | 'formats' | 'blocks' | 'tools' });
/** What the server keeping your identity has on for you that is not in this Kuraa (1152), where the host has said what is. */
const serverMissing = computed(() => {
  if (!props.scopedFeatures?.length) return [];
  const have = new Set(featureRows.value.map((x) => x.id));
  return Object.entries(choices.value.server ?? {}).flatMap(([id, s]) => (s.on && !have.has(id) ? [{ id, label: s.label ?? id, git: s.git ?? null }] : []));
});
/** One of them to be added: in Your components, at the foot of the Device tab, its address filled in. */
function addFrom(git: NonNullable<ComponentSet['git']>) {
  tab.value = 'device';
  emit('add', git);
}
/** What a card is called in its fold's test id: its group, or its key without the tab. */
const foldName = (c: Card) => (c.kind === 'features' && c.group ? c.group : c.key.slice(c.key.indexOf(':') + 1));
const groupTitle = (t: Tab, g: Group) => (t === 'device' && g === 'system' ? S.components.systemOnDevice : S.components.groups[g]);
/** The cards under the tab shown, in order; or Needs attention's one card alone. */
const cards = computed<Card[]>(() => {
  const T = S.components.parts;
  if (attention.value) {
    const entries = withParts(featureRows.value.filter(needsAttention));
    return [{ kind: 'features', key: 'attention', group: null, title: T.attention, n: entries.length, level: 'on', entries, missing: missingFeatures.value, foldable: false, about: T.attentionAbout, testid: 'components-attention' }];
  }
  const t = tab.value;
  const level: Level = t;
  // Those that need what this device does not offer (0679: a phone's menu bar), out of their groups, together at the
  // tab's foot and folded at first: listed, with what each needs, but not among what can be used here.
  const lacks = (x: FeatureRow) => !!props.featureRelations.get(x.id)?.lacks.length;
  const rows = rowsOf(t);
  const groups: Card[] = groupsOf(withParts(rows.filter((x) => !lacks(x)))).map((g) => ({
    kind: 'features', key: `${t}:${g.id}`, group: g.id, title: groupTitle(t, g.id), n: g.n, level, entries: g.entries, missing: [], foldable: true, about: null, testid: `component-group:${g.id}`,
  }));
  const lackingEntries = withParts(rows.filter(lacks));
  const lacking: Card[] = lackingEntries.length
    ? [{ kind: 'features', key: `${t}:lacking`, group: null, title: T.lacking, n: lackingEntries.filter((e) => !e.serves).length, level, entries: lackingEntries, missing: [], foldable: true, about: T.lackingAbout, testid: 'component-group:lacking' }]
    : [];
  if (t === 'you') {
    // The formats and the blocks no feature brings before the app's own, which stays last.
    const own = groups.filter((c) => c.kind === 'features' && c.group === 'system');
    return [
      ...(serverMissing.value.length ? [{ kind: 'server', key: 'server', title: S.components.serverMissing(choices.value.serverName ?? ''), n: serverMissing.value.length, foldable: false, about: null, testid: 'components-server-missing' } as const] : []),
      ...groups.filter((c) => !own.includes(c)),
      ...(formatRows.value.length ? [{ kind: 'formats', key: 'formats', title: S.components.kinds.formats, n: formatRows.value.length, foldable: true, about: S.components.kindAbout.formats, testid: 'components-formats' } as const] : []),
      ...(ownBlocks.value.length ? [{ kind: 'blocks', key: 'blocks', title: S.components.kinds.blocks, n: ownBlocks.value.length, foldable: true, about: S.components.kindAbout.blocks, testid: 'components-blocks' } as const] : []),
      ...own,
      ...lacking,
    ];
  }
  if (t === 'workspace') {
    // No workspace open (0874): nothing to switch, so no rows of dashes; the tab says to open one (the template).
    if (!props.workspaceName) return [];
    const missing: Card[] = missingFeatures.value.length
      ? [{ kind: 'features', key: 'workspace:missing', group: null, title: T.missing, n: missingFeatures.value.length, level, entries: [], missing: missingFeatures.value, foldable: true, about: null, testid: 'components-missing' }]
      : [];
    return [...missing, ...groups, ...lacking];
  }
  return [...groups, ...(tools.value && strayTools.value.length ? [{ kind: 'tools', key: 'tools', title: S.components.strayTools, n: strayTools.value.length, foldable: true, about: null, testid: 'components-stray-tools' } as const] : []), ...lacking];
});
/** Whose each tab's switches are (0657): behind the (?) at the list's head, not a line under each tab. */
const tabsAbout = computed<Record<Tab, string>>(() => {
  const T = S.components.parts;
  const ws = props.workspaceName;
  const mayNot = ws && props.features.some((x) => !x.mayChange) ? ` ${S.components.workspaceMayNot}` : '';
  return { you: T.youAbout, workspace: (ws ? T.workspaceAboutIn(ws) : T.workspaceAboutNone) + mayNot, device: `${T.deviceAbout} ${props.deviceKeptByHub ? S.components.deviceKeptHub : S.components.deviceKeptBrowser}` };
});
/** A person's feature set otherwise somewhere (0657): for a workspace (here or not), or on this device. Its switch in the list is then mixed. */
const exceptedIn = (ex: PersonExceptionsView | null | undefined, id: string) => !!ex && (id in ex.here || Object.values(ex.in).some((m) => id in m));
const excepted = (id: string) => exceptedIn(props.exceptions, id);
/** How a format's documents open set otherwise somewhere (0662). */
const formatExcepted = (id: string) => exceptedIn(props.formatExceptions, id);
/** The rows of a page's *Except* (0657, 0662): this device's, then each workspace of this hub's, each the default, on or off. */
function exceptionRows(ex: PersonExceptionsView, id: string, dflt: boolean): PageException[] {
  const value = (v: boolean | undefined) => (v === undefined ? 'default' : v ? 'on' : 'off');
  const of = (v: 'default' | 'on' | 'off') => (v === 'default' ? null : v === 'on');
  return [
    { key: 'here', label: P.onThisDevice, dflt, value: value(ex.here[id]), set: (v) => ex.setHere(id, of(v)), testid: `exception-here-${id}` },
    ...ex.workspaces.map((w): PageException => ({ key: `in:${w.key}`, label: P.inWorkspace(w.name), dflt, value: value(ex.in[w.key]?.[id]), set: (v) => ex.setIn(w.key, id, of(v)), testid: `exception-in-${id}` })),
  ];
}
/** Told to a feature's panel: whether another's key is in the same card of a topic (1009), as a provider's is. */
const keyBeside = (id: string) => (other: string): boolean =>
  [...topicsCards.value.values()].some((t) => [...t.first, ...t.rest].some((c) => c.panels.some((p) => p.feature === id) && c.components.includes(other)));
/**
 * Each panel drawn for a place (0669), the same function each time it is asked for, so that a change made in it (which
 * draws the page again) does not draw the panel again.
 */
const placeMounts = new WeakMap<SettingsPanel, Map<string, (el: HTMLElement) => () => void>>();
function placeMount(panel: SettingsPanel, id: string, key: string, place: YouPlace, view: YouPlacesView) {
  const by = placeMounts.get(panel) ?? new Map<string, (el: HTMLElement) => () => void>();
  placeMounts.set(panel, by);
  let m = by.get(`${id}:${key}`);
  if (!m) by.set(`${id}:${key}`, (m = (el) => panel.mount(el, { beside: null, you: view.at(id, place), keyHere: keyBeside(id) })));
  return m;
}
/**
 * Each panel drawn for no place (a component's `workspace` or `you` panel), the same function each time too: the page is
 * drawn again whenever anything it shows does (Settings' props come again each time the app is drawn, as it is at each
 * read of the workspace's link), and a panel drawn again loses what it was asking or what was being typed in it (a
 * backup's removal asked, 0544).
 */
const panelMounts = new WeakMap<SettingsPanel, (el: HTMLElement) => () => void>();
function panelMount(panel: SettingsPanel, id: string) {
  let m = panelMounts.get(panel);
  if (!m) panelMounts.set(panel, (m = (el) => panel.mount(el, { beside: null, keyHere: keyBeside(id) })));
  return m;
}
/** Where a `you` panel that says `varies` may be drawn for (0669): your default, this device, each workspace of this hub's. */
function placesOf(id: string, panel: SettingsPanel): PagePlace[] | undefined {
  const view = props.youPlaces;
  const varies = panel.varies ?? [];
  if (!view || !varies.length) return undefined;
  const set = view.set(id);
  const at = (key: string, label: string, place: YouPlace, isSet: boolean): PagePlace => ({
    key, label, set: isSet, mount: placeMount(panel, id, key, place, view), ...(place.kind === 'yours' ? {} : { reset: () => view.reset(id, place) }),
  });
  return [
    at('yours', P.everywhere, { kind: 'yours' }, false),
    ...(varies.includes('device') ? [at('here', P.onThisDevice, { kind: 'here' }, set.here)] : []),
    ...(varies.includes('workspace') ? view.workspaces.map((w) => at(`in:${w.key}`, P.inWorkspace(w.name), { kind: 'in', workspace: w.key }, set.in.includes(w.key))) : []),
  ];
}
// Components from elsewhere (0196, step 8), the host owner's, at the foot of the Device tab (0614), with the host's other downloads.
watch([attention, opened, tab], ([a, o, t]) => emit('listed', !o && !a && t === 'device'), { immediate: true });

// ── Opened at a place (0183: a component's link to where something is set): the component's page once the host has
// said it has it, the whole list behind it; anything chosen here meanwhile is not taken from the person.
function pageAt(kind: Kind, id: string): Opened | 'topic' | null {
  // Back from it, the list is at its tab (0614).
  const x = kind === 'features' ? featureRows.value.find((r) => r.id === id) : undefined;
  if (x) {
    // Whether its settings are in Running code or on its page is not known yet: waited for.
    if ((id === RUN_FEATURE || id === RENDER_FEATURE || x.scope === 'device') && !runsCodeKnown.value) return null;
    tab.value = tabOf(x);
    // Its settings are in a topic (1009): there, at its card.
    if (topicWith(x)) {
      emit('topic', topicWith(x)!, id);
      return 'topic';
    }
    // Its settings are the open workspace's alone (1086): in Workspace, at its card.
    if (props.workspaceName && settingsOf(x.part)['open-workspace']) {
      emit('workspace', id);
      return 'topic';
    }
    return { kind: 'feature', id };
  }
  if (kind === 'formats' && formatRows.value.some((r) => r.id === id)) {
    tab.value = 'you';
    return { kind: 'format', id };
  }
  return null;
}
if (props.at?.tab) tab.value = props.at.tab;
let waiting: { kind: Kind; id: string } | null = props.at?.kind && props.at.id ? { kind: props.at.kind, id: props.at.id } : null;
watch([featureRows, formatRows, runsCodeKnown], () => {
  const o = waiting && pageAt(waiting.kind, waiting.id);
  if (!o) return;
  waiting = null;
  if (o === 'topic') return;
  opened.value = o;
  placed = true;
}, { immediate: true });
watch(opened, () => (waiting = null));
// A component's page, asked for from its card in Workspace (1086): in the list, back to which goes ‹ Components.
watch(() => props.pageAsked, (p) => p && openFromTopic(p.id));
// Another place asked for while Settings is open (a panel's link to another component's key, 0427: References' to its
// provider's): gone to, as one opening Settings is.
watch(() => props.at, (at) => {
  if (at?.tab) {
    attention.value = false;
    opened.value = null;
    tab.value = at.tab;
  }
  if (!at?.kind) return;
  attention.value = false;
  const o = at.id ? pageAt(at.kind, at.id) : null;
  opened.value = o === 'topic' ? null : o;
  placed = true;
  // Not known yet: opened once it is (after the change of `opened` has cleared what was waiting).
  const id = at.id;
  if (!o && id) void nextTick(() => (waiting = { kind: at.kind!, id }));
});

/** Which switch a feature's cell in a column has: the workspace's, yours, or this device's (0592: one each, at its level). */
function switchOf(c: Level, x: FeatureRow): 'workspace' | 'person' | 'device' {
  if (c === 'on') return x.scope;
  if (c === 'you') return 'person';
  return c === 'device' ? 'device' : 'workspace';
}
/** The column's head under Needs attention: its one switch. */
const heads = computed(() => ({
  on: { label: S.components.onHead, who: S.components.onHeadWho, about: S.components.onHeadAbout },
}));
/** What a feature's settings for you say they apply to: on every device of yours where your settings follow you (0205). */
const featureSettingsYou = computed(() => (props.here ? S.components.featureSettingsYouKept : S.components.featureSettingsYou));

// ── What a component's page shows (0585, step 2): drawn by ComponentPage. Each level it is switched at, never hidden:
// where this person may not change it, who decides it or what it waits for.
async function setDevice(id: string, on: boolean) {
  featureError.value = null;
  try {
    await props.setDeviceFeature?.(id, on);
    // Taken by every workspace by now: what runs code there asked again, so an environment switched off is not said.
    loadComponents(props.api, props.workspaceName);
  } catch (e) {
    featureError.value = S.features.failed(featureRows.value.find((x) => x.id === id)?.label ?? id, (e as Error).message);
  }
}
/** A feature's settings panels, in use: the workspace's, yours, yours of the open workspace (1086), this device's while it is on here (0417 §10). */
function panelsOf(x: FeatureRow): PagePanel[] {
  const settings = settingsOf(x.part);
  const panels: PagePanel[] = [];
  const add = (key: SettingsPanelPlace, panel: SettingsPanel, note: string, testid: string, places?: PagePlace[]) =>
    panels.push({ key, feature: x.id, label: panel.label, note, mount: panelMount(panel, x.id), testid: `${testid}-${x.id}`, ...(places ? { places } : {}) });
  if (settings.workspace) add('workspace', settings.workspace, S.components.featureSettingsFor(props.workspaceName ?? ''), 'feature-settings');
  if (settings.you) add('you', settings.you, featureSettingsYou.value, 'feature-you', placesOf(x.id, settings.you));
  // What is yours of the open workspace alone (1086): in Settings › Workspace, and here.
  if (settings['open-workspace'] && props.workspaceName) add('open-workspace', settings['open-workspace'], S.components.featureSettingsOpen(props.workspaceName), 'feature-here');
  if (settings.device && x.status && chosenOn(x.status, choices.value)) add('device', settings.device, S.components.featureSettingsDevice, 'feature-device');
  return panels;
}
/**
 * A feature's cards in a topic (1009), as its page has them (1027): its own and those of the ones listed with it (0667),
 * or, where it is a part of another's card (Zotero, in the Library's), that part. What the page is headed by, or says at
 * its foot, is not said again: its name, and that it is off.
 */
function cardsOnPage(x: FeatureRow): TopicCard[] {
  const all = [...topicsCards.value.values()].flatMap((t) => [...t.first, ...t.rest]);
  const ids = [x.id, ...listedOf(x).map((r) => r.id)];
  const own = all.filter((c) => ids.includes(c.from.id));
  return (own.length ? own : all.flatMap((c) => c.parts).filter((c) => ids.includes(c.from.id)))
    .filter((c) => !c.off || c.computer)
    .map((c) => ({ ...c, title: c.title !== x.label ? c.title : c.panels.length || c.computer ? P.settings : P.keys, ...(c.off ? { off: null, who: P.thisComputer } : {}) }));
}
const featurePage = computed(() => {
  const o = opened.value;
  const asked = o?.kind === 'feature' ? featureRows.value.find((r) => r.id === o.id) : undefined;
  // One listed with another (0667) has that one's page.
  const x = asked && (listedWithIn(asked, featureRows.value) ?? asked);
  if (!x) return null;
  const rel = props.featureRelations.get(x.id);
  const ws = props.workspaceName;
  const st = x.status;
  const parent = featureRows.value.find((r) => r.id === partOf.value.get(x.id)) ?? null;
  const parts = featureRows.value.filter((r) => partOf.value.get(r.id) === x.id && !listedWithIn(r, featureRows.value));
  /** Those listed with it (0667): their settings and keys are on its page, under their names. */
  const listedHere = featureRows.value.filter((r) => listedWithIn(r, featureRows.value) === x);
  const kept = !!props.kept?.includes(x.id);
  const levels: PageLevel[] = [];
  // One level each (0592): the workspace's, for everyone in it; yours, in every workspace; or this device's.
  if (x.scope === 'workspace') {
    levels.push({
      id: 'workspace', label: ws ? `“${ws}”` : L.workspace, who: L.workspaceWho, on: !!st?.workspace,
      may: !!(ws && st?.mayChange && featureBusy.value === null && !(st.workspace && kept)),
      why: !ws ? S.components.noWorkspace : !st ? L.notHere : st.workspace && kept ? S.components.onlyEditor : !st.mayChange ? P.setByWorkspace(ws) : null,
      set: (on) => void setFeature(x, on),
    });
  } else if (x.scope === 'person') {
    // Your default (0657), as the list's switch; mixed where it is set otherwise somewhere.
    const on = !!st && defaultOn(st, choices.value);
    const keptOn = !!st && chosenOn(st, choices.value) && kept;
    // Set always so by the server keeping your identity (0699): no switch, and said why.
    const fixed = !!st && fixedOn(st, choices.value) !== null;
    levels.push({ id: 'you', label: P.onForYou, who: '', on, mixed: !fixed && excepted(x.id), may: !!st && !!props.setPersonFeature && !keptOn && !fixed, why: fixed ? S.components.setByServer(choices.value.serverName ?? '') : keptOn ? S.components.onlyEditor : null, set: (on) => props.setPersonFeature?.(x.id, on) });
  } else {
    const lacks = rel?.lacks ?? [];
    levels.push({ id: 'device', label: P.thisDevice, who: P.thisDeviceWho, on: !!st && chosenOn(st, choices.value), may: !!st && !!props.setDeviceFeature && !lacks.length, why: lacks.length ? S.components.lacks(lacks) : null, set: (on) => void setDevice(x.id, on) });
  }
  // Its exceptions (0657).
  const exceptions = x.scope === 'person' && st && props.exceptions && fixedOn(st, choices.value) === null ? exceptionRows(props.exceptions, x.id, defaultOn(st, choices.value)) : [];
  // Its settings, and those of the ones listed with it (0667), under their names; not those a topic has (1009).
  const panels = [...panelsOf(x).filter((p) => !x.topic || p.key === 'open-workspace'), ...listedHere.filter((r) => !r.topic).flatMap((r) => panelsOf(r).map((p) => ({ ...p, key: `${p.key}:${r.id}`, title: r.label })))];
  const partLabels = new Set(parts.map((r) => r.label));
  const relations: PageLine[] = [];
  const needs = (rel?.needs ?? []).filter((l) => l !== parent?.label);
  const waits = waitingFor(x);
  if (needs.length && !waits.length) relations.push({ text: S.components.needs(needs), testid: `feature-needs-${x.id}` });
  if (addsToBesides(x, parent).length) relations.push({ text: S.components.addsTo(addsToBesides(x, parent)), testid: `feature-adds-to-${x.id}` });
  const builtOnBy = (rel?.builtOnBy ?? []).filter((l) => !partLabels.has(l));
  if (builtOnBy.length) relations.push({ text: S.components.builtOnBy(builtOnBy), testid: `feature-built-on-${x.id}` });
  const problems: PageLine[] = [];
  if (waits.length) problems.push({ text: S.components.waitsFor(waits), testid: `feature-needs-${x.id}` });
  if (rel?.unprovided.length) problems.push({ text: S.components.unprovided(rel.unprovided), testid: `feature-unprovided-${x.id}` });
  if (rel && rel.otherVersion !== null) problems.push({ text: S.components.otherVersion(rel.otherVersion, POINTS['kuraa.page']), testid: `feature-other-version-${x.id}` });
  for (const q of rel?.passedOver ?? []) problems.push({ text: S.components.passedOver(q.point, q.version, q.owner, q.offered), testid: `feature-passed-over-${x.id}` });
  if (rel?.lacks.length && x.scope !== 'device') problems.push({ text: S.components.lacks(rel.lacks), testid: `feature-lacks-${x.id}` });
  // Its page part could not start (1000 K2), and why.
  if (rel && rel.couldNotStart !== null) problems.push({ text: S.components.couldNotStart(rel.couldNotStart), testid: `feature-could-not-start-${x.id}` });
  for (const r of rel?.refused ?? []) problems.push({ text: S.components.refused(r), testid: `feature-refused-${x.id}` });
  for (const e of unavailableOf(x)) problems.push({ text: S.components.unavailable(e.message), testid: `environment-unavailable:${e.id}` });
  // Running code with no environment loaded (0427 §6): none of it runs here.
  if (x.id === RUN_FEATURE && runsCode.value && !components.value!.environments.length) problems.push({ text: S.components.noEnvironment });
  if (featureError.value) problems.push({ text: featureError.value });
  const about: PageLine[] = [
    ...blocksOf(x.id).map((b) => ({ text: S.components.draws(b.languages), testid: `block:${b.id}` })),
    ...enginesOf(x.id).map((e) => ({ text: S.components.gives.engine(e.label, e.on), testid: `engine:${e.id}` })),
    ...environmentsOf(x.id).map((e) => ({ text: S.components.gives.environment(envName(e.label), e.on) + (e.sandboxed ? '' : S.components.notSandboxed), testid: `environment:${e.id}` })),
    ...renderersOf(x.id).map((r) => ({ text: S.components.gives.renderer(r.label), testid: `renderer:${r.id}` })),
    ...offeredOf(x.id),
  ];
  return {
    id: x.id, title: x.label, description: x.description, partOf: parent && { id: parent.id, label: parent.label }, parts: parts.map((r) => ({ id: r.id, label: r.label })),
    about, relations, problems, levels, exceptions, noLevel: null, panels, cards: cardsOnPage(x), opensAs: null,
    // Off here, so its settings (if it has any) cannot be drawn; on with no page part, it has none to draw. With no
    // workspace open, off because there is none to be on in (0874): said so.
    panelsLater: !x.part && !(st?.on && chosenOn(st, choices.value)) ? (ws ? P.notInUse : P.notInUseNoWorkspace) : null,
    credentials: [x, ...listedHere].filter((r) => !r.topic).flatMap((r) => featureKeys(r.id)), computer: !x.topic && hasComputer(x.id), tools: [x, ...listedHere].flatMap((r) => toolsOf(r.id)),
  };
});
const formatPage = computed(() => {
  const o = opened.value;
  const t = o?.kind === 'format' ? formatRows.value.find((r) => r.id === o.id) : undefined;
  if (!t) return null;
  const opens = formatsOpened.value.filter((f) => f.id === t.id);
  return {
    id: t.id, title: t.label, description: t.description, partOf: null, parts: [],
    about: [...(t.extensions.length ? [{ text: S.components.files(t.extensions.join(', ')) }] : []), ...offeredOf(t.id)], relations: [], problems: [], levels: [], exceptions: [], noLevel: P.noLevel, panels: [],
    // How its documents open, where there are two ways: Editor's too (1009, 1019), here for it alone.
    cards: [], opensAs: opens.length ? { formats: opens, places: opensAsPlaces(opens) } : null,
    panelsLater: null, credentials: [], computer: hasComputer(t.id), tools: toolsOf(t.id),
  };
});
// ── The topics (1009): the settings of the components that name one, whichever tab each is listed under; the app's own
// first, then the core's way documents open (Editor's), then the rest by name.
/** The formats whose documents open as formatted text or in the Source view (1019): those whose editor does something. */
const formatsOpened = computed(() => formatRows.value.filter((t) => props.editors[t.id] && edits(props.editors[t.id]!)).map((t) => ({ id: t.id, label: t.label })));
/** How documents of these formats open for each place it may be set for (0662): your default, this device, each workspace of this hub's. */
function opensAsPlaces(formats: { id: string }[]): OpensAsPlace[] {
  const ids = formats.map((f) => f.id);
  const dflt = (id: string) => !props.editorsOff.includes(id);
  const yours: OpensAsPlace = { key: 'yours', label: P.everywhere, set: false, formatted: dflt, mixed: formatExcepted, choose: (id, on) => emit('editing', id, on) };
  const ex = props.formatExceptions;
  if (!ex) return [yours];
  const place = (key: string, label: string, by: Record<string, boolean>, set: (id: string, on: boolean | null) => void): OpensAsPlace => ({
    key, label, set: ids.some((id) => id in by), formatted: (id) => by[id] ?? dflt(id), mixed: () => false, choose: set,
    reset: () => ids.filter((id) => id in by).forEach((id) => set(id, null)),
  });
  return [yours, place('here', P.onThisDevice, ex.here, ex.setHere), ...ex.workspaces.map((w) => place(`in:${w.key}`, P.inWorkspace(w.name), ex.in[w.key] ?? {}, (id, on) => ex.setIn(w.key, id, on)))];
}
/** Turning a feature on from its topic, by the switch it has in the list, where this person may; null where not. */
function turnOnOf(x: FeatureRow): (() => void) | null {
  const st = x.status;
  if (!st) return null;
  if (x.scope === 'workspace') return props.workspaceName && st.mayChange && featureBusy.value === null ? () => void setFeature(x, true) : null;
  if (x.scope === 'device') return props.setDeviceFeature ? () => void setDevice(x.id, true) : null;
  return props.setPersonFeature && fixedOn(st, choices.value) === null && !excepted(x.id) ? () => props.setPersonFeature?.(x.id, true) : null;
}
/** Why a feature a topic lists is not in use, besides being off; null where that is all. */
function offWhy(x: FeatureRow): string | null {
  const st = x.status;
  const rel = props.featureRelations.get(x.id);
  if (rel?.lacks.length) return S.components.lacks(rel.lacks);
  if (x.scope === 'workspace' && !props.workspaceName) return P.notInUseNoWorkspace;
  if (!st) return L.notHere;
  if (!wanted(x)) return x.scope === 'workspace' && !st.mayChange ? P.setByWorkspace(props.workspaceName ?? '') : x.scope === 'person' && fixedOn(st, choices.value) !== null ? S.components.setByServer(choices.value.serverName ?? '') : null;
  if (waitingFor(x).length) return S.components.waitsFor(waitingFor(x));
  if (rel?.unprovided.length) return S.components.unprovided(rel.unprovided);
  if (rel && rel.otherVersion !== null) return S.components.otherVersion(rel.otherVersion, POINTS['kuraa.page']);
  if (rel && rel.couldNotStart !== null) return S.components.couldNotStart(rel.couldNotStart);
  // Wanted, but what it needs is on in no workspace, as none is open (0874).
  return !x.part && !props.workspaceName ? P.notInUseNoWorkspace : null;
}
/** Those listed with a feature (0667), whose settings are with its own: Library sources, the Library's. */
const listedOf = (x: FeatureRow) => featureRows.value.filter((r) => listedWithIn(r, featureRows.value) === x);
/**
 * A feature's cards in its topic: none where it is on with nothing to set (yet). One, but where its settings are for
 * different people (Running code's, for this computer and for the workspace): one for each. `serving`: the features of
 * the same topic that serve it, in its card.
 */
function topicCards(x: FeatureRow, serving: FeatureRow[] = []): TopicCard[] {
  const listed = listedOf(x).filter((r) => r.topic === x.topic);
  const components = [x, ...listed, ...serving].map((r) => r.id);
  const from = { id: x.id, label: x.label };
  // Not what is the open workspace's alone (1086): in Workspace, where a topic's are for you everywhere.
  const inTopic = (r: FeatureRow) => panelsOf(r).filter((p) => p.key !== 'open-workspace');
  const own = inTopic(x);
  const why = offWhy(x);
  if (!own.length && (!wanted(x) || why)) {
    const lacks = !!props.featureRelations.get(x.id)?.lacks.length;
    // Off for you, a computer of yours may run code for others all the same: what its owner sets of it, still there.
    return [{
      id: x.id, components, title: x.label, from, who: null, panels: [], keys: [], computer: x.scope === 'person' && hasComputer(x.id), parts: [],
      off: { why, turnOn: wanted(x) || lacks ? null : turnOnOf(x), byPlace: !!x.status && x.scope === 'person' && excepted(x.id) },
    }];
  }
  const panels = [...own, ...listed.flatMap(inTopic)];
  const keys = [x, ...listed].flatMap((r) => featureKeys(r.id));
  const parts = serving.flatMap((r) => topicCards(r));
  const computer = hasComputer(x.id);
  const cards: TopicCard[] = [];
  const card = (c: Partial<TopicCard>) => cards.push({ id: x.id, components, title: x.label, from, who: null, panels: [], keys: [], computer: false, parts: [], off: null, ...(x.topic === 'connections' ? { keysFirst: true } : {}), ...c });
  if (computer) card({ computer, who: P.thisComputer });
  if (panels.length || keys.length || parts.length) {
    const device = panels.every((p) => p.key === 'device');
    const you = panels.every((p) => p.key === 'you');
    card({
      id: computer ? `${x.id}:more` : x.id, title: own.length === 1 && panels.length === 1 ? own[0]!.label : x.label,
      who: you || panels.length > 1 ? null : device ? S.components.featureSettingsDevice : panels[0]!.note, panels, keys, parts,
    });
  }
  return cards;
}
const topicRows = (t: SettingsTopic) => featureRows.value.filter((x) => x.topic === t);
/**
 * Each topic's cards: the app's own first (and Running code before what it runs in), then the rest by name; one that
 * serves another there, with nothing set of it but a key, in that one's card.
 */
const topicsCards = computed(() => new Map(SETTINGS_TOPICS.map((t) => {
  const rows = topicRows(t).toSorted((a, b) => a.label.localeCompare(b.label));
  const servedBy = (x: FeatureRow) => rows.find((r) => r.id === partOf.value.get(x.id)) ?? null;
  const within = (x: FeatureRow) => !!servedBy(x) && !Object.keys(settingsOf(x.part)).length && !hasComputer(x.id);
  const cards = (some: FeatureRow[]) => some
    .filter((x) => !within(x) && !listedWithIn(x, rows))
    .flatMap((x) => topicCards(x, rows.filter((r) => within(r) && servedBy(r) === x && !listedWithIn(r, rows))));
  const leads = (x: FeatureRow) => x.category === 'system' || x.id === RUN_FEATURE;
  return [t, { first: cards(rows.filter(leads)), rest: cards(rows.filter((x) => !leads(x))) }] as const;
})));
/** The topic a feature's settings are in, where it has any there: its own, or that of one listed with it. */
const topicWith = (x: FeatureRow): SettingsTopic | null =>
  SETTINGS_TOPICS.find((t) => [...topicsCards.value.get(t)!.first, ...topicsCards.value.get(t)!.rest].some((c) => c.components.includes(x.id))) ?? null;
/** The components' cards in Workspace (1086), by name. */
const perWorkspace = computed(() => (props.workspaceName ? featureRows.value.flatMap((x) => settingsOf(x.part)['open-workspace']?.label ?? []).toSorted((a, b) => a.localeCompare(b)) : []));
const topicPage = computed(() => {
  const t = props.topic;
  if (!t) return null;
  return {
    topic: t, at: props.topicAt ?? null, ...topicsCards.value.get(t)!,
    perWorkspace: t === 'connections' ? perWorkspace.value : [],
    formats: t === 'editor' ? formatsOpened.value : [], opensAsPlaces: opensAsPlaces(formatsOpened.value),
  };
});
/** The topics with anything in them here: the others are not listed; and whether that is all of them yet (Running code's). */
watch([() => SETTINGS_TOPICS.filter((t) => topicRows(t).length || (t === 'editor' && formatsOpened.value.length)), runsCodeKnown] as const, ([now, known], [was, knew]) => {
  if (now.join() !== was?.join() || known !== knew) emit('topics', now, known);
}, { immediate: true });
/** A component's page from its topic: in the list, back to which goes ‹ Components. */
function openFromTopic(id: string) {
  emit('list');
  const x = featureRows.value.find((r) => r.id === id);
  if (x) tab.value = tabOf(x);
  openPage('feature', id);
}

const shownPage = computed(() => featurePage.value ?? formatPage.value);
// A page whose component the host no longer lists (gone meanwhile) closes.
watch(shownPage, (p) => {
  if (opened.value && !p && !waiting) opened.value = null;
});
</script>

<template>
  <div ref="root" class="settings-components">
    <!-- A topic (1009), in place of the list, which stays as it was. -->
    <template v-if="topicPage">
      <div v-if="featureError" class="components-error" role="alert">{{ featureError }}</div>
      <!-- The kinds of notification, yours (1114 §7): the core's own part of this topic, over the components' cards. -->
      <SettingsNoticeKinds v-if="topicPage.topic === 'notifications'" :hub="hub" />
      <SettingsTopicPage
        :key="topicPage.topic"
        v-bind="topicPage"
        :api="api"
        :can-connect="!!credentials?.canConnect"
        :kept-on-server="!!credentials?.onServer"
        @open="openFromTopic"
        @you="emit('you')"
        @workspace="emit('workspace', null)"
      >
        <template #computer="{ id }"><ComputerSettings v-bind="computerOf(id)" /></template>
      </SettingsTopicPage>
    </template>
    <!-- A component's page (0585, step 2), in place of the list. -->
    <ComponentPage
      v-else-if="shownPage"
      :key="shownPage.id"
      v-bind="shownPage"
      :api="api"
      :credential-note="featureSettingsYou"
      :can-connect="!!credentials?.canConnect"
      :kept-on-server="!!credentials?.onServer"
      :allow-installs="!!tools?.allowInstalls"
      @back="back()"
      @open="(id) => openPage('feature', id)"
      @tool="(t, a) => toolAction(t, a)"
    >
      <!-- A device's component's options (1000 M1: an engine's images), its owner's; and rendering's settings, where code runs nowhere. -->
      <template #computer="{ id }"><ComputerSettings v-bind="computerOf(id)" /></template>
      <template #kinds><SettingsNoticeKinds :hub="hub" :feature="shownPage.id" /></template>
    </ComponentPage>
    <form v-else :data-testid="canChangeSettings ? 'preferences-components' : undefined" novalidate @submit.prevent>
      <!-- A tab for each level (0614): You, Workspace, Device; under each, every group a card of its own, its rows in it. -->
      <section class="components-parts" data-testid="components">
        <ErrorBanner v-if="componentsError" :error="componentsError" inline />
        <!-- Not said twice, where both could not be asked for one reason: the host not reached (1015). -->
        <ErrorBanner v-if="toolError && !sameProblem" :error="toolError" inline />
        <!-- How many are on for you; and how many need attention, pressed to show only those (0592, step 3). -->
        <!-- Whose each tab's switches are, behind a (?) (0657). -->
        <p v-if="available" class="pref-note components-count">
          <span data-testid="components-count">{{ S.sections.componentsOn(available.on, available.of, 0) }}<template v-if="available.attention"> ·
            <button type="button" class="components-attention" :aria-pressed="attention" data-testid="show-attention" @click="toggleAttention()">{{ attention ? S.components.parts.showAll : S.components.parts.attentionCount(available.attention) }}</button>
          </template></span>
          <HelpTip :about="S.components.tabsLabel"><span v-for="t in TABS" :key="t" :data-testid="`components-about-${t}`">{{ tabsAbout[t] }}</span></HelpTip>
        </p>
        <div v-if="featureError" class="components-error" role="alert">{{ featureError }}</div>

        <!-- The tabs, kept in view as the list scrolls; reka-ui's (0353): arrows, Home and End go between them. Needs
             attention, pressed, lists only those, in place of them. -->
        <TabsRoot v-model="tab" class="component-tabs-root">
          <TabsList v-if="!attention" class="component-tabs" :aria-label="S.components.tabsLabel" data-testid="component-tabs" loop>
            <TabsTrigger v-for="t in TABS" :key="t" :value="t" class="component-tab" :data-testid="`components-tab:${t}`">
              {{ S.components.tabs[t] }}<span v-if="tabAttention[t]" class="component-tab-attention" :title="S.components.parts.attentionCount(tabAttention[t])">{{ tabAttention[t] }}</span>
            </TabsTrigger>
          </TabsList>
          <component :is="attention ? 'div' : TabsContent" :value="tab" class="component-tab-body" :data-level="attention ? 'attention' : tab" :data-testid="attention ? undefined : `components-${tab}`">
            <!-- Which component does it, where several offer to (0417 §7), over the tab's own switches (1007). -->
            <SlotChoices v-if="!attention && tab === 'workspace' && workspaceName" scope="workspace" :offers="slotOffers" :may-choose="features.some((x) => x.mayChange)" :set-slot="setSlot" />
            <SlotChoices v-if="!attention && tab === 'device'" scope="device" :offers="slotOffers" :may-choose="true" :set-slot="setSlot" />
            <p v-if="!attention && !cards.length" class="muted components-note" data-testid="components-empty">{{ tab === 'workspace' && !workspaceName ? S.components.noWorkspace : S.components.tabEmpty }}</p>

            <section v-for="c in cards" :key="c.key" class="settings-part component-panel component-card" :data-card="c.key" :data-testid="c.testid">
              <!-- Its name and how many, folded and unfolded from its head. -->
              <header class="component-card-head">
                <h4 v-if="c.foldable">
                  <button type="button" class="component-group-toggle" :aria-expanded="!isFolded(c)" :data-testid="`group-toggle:${foldName(c)}`" @click="toggleGroup(c)">
                    <span class="component-group-caret" aria-hidden="true">›</span>{{ c.title }}<span class="component-group-n">{{ c.n }}</span>
                  </button>
                  <HelpTip v-if="c.about" :text="c.about" :about="c.title" />
                </h4>
                <h4 v-else>{{ c.title }}<span class="component-group-n">{{ c.n }}</span><HelpTip v-if="c.about" :text="c.about" :about="c.title" /></h4>
              </header>
              <template v-if="isFolded(c)" />
              <!-- A group of features (0585 §6, 0610). -->
              <template v-else-if="c.kind === 'features'">
                <table class="component-table">
                  <!-- Under Needs attention, the one column says where each is switched. -->
                  <thead v-if="c.level === 'on'">
                    <tr>
                      <th scope="col" class="component-col-name">{{ S.components.component }}</th>
                      <th scope="col" :title="heads.on.about" data-testid="column:on"><span>{{ heads.on.label }}</span><span class="component-col-about">{{ heads.on.who }}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    <!-- Each part straight after the feature it serves, set in (0585, step 1). -->
                    <template v-for="{ row: x, serves } in c.entries" :key="x.id">
                      <tr :class="['component-row', { 'component-part': serves }]" :data-part-of="serves?.id" :data-testid="`component:feature:${x.id}`">
                        <td class="component-text">
                          <!-- Its name opens its page (0585, step 2): where it is on, its settings, how it stands with others. -->
                          <span class="component-name"><button type="button" class="component-open" :title="x.description || S.components.page.open(x.label)" :data-testid="`open-component-${x.id}`" @click="openPage('feature', x.id)">{{ x.label }}</button></span>
                          <!-- The blocks it draws (0585). -->
                          <span v-for="b in blocksOf(x.id)" :key="`block:${b.id}`" class="component-about" :data-testid="`block:${b.id}`">{{ S.components.draws(b.languages) }}</span>
                          <!-- What keeps it from working, in its row (0146). -->
                          <template v-if="featureRelations.get(x.id)">
                            <span v-if="waitingFor(x).length" class="component-about component-unavailable" :data-testid="`feature-needs-${x.id}`">{{ S.components.waitsFor(waitingFor(x)) }}</span>
                            <span v-if="featureRelations.get(x.id)!.unprovided.length" class="component-about component-unavailable" :data-testid="`feature-unprovided-${x.id}`">{{ S.components.unprovided(featureRelations.get(x.id)!.unprovided) }}</span>
                            <span v-if="featureRelations.get(x.id)!.otherVersion !== null" class="component-about component-unavailable" :data-testid="`feature-other-version-${x.id}`">{{ S.components.otherVersion(featureRelations.get(x.id)!.otherVersion!, POINTS['kuraa.page']) }}</span>
                            <span v-for="p in featureRelations.get(x.id)!.passedOver" :key="`${p.point}@${p.version}`" class="component-about component-unavailable" :data-testid="`feature-passed-over-${x.id}`">{{ S.components.passedOver(p.point, p.version, p.owner, p.offered) }}</span>
                          </template>
                          <!-- What this device lacks that it needs (0369): not used here. -->
                          <span v-if="featureRelations.get(x.id)?.lacks.length" class="component-about component-unavailable" :data-testid="`feature-lacks-${x.id}`">{{ S.components.lacks(featureRelations.get(x.id)!.lacks) }}</span>
                          <!-- What the shell refused of it on this page (0417 §2): keys something else has, a surface it cannot place. -->
                          <span v-for="r in featureRelations.get(x.id)?.refused ?? []" :key="r" class="component-about component-unavailable" :data-testid="`feature-refused-${x.id}`">{{ S.components.refused(r) }}</span>
                          <!-- Where its code would run, not available (0427 §6): what to see to is on its page. -->
                          <span v-for="e in unavailableOf(x)" :key="`environment:${e.id}`" class="component-about component-unavailable" :data-testid="`feature-unavailable-${x.id}`">{{ S.components.unavailable(e.message) }}</span>
                        </td>
                        <td class="component-cell">
                          <!-- For everyone in the open workspace (by whoever may change its settings). -->
                          <template v-if="switchOf(c.level, x) === 'workspace'">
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
                          </template>
                          <!-- A person's feature (0417 §10): your default, with a workspace open or none, kept with your settings;
                               mixed where its page sets it otherwise for a workspace or this device (0657). -->
                          <template v-else-if="switchOf(c.level, x) === 'person'">
                            <label v-if="x.status" class="component-check">
                              <input
                                type="checkbox"
                                :checked="defaultOn(x.status, choices)"
                                :indeterminate="fixedOn(x.status, choices) === null && excepted(x.id)"
                                :disabled="fixedOn(x.status, choices) !== null || (chosenOn(x.status, choices) && !!kept?.includes(x.id))"
                                :title="fixedOn(x.status, choices) !== null ? S.components.setByServer(choices.serverName ?? '') : kept?.includes(x.id) ? S.components.onlyEditor : excepted(x.id) ? S.components.parts.mixed(x.label) : undefined"
                                :aria-label="S.components.onForYou(x.label)"
                                :data-testid="`feature-person-${x.id}`"
                                @change="setPersonFeature?.(x.id, checked($event))"
                              >
                            </label>
                            <span v-else class="component-none" :title="L.notHere">–</span>
                          </template>
                          <!-- A device's feature (0417 §10): on or off for this device. -->
                          <template v-else>
                            <label v-if="x.status" class="component-check">
                              <input
                                type="checkbox"
                                :checked="chosenOn(x.status, choices)"
                                :disabled="!setDeviceFeature || !!featureRelations.get(x.id)?.lacks.length"
                                :aria-label="S.components.deviceOn(x.label)"
                                :data-testid="`feature-this-device-${x.id}`"
                                @change="setDevice(x.id, checked($event))"
                              >
                            </label>
                            <span v-else class="component-none" :title="L.notHere">–</span>
                          </template>
                        </td>
                      </tr>
                    </template>
                    <!-- What the workspace has on that this host lacks (0201). -->
                    <tr v-for="id in c.missing" :key="`missing:${id}`" class="component-row" :data-testid="`component:feature-missing:${id}`">
                      <td class="component-text">
                        <span class="component-name">{{ id }}</span>
                        <span class="component-about component-unavailable" :data-testid="`feature-missing-${id}`">{{ S.components.featureMissing }}</span>
                      </td>
                      <td class="component-cell"><span class="component-none" :title="S.components.featureMissing">–</span></td>
                    </tr>
                  </tbody>
                </table>
              </template>

              <!-- What your server has on for you that is not here (1152): added in Your components, where it says from where. -->
              <template v-else-if="c.kind === 'server'">
                <table class="component-table">
                  <tbody>
                    <tr v-for="m in serverMissing" :key="m.id" class="component-row" :data-testid="`component:server-missing:${m.id}`">
                      <td class="component-text">
                        <span class="component-name">{{ m.label }}</span>
                        <span v-if="!m.git" class="component-about">{{ S.components.serverMissingAsk }}</span>
                      </td>
                      <td v-if="m.git && editable" class="component-cell"><button type="button" :data-testid="`server-missing-add-${m.id}`" @click="addFrom(m.git)">{{ S.components.serverMissingAdd }}</button></td>
                    </tr>
                  </tbody>
                </table>
              </template>

              <!-- Document formats: every one the host has, on (0201); how their documents open is Editor's (1009, 1019). -->
              <template v-else-if="c.kind === 'formats'">
                <table class="component-table">
                  <tbody>
                    <tr v-for="t in formatRows" :key="t.id" class="component-row" :data-testid="`component:format:${t.id}`">
                      <td class="component-text">
                        <span class="component-name"><button type="button" class="component-open" :title="t.description || S.components.page.open(t.label)" :data-testid="`open-component-${t.id}`" @click="openPage('format', t.id)">{{ t.label }}</button></span>
                        <span v-if="t.extensions.length" class="component-about">{{ S.components.files(t.extensions.join(', ')) }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </template>

              <!-- Blocks (0196, step 12): the block renderers this page has that no feature listed brings (0585: a feature's are in its row). -->
              <template v-else-if="c.kind === 'blocks'">
                <table class="component-table">
                  <tbody>
                    <tr v-for="r in ownBlocks" :key="r.id" class="component-row" :data-testid="`component:block:${r.id}`">
                      <td class="component-text">
                        <span class="component-name">{{ r.label }}</span>
                        <span class="component-about">{{ S.components.blockLanguages(r.languages) }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </template>

              <!-- Downloads neither a feature nor a format here gives: the host's all the same. -->
              <template v-else-if="tools">
                <div class="component-text">
                  <ComponentTool v-for="t in strayTools" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
                </div>
              </template>
            </section>
          </component>
        </TabsRoot>
      </section>
    </form>
  </div>
</template>
