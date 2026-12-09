<script lang="ts">
import type { ComponentKind as Kind, ComponentsPlace } from './settingsSections.js';

/** How many components are on for this person, and how many need attention (0585, step 3): said beside the section's name. */
export type ComponentsAvailable = { on: number; attention: number };
/**
 * Which rows the list shows (0585, step 3), the filter in place of the tiers' tabs (0201, step 1b): every component;
 * those that need attention; those the open workspace switches; those you do; those this device does.
 */
export type ComponentsShow = 'all' | 'attention' | 'workspace' | 'you' | 'device';
/** The filter chosen last, kept while the window is open (Settings closed and opened again shows it). */
let lastShow: ComponentsShow | null = null;
/** The kinds each filter lists, in order. */
const SHOW_KINDS: Record<ComponentsShow, Kind[]> = {
  all: ['formats', 'blocks', 'features'],
  attention: ['features'],
  workspace: ['features'],
  you: ['formats', 'features'],
  device: ['features'],
};
/** The feature whose page has whether code runs, and where (0585, step 3): Running code's. */
const RUN_FEATURE = 'code';
</script>

<script setup lang="ts">
// Settings › Components (decisions 0083, 0084, 0095, 0104, 0201; listed by what they are since 0585): one list of
// every component, by kind (document formats, blocks, features), with a filter in place of the tiers' tabs (0585,
// step 3): All; Needs attention (only while something does); This workspace decides; You decide; This device. What
// each holds:
//
// - All: every component this host has (0201: none is off for the host), each row saying how it stands for this
//   person (on or off for the open workspace, hidden for you; on or off for you; for this device, or not used here)
//   with its one switch where it is switched: the workspace's for a workspace's feature (disabled for whoever may not
//   change its settings), yours for a person's, this device's for a device's (0417 §10). A format says nothing
//   switches it. Downloads that no component here gives, at the foot.
// - Needs attention: the features that keep from working here (waiting for a feature they need while wanted on,
//   written for another version, refused by the shell, an environment of theirs not available), and those the
//   workspace has on that this host lacks; as All shows them.
// - This workspace decides: a workspace's features, on or off for everyone in it, saved in it at once (by whoever
//   may change its settings); and those it has on that this host lacks.
// - You decide: a format's formatting as you type, a workspace's feature shown or hidden for you, a person's feature
//   on or off for you in every workspace (kept with your settings, 0417 §10); on this browser, or your devices (0205).
// - This device: a device's features, on or off here (as Settings › Host's card, which keeps their settings).
//
// What only serves another component is listed with it (0585, step 1): a feature's block renderers in its row; a
// part (a source, a voice, an import plan, a kind of annotation or of device: partsOf) straight after the feature it
// serves, set in, with its own switch. Blocks are left only those no feature brings.
//
// A component's name opens its page (0585, step 2, ComponentPage), in place of the list: every level it is switched
// at, its settings for the workspace and for you, your keys for it, what it gives to running code, its downloads; and
// for Running code, the host owner's switches for whether code runs and where (step 3). Which components the host has
// is decided as it starts (--component); what may not be changed here is shown, not offered. How many are on for
// this person, and how many need attention, is said to the window and at the head of the list (`available`).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { POINTS, type FeatureStatus } from '@kuraa-writer/page-kit';
import type { ComponentsInfo, CredentialsInfo, HostApi, ToolInfo, ToolsInfo } from './api.js';
import ComponentTool from './ComponentTool.vue';
import ComponentPage, { type PageLevel, type PageLine, type PagePanel } from './ComponentPage.vue';
import { chosenOn, partsOf, type ActiveFeature, type FeatureChoices, type FeatureRelations } from './features.js';
import { FEATURE_CATEGORIES, type FeatureCategory, type FeatureScope } from '@kuraa-writer/feature-kit';
import { settingsOf } from './pointsInUse.js';
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
import type { DeviceOverrides, YouKey } from './you.js';
import DeviceChoice from './DeviceChoice.vue';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';
import { blockRendererFrom, blockRenderers, onBlockRenderers } from './blockDrawings.js';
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
   * as 0486 shows it here), and setting one so or giving that up; in the You tab, for formatting as you type and the
   * features you hid. Absent where they are this device's alone anyway.
   */
  here?: DeviceOverrides | null;
  /** Where to open at (0183): a kind's tab, and one component's page, once the host has said it has it. */
  at?: ComponentsPlace | null;
  /** Turn a device's feature on or off for this device (0417 §10), as Settings › Host does: on its page too (0585). */
  setDeviceFeature?: (id: string, on: boolean) => Promise<void>;
}>();
const emit = defineEmits<{ editorsOff: [ids: string[]]; hiddenFeatures: [ids: string[]]; available: [available: ComponentsAvailable | null]; show: [show: ComponentsShow | null]; host: [] }>();
const { view, f, editable, flagged } = props.form;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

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
    chosenShow.value = 'all';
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
watch(() => [props.api, props.workspaceName] as const, ([api, name]) => {
  components.value = null;
  componentsError.value = null;
  if (name) api.components().then((p) => {
    if (api === props.api) components.value = p;
  }, (e: unknown) => {
    if (api === props.api) componentsError.value = e;
  });
}, { immediate: true });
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
  toolError.value = null;
  // The tools are the open workspace's host's too: none to ask with no workspace open.
  if (!props.workspaceName) {
    tools.value = null;
    return;
  }
  try {
    tools.value = await props.api.tools();
    if (!gone && tools.value.tools.some(toolBusy)) timer = setTimeout(() => void loadTools(), 700);
  } catch (e) {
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
const blockRowsNow = () => blockRenderers().map((r) => ({ id: r.id, label: r.label, languages: [...r.languages], from: blockRendererFrom(r.id) }));
const blockRows = ref(blockRowsNow());
const stopBlocks = onBlockRenderers(() => {
  blockRows.value = blockRowsNow();
});
onBeforeUnmount(stopBlocks);

/** An editor module that does something in the editor, to be turned off (one with only node looks still draws them). */
const edits = (e: FormatEditor) => !!(e.plugins || e.nodeViews || e.views || e.commands || e.help);
function toggleEditor(id: string, on: boolean) {
  emit('editorsOff', on ? props.editorsOff.filter((x) => x !== id) : [...props.editorsOff, id]);
}

// ── Features: every one the host has (0201: none off for the host), on for the workspace, and shown for you; each
// with its own settings, if it has them. And any the workspace has on that this host lacks, said so.
type FeatureRow = { id: string; label: string; description: string; status: FeatureStatus | null; part: ActiveFeature | null; scope: FeatureScope; category: FeatureCategory | null };
const featureRows = computed<FeatureRow[]>(() => {
  const parts = new Map(props.featureParts.map((p) => [p.feature.id, p]));
  const row = (x: FeatureStatus): FeatureRow => ({ id: x.id, label: x.label, description: x.description, status: x, part: parts.get(x.id) ?? null, scope: x.scope ?? 'workspace', category: x.category ?? null });
  const rows: FeatureRow[] = props.features.map(row);
  // The features for you and for this device, with no workspace open too (0417 §10).
  for (const x of props.scopedFeatures ?? []) if (!rows.some((r) => r.id === x.id)) rows.push(row(x));
  // With no workspace open, its owner still sees every feature the host has.
  for (const x of view.value?.features ?? []) if (!rows.some((r) => r.id === x.id)) rows.push({ id: x.id, label: x.label, description: x.description, status: null, part: null, scope: x.scope ?? 'workspace', category: x.category ?? null });
  return rows;
});
/** Which feature each part serves (0585, step 1), among those the host lists. */
const partOf = computed(() => partsOf(featureRows.value.flatMap((x) => (x.status ? [x.status] : []))));
/** A feature's block renderers, said in its row (0585); and those no listed feature brings, left under Blocks. */
const blocksOf = (id: string) => blockRows.value.filter((b) => b.from === id);
const ownBlocks = computed(() => blockRows.value.filter((b) => !b.from || !featureRows.value.some((x) => x.id === b.from)));
/** A feature's rows in the order listed: each not a part, then its parts, set in; a part whose feature is not among them stays where it is. */
function withParts(rows: FeatureRow[]): { row: FeatureRow; serves: FeatureRow | null }[] {
  const listed = new Map(rows.map((x) => [x.id, x]));
  const servedHere = (x: FeatureRow) => listed.get(partOf.value.get(x.id) ?? '') ?? null;
  return rows.filter((x) => !servedHere(x)).flatMap((x) => [{ row: x, serves: null }, ...rows.filter((p) => servedHere(p) === x).map((p) => ({ row: p, serves: x }))]);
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

/** Each kind the host has any of, with how many. */
const kinds = computed(() => {
  const all: [Kind, number][] = [
    ['formats', formatRows.value.length],
    ['blocks', ownBlocks.value.length],
    ['features', unfolded(featureRows.value) + missingFeatures.value.length],
  ];
  return all.filter(([, n]) => n > 0).map(([id, n]) => ({ id, n, label: S.components.kinds[id] }));
});

// ── How each stands for this person (0585, step 3): on or off where it is switched, and what needs attention.
/** Whether a feature is wanted on where it is switched: by the workspace, or as chosen for you or this device. */
const wanted = (x: FeatureRow) => !!x.status && (x.scope === 'workspace' ? x.status.workspace : chosenOn(x.status, choices.value));
/** Whether a feature is on for this person: wanted, the host's say (what it needs on), and not hidden by them. */
const onForMe = (x: FeatureRow) => wanted(x) && !!x.status?.on && !(x.scope === 'workspace' && props.hiddenFeatures.includes(x.id));
/**
 * What keeps a feature from working here that someone can see to (0585, step 3): wanted on, it waits for a feature it
 * needs; written for another version of the page; refused by the shell; an environment of its not available. Not what
 * this device lacks (a device's own, as a browser lacks a menu bar) nor a key not added yet (its page and row say so).
 */
function needsAttention(x: FeatureRow): boolean {
  const rel = props.featureRelations.get(x.id);
  return (wanted(x) && !!rel?.waitingFor.length) || (rel?.otherVersion ?? null) !== null || !!rel?.refused.length || environmentsOf(x.id).some((e) => e.on && !e.available);
}
/** How many need attention: the features that do, and those the workspace has on that this host lacks. */
const attentionCount = computed(() => featureRows.value.filter(needsAttention).length + missingFeatures.value.length);
/** How a feature stands for this person, under its name in All and Needs attention. */
function stateOf(x: FeatureRow): string | null {
  const T = S.components.state;
  const ws = props.workspaceName;
  if (x.scope === 'workspace') {
    if (!ws || !x.status) return T.forWorkspace;
    return x.status.workspace ? T.onFor(ws) + (props.hiddenFeatures.includes(x.id) ? T.hidden : '') : T.offFor(ws);
  }
  if (!x.status) return null;
  if (x.scope === 'person') return wanted(x) ? T.onForYou : T.offForYou;
  if (props.featureRelations.get(x.id)?.lacks.length) return T.notUsedHere;
  return wanted(x) ? T.onHere : T.offHere;
}
/** How many are on for this person (every format the host has, a block no feature brings, the features on for them) and how many need attention; null until the host has said. */
const available = computed<ComponentsAvailable | null>(() => {
  if (!components.value) return null;
  return { on: formatRows.value.length + ownBlocks.value.length + unfolded(featureRows.value.filter(onForMe)), attention: attentionCount.value };
});
watch(available, (a) => emit('available', a), { immediate: true });

// ── The filter (0585, step 3), in place of the tiers' tabs: the one chosen last in this window, else All. Needs
// attention only while something does; This device only where a device's feature is listed.
const root = ref<HTMLElement | null>(null);
const shows = computed<ComponentsShow[]>(() => [
  'all',
  ...(attentionCount.value ? ['attention' as const] : []),
  'workspace',
  'you',
  ...(featureRows.value.some((x) => x.scope === 'device') ? ['device' as const] : []),
]);
// Opened at a place (0183): at All, the whole list behind the page.
const chosenShow = ref<ComponentsShow | null>(props.at?.kind ? 'all' : lastShow);
watch(chosenShow, (s) => (lastShow = s));
const show = computed<ComponentsShow>(() => (chosenShow.value && shows.value.includes(chosenShow.value) ? chosenShow.value : 'all'));
watch([show, opened], ([s, o]) => emit('show', o ? null : s), { immediate: true });
/** The features a filter lists. */
function rowsOf(t: ComponentsShow): FeatureRow[] {
  if (t === 'all') return featureRows.value;
  if (t === 'attention') return featureRows.value.filter(needsAttention);
  if (t === 'workspace') return featureRows.value.filter((x) => x.scope === 'workspace');
  if (t === 'you') return featureRows.value.filter((x) => x.scope !== 'device');
  return featureRows.value.filter((x) => x.scope === 'device');
}
/** A filter's features, each part after what it serves (0585, step 1). */
const listedIn = (t: ComponentsShow) => withParts(rowsOf(t));
/**
 * The filter's features by what each does for the writer (0585, step 4): its manifest's `category`, a part under the
 * group of the feature it is listed with; in the fixed list's order, those that say none (Other) before the app's own
 * (`system`), which are last.
 */
type Group = FeatureCategory | 'other';
const GROUP_ORDER: Group[] = [...FEATURE_CATEGORIES.filter((c) => c !== 'system'), 'other', 'system'];
const groups = computed(() => {
  const by = new Map<Group, ReturnType<typeof withParts>>();
  for (const e of listedIn(show.value)) {
    const g: Group = (e.serves ?? e.row).category ?? 'other';
    by.set(g, [...(by.get(g) ?? []), e]);
  }
  return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ id: g, entries: by.get(g)!, n: by.get(g)!.filter((e) => !e.serves).length }));
});
/** The groups folded in All: the app's own, at first (Editor, Sidebar, File tree…: what nobody need turn off). */
const folded = ref(new Set<Group>(['system']));
const isFolded = (g: Group) => show.value === 'all' && folded.value.has(g);
function toggleGroup(g: Group) {
  const next = new Set(folded.value);
  if (!next.delete(g)) next.add(g);
  folded.value = next;
}
/** Where those the workspace has on that this host lacks are said: wherever the workspace's features are. */
const missingIn = (t: ComponentsShow) => t === 'all' || t === 'attention' || t === 'workspace';
/** The kinds the filter shown lists, those the host has any of. */
const showKinds = computed(() => {
  const has = new Map(kinds.value.map((k) => [k.id, k]));
  return SHOW_KINDS[show.value].filter((k) => has.has(k) && !(k === 'features' && !rowsOf(show.value).length && !(missingIn(show.value) && missingFeatures.value.length)));
});
const panelTestId = (kind: Kind) => `components-${kind}`;
function showFilter(t: ComponentsShow) {
  if (t !== show.value) root.value?.closest('.settings-content')?.scrollTo({ top: 0 });
  chosenShow.value = t;
  waiting = null;
}

// ── Opened at a place (0183: a component's link to where something is set): the component's page once the host has
// said it has it, the whole list behind it; anything chosen here meanwhile is not taken from the person.
function pageAt(kind: Kind, id: string): Opened | null {
  if (kind === 'features') return featureRows.value.some((x) => x.id === id) ? { kind: 'feature', id } : null;
  if (kind === 'formats') return formatRows.value.some((x) => x.id === id) ? { kind: 'format', id } : null;
  return null;
}
let waiting: { kind: Kind; id: string } | null = props.at?.kind && props.at.id ? { kind: props.at.kind, id: props.at.id } : null;
watch([featureRows, formatRows], () => {
  const o = waiting && pageAt(waiting.kind, waiting.id);
  if (!o) return;
  waiting = null;
  opened.value = o;
  placed = true;
}, { immediate: true });
watch(opened, () => (waiting = null));
// Another place asked for while Settings is open (a panel's link to another component's key, 0427: References' to its
// provider's): gone to, as one opening Settings is.
watch(() => props.at, (at) => {
  if (!at?.kind) return;
  chosenShow.value = 'all';
  const o = at.id ? pageAt(at.kind, at.id) : null;
  opened.value = o;
  placed = true;
  // Not known yet: opened once it is (after the change of `opened` has cleared what was waiting).
  const id = at.id;
  if (!o && id) void nextTick(() => (waiting = { kind: at.kind!, id }));
});
const L = S.components.levels;
const P = S.components.page;

// ── Each kind's one column in a filter: its switch where it is switched ('on', in All and Needs attention), what the
// workspace switches, what you do (formatting as you type for a format), or this device's; none where it only lists.
type Level = 'on' | 'workspace' | 'you' | 'editing' | 'device';
function columnsFor(kind: Kind): Level[] {
  if (kind === 'blocks') return [];
  if (show.value === 'all' || show.value === 'attention') return kind === 'features' ? ['on'] : [];
  if (show.value === 'you') return kind === 'formats' ? ['editing'] : ['you'];
  return [show.value];
}
/** Which switch a feature's cell in a column has: the workspace's, shown for you, yours, or this device's. */
function switchOf(c: Level, x: FeatureRow): 'workspace' | 'shown' | 'person' | 'device' {
  if (c === 'on') return x.scope;
  if (c === 'you') return x.scope === 'person' ? 'person' : 'shown';
  return c === 'device' ? 'device' : 'workspace';
}
const heads = computed<Record<Level, { label: string; who: string; about: string }>>(() => ({
  on: { label: S.components.onHead, who: S.components.onHeadWho, about: S.components.onHeadAbout },
  workspace: { label: L.workspace, who: L.workspaceWho, about: L.workspaceAbout },
  // Yours: in this browser, or on every device of yours where they follow you (0205), or this device's where set differently here (0241).
  you: { label: L.you, who: !props.here ? L.youWho : props.here.on.includes('featuresHidden') ? L.youWhoHere : L.youWhoKept, about: props.here && !props.here.on.includes('featuresHidden') ? L.youAboutKept : L.youAbout },
  editing: { label: L.editing, who: L.editingWho, about: props.here && !props.here.on.includes('editorsOff') ? L.editingAboutKept : L.editingAbout },
  device: { label: P.thisDevice, who: P.thisDeviceWho, about: S.components.deviceFeaturesAbout },
}));
/** What the filter shown is, said at its head. */
const showNote = computed(() => {
  const t = show.value;
  if (t === 'workspace') return props.workspaceName ? S.components.showWorkspace(props.workspaceName) : S.components.noWorkspace;
  return t === 'all' ? S.components.showAll : t === 'attention' ? S.components.showAttention : t === 'you' ? S.components.showYou : S.components.showDevice;
});
// ── Your choices on all your devices or this one only (0201, step 2, as 0486 shows it): formatting as you type, and
// the features you hid, each beside its kind's heading.
const DEVICE_CHOICE: Partial<Record<Kind, YouKey>> = { formats: 'editorsOff', features: 'featuresHidden' };
/** What a feature's settings for you say they apply to: on every device of yours where your settings follow you (0205). */
const featureSettingsYou = computed(() => (props.here ? S.components.featureSettingsYouKept : S.components.featureSettingsYou));

// ── What a component's page shows (0585, step 2): drawn by ComponentPage. Each level it is switched at, never hidden:
// where this person may not change it, who decides it or what it waits for.
async function setDevice(id: string, on: boolean) {
  featureError.value = null;
  try {
    await props.setDeviceFeature?.(id, on);
  } catch (e) {
    featureError.value = S.features.failed(featureRows.value.find((x) => x.id === id)?.label ?? id, (e as Error).message);
  }
}
const featurePage = computed(() => {
  const o = opened.value;
  const x = o?.kind === 'feature' ? featureRows.value.find((r) => r.id === o.id) : undefined;
  if (!x) return null;
  const rel = props.featureRelations.get(x.id);
  const ws = props.workspaceName;
  const st = x.status;
  const parent = featureRows.value.find((r) => r.id === partOf.value.get(x.id)) ?? null;
  const parts = featureRows.value.filter((r) => partOf.value.get(r.id) === x.id);
  const kept = !!props.kept?.includes(x.id);
  const levels: PageLevel[] = [];
  if (x.scope === 'workspace') {
    const shown = !props.hiddenFeatures.includes(x.id);
    levels.push({
      id: 'workspace', label: ws ? `“${ws}”` : L.workspace, who: L.workspaceWho, on: !!st?.workspace,
      may: !!(ws && st?.mayChange && featureBusy.value === null && !(st.workspace && kept)),
      why: !ws ? S.components.noWorkspace : !st ? L.notHere : st.workspace && kept ? S.components.onlyEditor : !st.mayChange ? P.setByWorkspace(ws) : null,
      set: (on) => void setFeature(x, on),
    });
    levels.push({
      id: 'you', label: L.you, who: heads.value.you.who, on: shown,
      may: !!(ws && x.part && !(shown && kept)),
      why: !ws ? S.components.noWorkspace : !x.part ? P.shownOnceOn(ws) : shown && kept ? S.components.onlyEditor : null,
      set: (on) => toggleShown(x.id, on),
    });
  } else if (x.scope === 'person') {
    levels.push({ id: 'you', label: L.you, who: P.everyWorkspace, on: !!st && chosenOn(st, choices.value), may: !!st && !!props.setPersonFeature, why: null, set: (on) => props.setPersonFeature?.(x.id, on) });
  } else {
    const lacks = rel?.lacks ?? [];
    levels.push({ id: 'device', label: P.thisDevice, who: P.thisDeviceWho, on: !!st && chosenOn(st, choices.value), may: !!st && !!props.setDeviceFeature && !lacks.length, why: lacks.length ? S.components.lacks(lacks) : null, set: (on) => void setDevice(x.id, on) });
  }
  const settings = settingsOf(x.part);
  const mountOf = (panel: NonNullable<typeof settings.you>) => (el: HTMLElement) => panel.mount(el, { beside: null });
  const panels: PagePanel[] = [];
  if (settings.workspace) panels.push({ key: 'workspace', note: S.components.featureSettingsFor(ws ?? ''), mount: mountOf(settings.workspace), testid: `feature-settings-${x.id}` });
  if (settings.you) panels.push({ key: 'you', note: featureSettingsYou.value, mount: mountOf(settings.you), testid: `feature-you-${x.id}` });
  const partLabels = new Set(parts.map((r) => r.label));
  const relations: PageLine[] = [];
  const needs = (rel?.needs ?? []).filter((l) => l !== parent?.label);
  if (needs.length && !rel?.waitingFor.length) relations.push({ text: S.components.needs(needs), testid: `feature-needs-${x.id}` });
  if (addsToBesides(x, parent).length) relations.push({ text: S.components.addsTo(addsToBesides(x, parent)), testid: `feature-adds-to-${x.id}` });
  const builtOnBy = (rel?.builtOnBy ?? []).filter((l) => !partLabels.has(l));
  if (builtOnBy.length) relations.push({ text: S.components.builtOnBy(builtOnBy), testid: `feature-built-on-${x.id}` });
  const problems: PageLine[] = [];
  if (rel?.waitingFor.length) problems.push({ text: S.components.waitsFor(rel.waitingFor), testid: `feature-needs-${x.id}` });
  if (rel && rel.otherVersion !== null) problems.push({ text: S.components.otherVersion(rel.otherVersion, POINTS['kuraa.page']), testid: `feature-other-version-${x.id}` });
  for (const q of rel?.passedOver ?? []) problems.push({ text: S.components.passedOver(q.point, q.version, q.owner, q.offered), testid: `feature-passed-over-${x.id}` });
  if (rel?.lacks.length && x.scope !== 'device') problems.push({ text: S.components.lacks(rel.lacks), testid: `feature-lacks-${x.id}` });
  for (const r of rel?.refused ?? []) problems.push({ text: S.components.refused(r), testid: `feature-refused-${x.id}` });
  for (const e of environmentsOf(x.id)) if (e.on && !e.available) problems.push({ text: S.components.unavailable(e.message), testid: `environment-unavailable:${e.id}` });
  // Running code with no environment loaded (0427 §6): none of it runs here.
  if (x.id === RUN_FEATURE && runsCode.value && !components.value!.environments.length) problems.push({ text: S.components.noEnvironment });
  if (featureError.value) problems.push({ text: featureError.value });
  const about: PageLine[] = [
    ...blocksOf(x.id).map((b) => ({ text: S.components.draws(b.languages), testid: `block:${b.id}` })),
    ...enginesOf(x.id).map((e) => ({ text: S.components.gives.engine(e.label, e.on), testid: `engine:${e.id}` })),
    ...environmentsOf(x.id).map((e) => ({ text: S.components.gives.environment(envName(e.label), e.on) + (e.sandboxed ? '' : S.components.notSandboxed), testid: `environment:${e.id}` })),
    ...renderersOf(x.id).map((r) => ({ text: S.components.gives.renderer(r.label), testid: `renderer:${r.id}` })),
  ];
  return {
    id: x.id, title: x.label, description: x.description, partOf: parent && { id: parent.id, label: parent.label }, parts: parts.map((r) => ({ id: r.id, label: r.label })),
    about, relations, problems, levels, noLevel: null, panels,
    // Off here, so its settings (if it has any) cannot be drawn; on with no page part, it has none to draw.
    panelsLater: !x.part && !(x.scope === 'workspace' ? st?.on && !props.hiddenFeatures.includes(x.id) : st && chosenOn(st, choices.value)),
    deviceSettings: x.scope === 'device' && !!settings.device && !!st && chosenOn(st, choices.value),
    credentials: featureKeys(x.id), tools: toolsOf(x.id),
  };
});
const formatPage = computed(() => {
  const o = opened.value;
  const t = o?.kind === 'format' ? formatRows.value.find((r) => r.id === o.id) : undefined;
  if (!t) return null;
  const editor = props.editors[t.id];
  const levels: PageLevel[] = editor && edits(editor)
    ? [{ id: 'editing', label: L.editing, who: L.editingWho, on: !props.editorsOff.includes(t.id), may: true, why: null, set: (on) => toggleEditor(t.id, on) }]
    : [];
  return {
    id: t.id, title: t.label, description: t.description, partOf: null, parts: [],
    about: t.extensions.length ? [{ text: S.components.files(t.extensions.join(', ')) }] : [], relations: [], problems: [], levels, noLevel: P.noLevel, panels: [],
    panelsLater: false, deviceSettings: false, credentials: [], tools: toolsOf(t.id),
  };
});
const shownPage = computed(() => featurePage.value ?? formatPage.value);
// A page whose component the host no longer lists (gone meanwhile) closes.
watch(shownPage, (p) => {
  if (opened.value && !p && !waiting) opened.value = null;
});
</script>

<template>
  <div ref="root" class="settings-components">
    <!-- A component's page (0585, step 2), in place of the list. -->
    <ComponentPage
      v-if="shownPage"
      :key="shownPage.id"
      v-bind="shownPage"
      :api="api"
      :credential-note="featureSettingsYou"
      :can-connect="!!credentials?.canConnect"
      :on-server="!!credentials?.onServer"
      :allow-installs="!!tools?.allowInstalls"
      @back="back()"
      @open="(id) => openPage('feature', id)"
      @host="emit('host')"
      @tool="(t, a) => toolAction(t, a)"
    >
      <!-- Whether documents' code runs at all, and where (its owner's, 0427 §6), on Running code's page (0585, step 3). -->
      <template v-if="shownPage.id === RUN_FEATURE && runsCode && editable" #computer>
        <div class="component-switches" data-testid="components-run">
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
        <p v-if="tools && tools.tools.some((t) => !t.always) && !tools.allowInstalls" class="muted components-note">{{ S.components.toolsOff }}</p>
      </template>
    </ComponentPage>
    <form v-else :data-testid="canChangeSettings ? 'preferences-components' : undefined" novalidate @submit.prevent>
      <section class="settings-part components-part" data-testid="components">
        <ErrorBanner v-if="componentsError" :error="componentsError" inline />
        <ErrorBanner v-if="toolError" :error="toolError" inline />
        <!-- How many are on for you, and how many need attention (0585, step 3). -->
        <p v-if="available" class="pref-note components-count" data-testid="components-count">{{ S.sections.componentsOn(available.on, available.attention) }}</p>
        <!-- The filter (0585, step 3), in place of the tiers' tabs, kept in view as it scrolls; reka-ui's tabs (0353):
             arrows, Home and End go between them, each shown as it is reached. -->
        <TabsRoot :model-value="show" @update:model-value="(t) => showFilter(t as ComponentsShow)">
          <TabsList class="component-kinds" :aria-label="S.components.showLabel" data-testid="component-filter" loop>
            <TabsTrigger
              v-for="t in shows"
              :key="t"
              :value="t"
              :class="['component-kind-tab', { 'component-kind-attention': t === 'attention' }]"
              :title="S.components.showAbout[t]"
              :data-testid="`show:${t}`"
            >
              {{ S.components.show[t] }}<template v-if="t === 'attention'"> ({{ attentionCount }})</template>
            </TabsTrigger>
          </TabsList>

          <!-- Only the filter shown has its content. -->
          <TabsContent v-for="t in shows" :key="t" :value="t" class="component-tier" :data-show="t" :data-testid="`components-show-${t}`">
            <p class="pref-note component-tier-about" data-testid="component-show-about">{{ showNote }}</p>
            <p v-if="!showKinds.length && (show !== 'workspace' || workspaceName)" class="muted components-note" data-testid="component-show-empty">{{ S.components.showEmpty }}</p>

            <div
              v-for="kind in showKinds"
              :key="kind"
              class="component-panel"
              :data-kind="kind"
              :data-testid="panelTestId(kind)"
            >
              <!-- The kind: its name and how it stands here, what it is, and the filter's choices for the whole kind. -->
              <header class="component-kind-intro">
                <div class="component-kind-head">
                  <h4>{{ S.components.kinds[kind] }}<HelpTip :key="`${show}:${kind}`" :text="S.components.kindAbout[kind]" :about="S.components.kinds[kind]" /></h4>
                  <span v-if="show === 'workspace' && kind === 'features' && workspaceName" class="component-kind-state">{{ S.components.onOf(rowsOf('workspace').filter((x) => x.status?.workspace).length, rowsOf('workspace').length) }}</span>

                  <!-- Default (the same on all your devices) or This device (0486), where your settings follow you (0205). -->
                  <DeviceChoice
                    v-if="show === 'you' && here && DEVICE_CHOICE[kind]"
                    :overrides="here"
                    :setting="DEVICE_CHOICE[kind]!"
                    :label="S.components.deviceChoice.items[kind as 'formats' | 'features']"
                  />
                </div>
              </header>

              <table class="component-table">
                <thead>
                  <tr>
                    <th scope="col" class="component-col-name">{{ S.components.component }}</th>
                    <th v-for="c in columnsFor(kind)" :key="c" scope="col" :title="heads[c].about" :data-testid="`column:${c}`"><span>{{ heads[c].label }}</span><span class="component-col-about">{{ heads[c].who }}</span></th>
                  </tr>
                </thead>

                <!-- Document formats: every one the host has, on (0201); formatting as you type, yours. -->
                <tbody v-if="kind === 'formats'">
                  <tr v-for="t in formatRows" :key="t.id" class="component-row" :data-testid="`component:format:${t.id}`">
                    <td class="component-text">
                      <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(t.label)" :data-testid="`open-component-${t.id}`" @click="openPage('format', t.id)">{{ t.label }}</button><HelpTip v-if="t.description" :text="t.description" :about="t.label" /></span>
                      <span v-if="show === 'all'" class="component-standing" :data-testid="`status-${t.id}`">{{ S.components.state.always }}</span>
                      <span v-if="t.extensions.length" class="component-about">{{ S.components.files(t.extensions.join(', ')) }}</span>
                    </td>
                    <td v-if="show === 'you'" class="component-cell">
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

                <!-- Blocks (0196, step 12): the block renderers this page has that no feature listed brings (0585: a feature's are in its row). -->
                <tbody v-else-if="kind === 'blocks'">
                  <tr v-for="r in ownBlocks" :key="r.id" class="component-row" :data-testid="`component:block:${r.id}`">
                    <td class="component-text">
                      <span class="component-name">{{ r.label }}</span>
                      <span class="component-about">{{ S.components.blockLanguages(r.languages) }}</span>
                    </td>
                  </tr>
                </tbody>

                <!-- Features: each with how it stands and its switch where it is switched, or the filter's. -->
                <tbody v-else-if="kind === 'features'">
                  <!-- Each part straight after the feature it serves, set in (0585, step 1). -->
                  <!-- Each group a heading (0585, step 4) where there is more than one; in All, the app's own folded at the foot. -->
                  <template v-for="g in groups" :key="g.id">
                  <tr v-if="groups.length > 1" class="component-group" :data-testid="`component-group:${g.id}`">
                    <th :colspan="columnsFor(kind).length + 1" scope="rowgroup">
                      <button v-if="show === 'all'" type="button" class="component-group-toggle" :aria-expanded="!isFolded(g.id)" :data-testid="`group-toggle:${g.id}`" @click="toggleGroup(g.id)">
                        <span class="component-group-caret" aria-hidden="true">›</span>{{ S.components.groups[g.id] }}<span class="component-group-n">{{ g.n }}</span>
                      </button>
                      <template v-else>{{ S.components.groups[g.id] }}</template>
                    </th>
                  </tr>
                  <template v-for="{ row: x, serves } in isFolded(g.id) ? [] : g.entries" :key="x.id">
                    <tr :class="['component-row', { 'component-part': serves }]" :data-part-of="serves?.id" :data-testid="`component:feature:${x.id}`">
                      <td class="component-text">
                        <!-- Its name opens its page (0585, step 2): where it is on, its settings, how it stands with others. -->
                        <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(x.label)" :data-testid="`open-component-${x.id}`" @click="openPage('feature', x.id)">{{ x.label }}</button><HelpTip v-if="x.description" :text="x.description" :about="x.label" /></span>
                        <!-- How it stands for you (0585, step 3), where every level is listed. -->
                        <span v-if="(show === 'all' || show === 'attention') && stateOf(x)" class="component-standing" :data-testid="`status-${x.id}`">{{ stateOf(x) }}</span>
                        <!-- The blocks it draws (0585), in every filter. -->
                        <span v-for="b in blocksOf(x.id)" :key="`block:${b.id}`" class="component-about" :data-testid="`block:${b.id}`">{{ S.components.draws(b.languages) }}</span>
                        <!-- What keeps it from working, in its row (0146), wherever the workspace's features are. -->
                        <template v-if="show !== 'you' && show !== 'device' && featureRelations.get(x.id)">
                          <span v-if="featureRelations.get(x.id)!.waitingFor.length" class="component-about component-unavailable" :data-testid="`feature-needs-${x.id}`">{{ S.components.waitsFor(featureRelations.get(x.id)!.waitingFor) }}</span>
                          <span v-if="featureRelations.get(x.id)!.otherVersion !== null" class="component-about component-unavailable" :data-testid="`feature-other-version-${x.id}`">{{ S.components.otherVersion(featureRelations.get(x.id)!.otherVersion!, POINTS['kuraa.page']) }}</span>
                          <span v-for="p in featureRelations.get(x.id)!.passedOver" :key="`${p.point}@${p.version}`" class="component-about component-unavailable" :data-testid="`feature-passed-over-${x.id}`">{{ S.components.passedOver(p.point, p.version, p.owner, p.offered) }}</span>
                        </template>
                        <!-- What this device lacks that it needs (0369): not used here, whichever filter is shown, as it is this device's. -->
                        <span v-if="featureRelations.get(x.id)?.lacks.length" class="component-about component-unavailable" :data-testid="`feature-lacks-${x.id}`">{{ S.components.lacks(featureRelations.get(x.id)!.lacks) }}</span>
                        <!-- What the shell refused of it on this page (0417 §2): keys something else has, a surface it cannot place. -->
                        <span v-for="r in featureRelations.get(x.id)?.refused ?? []" :key="r" class="component-about component-unavailable" :data-testid="`feature-refused-${x.id}`">{{ S.components.refused(r) }}</span>
                        <!-- Where its code would run, not available (0427 §6): what to see to is on its page. -->
                        <span v-for="e in environmentsOf(x.id).filter((e) => e.on && !e.available)" :key="`environment:${e.id}`" class="component-about component-unavailable" :data-testid="`feature-unavailable-${x.id}`">{{ S.components.unavailable(e.message) }}</span>
                        <span v-if="show === 'you' && x.scope === 'person'" class="component-about">{{ S.components.forYou }}</span>
                        <!-- Yours to show only once the workspace has it on: said, with the way to where that is decided. -->
                        <span v-if="show === 'you' && x.scope === 'workspace' && workspaceName && x.status && !x.status.workspace" class="component-about component-unavailable" :data-testid="`feature-off-for-workspace-${x.id}`">
                          {{ S.components.offForWorkspace }}
                          <button type="button" class="link" :data-testid="`to-workspace-${x.id}`" @click="showFilter('workspace')">{{ S.components.show.workspace }} ›</button>
                        </span>
                        <!-- How its credentials stand (0417's credentials step), yours whether or not a workspace has it on: added on its page. -->
                        <template v-if="show === 'all' || show === 'you'">
                          <span v-for="c in featureKeys(x.id)" :key="c.name" class="component-about" :data-testid="`feature-key-${c.name}`">{{ c.seat && !c.seat.here ? S.credentials.notOnServerShort : c.account ? S.components.credentialYours(c.account.name) : S.components.credentialNone }}</span>
                        </template>
                      </td>
                      <td v-for="c in columnsFor(kind)" :key="c" class="component-cell">
                        <!-- For everyone in the open workspace (by whoever may change its settings). -->
                        <template v-if="switchOf(c, x) === 'workspace'">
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
                        <!-- A person's feature (0417 §10): on or off for you, with a workspace open or none, kept with your settings. -->
                        <template v-else-if="switchOf(c, x) === 'person'">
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
                        </template>
                        <!-- A device's feature (0417 §10): on or off for this device, as Settings › Host's card has it. -->
                        <template v-else-if="switchOf(c, x) === 'device'">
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
                        <!-- A workspace's feature, shown or hidden for you once it is on there. -->
                        <template v-else>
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
                        </template>
                      </td>
                    </tr>
                  </template>
                  </template>
                  <!-- What the workspace has on that this host lacks (0201): said wherever the workspace's features are. -->
                  <template v-if="missingIn(show)">
                    <tr v-for="id in missingFeatures" :key="`missing:${id}`" class="component-row" :data-testid="`component:feature-missing:${id}`">
                      <td class="component-text">
                        <span class="component-name">{{ id }}</span>
                        <span class="component-about component-unavailable" :data-testid="`feature-missing-${id}`">{{ S.components.featureMissing }}</span>
                      </td>
                      <td class="component-cell"><span class="component-none" :title="S.components.featureMissing">–</span></td>
                    </tr>
                  </template>
                  <!-- Downloads neither a feature nor a format here gives, at the foot of All: the host's all the same. -->
                  <tr v-if="show === 'all' && tools && strayTools.length" class="component-row" data-testid="components-stray-tools">
                    <td class="component-text" :colspan="columnsFor(kind).length + 1">
                      <span class="component-name">{{ S.components.strayTools }}</span>
                      <ComponentTool v-for="t in strayTools" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
                    </td>
                  </tr>
                  <tr v-if="featureError || (show === 'workspace' && (!workspaceName || features.some((x) => !x.mayChange)))" class="component-more">
                    <td :colspan="columnsFor(kind).length + 1">
                      <template v-if="show === 'workspace'">
                        <p v-if="!workspaceName" class="muted components-note">{{ S.components.noWorkspace }}</p>
                        <p v-else-if="features.some((x) => !x.mayChange)" class="muted components-note">{{ S.components.workspaceMayNot }}</p>
                      </template>
                      <div v-if="featureError" class="components-error" role="alert">{{ featureError }}</div>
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
