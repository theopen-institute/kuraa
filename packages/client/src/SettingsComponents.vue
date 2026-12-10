<script lang="ts">
import type { ComponentKind as Kind, ComponentsPlace } from './settingsSections.js';

/** How many components are on for this person, and how many need attention (0585, step 3): said beside the section's name. */
export type ComponentsAvailable = { on: number; attention: number };
/** The feature whose page has whether code runs, and where (0585, step 3): Running code's. */
const RUN_FEATURE = 'code';
</script>

<script setup lang="ts">
// Settings › Components (decisions 0083, 0084, 0095, 0104, 0201; listed by what they are since 0585, by level since
// 0592): one list of every component, in parts by whom each is for (0592, step 3), each feature being at one level;
// each part a card of its own, and in each part the features grouped by what each does (0610):
//
// - For you: a person's features, on or off for you in every workspace (kept with your settings, 0417 §10), grouped
//   by what each does for the writer (0585 §6), the app's own folded at the foot; on this browser, or your devices
//   (0205), or this device only (0486).
// - How “Field notes” is organised: a workspace's features, on or off for everyone in it, saved in it at once by
//   whoever may change its settings (disabled for anyone else, who sees who sets it); and those it has on that this
//   host lacks.
// - This device: a device's features, on or off here (as Settings › Host's card, which keeps their settings), where
//   any is listed.
// - Document formats: every one the host has, on (0201); formatting as you type, yours. Then the blocks no feature
//   brings, and the downloads no component here gives.
//
// Needs attention (0585 §5) is the count at the head: pressed, the list shows only what keeps from working here
// (waiting for a feature it needs while wanted on, written for another version, refused by the shell, an environment
// of its not available, and what the workspace has on that this host lacks), each with its switch where it is
// switched; pressed again, everything. Each row says what keeps it from working wherever it is listed.
//
// What only serves another component is listed with it (0585, step 1): a feature's block renderers in its row; a
// part (a source, a voice, an import plan, a kind of annotation or of device: partsOf) straight after the feature it
// serves, set in, with its own switch.
//
// A component's name opens its page (0585, step 2, ComponentPage), in place of the list: the level it is switched
// at, its settings for the workspace and for you, your keys for it, what it gives to running code, its downloads; and
// for Running code, the host owner's switches for whether code runs and where (step 3). Which components the host has
// is decided as it starts (--component); what may not be changed here is shown, not offered. How many are on for
// this person, and how many need attention, is said to the window and at the head of the list (`available`).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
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
import type { DeviceOverrides } from './you.js';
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
  /** Every editor module, by format id, and the ones you turned off (in this browser). */
  editors: Record<string, FormatEditor>;
  editorsOff: string[];
  /**
   * Your settings kept in step among your computers (0205): which are set differently on this device (0201, step 2,
   * as 0486 shows it here), and setting one so or giving that up; under For you, for formatting as you type and the
   * features you switch (0592). Absent where they are this device's alone anyway.
   */
  here?: DeviceOverrides | null;
  /** Where to open at (0183): a kind's tab, and one component's page, once the host has said it has it. */
  at?: ComponentsPlace | null;
  /** Turn a device's feature on or off for this device (0417 §10), as Settings › Host does: on its page too (0585). */
  setDeviceFeature?: (id: string, on: boolean) => Promise<void>;
}>();
const emit = defineEmits<{ editorsOff: [ids: string[]]; available: [available: ComponentsAvailable | null]; listed: [listed: boolean]; host: [] }>();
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

// ── How each stands for this person (0585, step 3): on or off where it is switched, and what needs attention.
/** Whether a feature is wanted on where it is switched: by the workspace, or as chosen for you or this device. */
const wanted = (x: FeatureRow) => !!x.status && (x.scope === 'workspace' ? x.status.workspace : chosenOn(x.status, choices.value));
/** Whether a feature is on for this person: wanted, and the host's say (what it needs on). */
const onForMe = (x: FeatureRow) => wanted(x) && !!x.status?.on;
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
/** How many are on for this person (every format the host has, a block no feature brings, the features on for them) and how many need attention; null until the host has said. */
const available = computed<ComponentsAvailable | null>(() => {
  if (!components.value) return null;
  return { on: formatRows.value.length + ownBlocks.value.length + unfolded(featureRows.value.filter(onForMe)), attention: attentionCount.value };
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
watch([attention, opened], ([a, o]) => emit('listed', !o && !a), { immediate: true });
type Level = 'on' | 'workspace' | 'you' | 'editing' | 'device';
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
/** The groups folded, by part (`you:system`): For you's app's own at first; the workspace's and the device's none (0610). */
const folded = ref(new Set<string>(['you:system']));
function toggleGroup(l: FeatureList, g: Group) {
  const next = new Set(folded.value);
  const key = `${l.id}:${g}`;
  if (!next.delete(key)) next.add(key);
  folded.value = next;
}
type FeatureList = {
  id: 'attention' | 'you' | 'workspace' | 'device';
  level: Level;
  title: string;
  about: string;
  /** Its rows in groups, each part after what it serves; one group with no heading where it is not grouped. */
  groups: { id: Group | null; entries: Entries; n: number }[];
  /** Those the workspace has on that this host lacks (0201), said where the workspace's features are. */
  missing: string[];
};
const workspaceRows = computed(() => featureRows.value.filter((x) => x.scope === 'workspace'));
/** The features' parts, in order: For you; how the open workspace is organised; this device's. Or Needs attention alone. */
const featureLists = computed<FeatureList[]>(() => {
  const T = S.components.parts;
  const ws = props.workspaceName;
  const list = (id: FeatureList['id'], level: Level, title: string, about: string, rows: FeatureRow[], grouped: boolean, missing: string[] = []): FeatureList[] => {
    if (!rows.length && !missing.length) return [];
    const entries = withParts(rows);
    return [{ id, level, title, about, groups: grouped ? groupsOf(entries) : [{ id: null, entries, n: entries.length }], missing }];
  };
  if (attention.value) return list('attention', 'on', T.attention, T.attentionAbout, featureRows.value.filter(needsAttention), false, missingFeatures.value);
  return [
    ...list('you', 'you', T.you, props.here && !props.here.on.includes('personFeatures') ? L.youAboutKept : L.youAbout, featureRows.value.filter((x) => x.scope === 'person'), true),
    ...list('workspace', 'workspace', ws ? T.workspace(ws) : T.workspaceNone, ws ? T.workspaceAbout : S.components.noWorkspace, workspaceRows.value, true, missingFeatures.value),
    ...list('device', 'device', T.device, T.deviceAbout, featureRows.value.filter((x) => x.scope === 'device'), true),
  ];
});
/** Whether a group's rows are folded away, where its part has more than one group. */
const isFolded = (l: FeatureList, g: Group | null) => !!g && l.groups.length > 1 && folded.value.has(`${l.id}:${g}`);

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
  attention.value = false;
  const o = at.id ? pageAt(at.kind, at.id) : null;
  opened.value = o;
  placed = true;
  // Not known yet: opened once it is (after the change of `opened` has cleared what was waiting).
  const id = at.id;
  if (!o && id) void nextTick(() => (waiting = { kind: at.kind!, id }));
});
const L = S.components.levels;
const P = S.components.page;

/** Which switch a feature's cell in a column has: the workspace's, yours, or this device's (0592: one each, at its level). */
function switchOf(c: Level, x: FeatureRow): 'workspace' | 'person' | 'device' {
  if (c === 'on') return x.scope;
  if (c === 'you') return 'person';
  return c === 'device' ? 'device' : 'workspace';
}
const heads = computed<Record<Level, { label: string; who: string; about: string }>>(() => ({
  on: { label: S.components.onHead, who: S.components.onHeadWho, about: S.components.onHeadAbout },
  workspace: { label: L.workspace, who: L.workspaceWho, about: L.workspaceAbout },
  // Yours: in this browser, or on every device of yours where they follow you (0205), or this device's where set differently here (0241).
  you: { label: L.you, who: !props.here ? L.youWho : props.here.on.includes('personFeatures') ? L.youWhoHere : L.youWhoKept, about: props.here && !props.here.on.includes('personFeatures') ? L.youAboutKept : L.youAbout },
  editing: { label: L.editing, who: L.editingWho, about: props.here && !props.here.on.includes('editorsOff') ? L.editingAboutKept : L.editingAbout },
  device: { label: P.thisDevice, who: P.thisDeviceWho, about: S.components.deviceFeaturesAbout },
}));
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
  // One level each (0592): the workspace's, for everyone in it; yours, in every workspace; or this device's.
  if (x.scope === 'workspace') {
    levels.push({
      id: 'workspace', label: ws ? `“${ws}”` : L.workspace, who: L.workspaceWho, on: !!st?.workspace,
      may: !!(ws && st?.mayChange && featureBusy.value === null && !(st.workspace && kept)),
      why: !ws ? S.components.noWorkspace : !st ? L.notHere : st.workspace && kept ? S.components.onlyEditor : !st.mayChange ? P.setByWorkspace(ws) : null,
      set: (on) => void setFeature(x, on),
    });
  } else if (x.scope === 'person') {
    const on = !!st && chosenOn(st, choices.value);
    levels.push({ id: 'you', label: L.you, who: P.everyWorkspace, on, may: !!st && !!props.setPersonFeature && !(on && kept), why: on && kept ? S.components.onlyEditor : null, set: (on) => props.setPersonFeature?.(x.id, on) });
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
    panelsLater: !x.part && !(st?.on && chosenOn(st, choices.value)),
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
      <!-- Each part a card of its own, its features in groups by what each does (0610), the counts above them. -->
      <section class="components-parts" data-testid="components">
        <ErrorBanner v-if="componentsError" :error="componentsError" inline />
        <ErrorBanner v-if="toolError" :error="toolError" inline />
        <!-- How many are on for you; and how many need attention, pressed to show only those (0592, step 3). -->
        <p v-if="available" class="pref-note components-count" data-testid="components-count">
          {{ S.sections.componentsOn(available.on, 0) }}<template v-if="available.attention"> ·
            <button type="button" class="components-attention" :aria-pressed="attention" data-testid="show-attention" @click="toggleAttention()">{{ attention ? S.components.parts.showAll : S.components.parts.attentionCount(available.attention) }}</button>
          </template>
        </p>
        <div v-if="featureError" class="components-error" role="alert">{{ featureError }}</div>

        <!-- The features by level (0592, step 3): For you; how the open workspace is organised; this device's. -->
        <div v-for="l in featureLists" :key="l.id" class="settings-part component-panel" :data-level="l.id" :data-testid="`components-${l.id}`">
          <header class="component-kind-intro">
            <div class="component-kind-head">
              <h4>{{ l.title }}</h4>
              <span v-if="l.id === 'workspace' && workspaceName" class="component-kind-state">{{ S.components.onOf(workspaceRows.filter((x) => x.status?.workspace).length, workspaceRows.length) }}</span>
              <!-- Default (the same on all your devices) or This device (0486), where your settings follow you (0205). -->
              <DeviceChoice v-if="l.id === 'you' && here" :overrides="here" setting="personFeatures" :label="S.components.deviceChoice.items.features" />
            </div>
            <p class="pref-note component-tier-about" :data-testid="`components-about-${l.id}`">{{ l.about }}</p>
          </header>

          <table class="component-table">
            <thead>
              <tr>
                <th scope="col" class="component-col-name">{{ S.components.component }}</th>
                <th scope="col" :title="heads[l.level].about" :data-testid="`column:${l.level}`"><span>{{ heads[l.level].label }}</span><span class="component-col-about">{{ heads[l.level].who }}</span></th>
              </tr>
            </thead>
            <tbody>
              <!-- For you, each group a heading (0585, step 4) where there is more than one, the app's own folded at the foot. -->
              <template v-for="g in l.groups" :key="g.id ?? 'all'">
                <tr v-if="g.id && l.groups.length > 1" class="component-group" :data-testid="`component-group:${g.id}`">
                  <th colspan="2" scope="rowgroup">
                    <button type="button" class="component-group-toggle" :aria-expanded="!isFolded(l, g.id)" :data-testid="`group-toggle:${g.id}`" @click="toggleGroup(l, g.id)">
                      <span class="component-group-caret" aria-hidden="true">›</span>{{ l.id === 'device' && g.id === 'system' ? S.components.systemOnDevice : S.components.groups[g.id] }}<span class="component-group-n">{{ g.n }}</span>
                    </button>
                  </th>
                </tr>
                <!-- Each part straight after the feature it serves, set in (0585, step 1). -->
                <template v-for="{ row: x, serves } in isFolded(l, g.id) ? [] : g.entries" :key="x.id">
                  <tr :class="['component-row', { 'component-part': serves }]" :data-part-of="serves?.id" :data-testid="`component:feature:${x.id}`">
                    <td class="component-text">
                      <!-- Its name opens its page (0585, step 2): where it is on, its settings, how it stands with others. -->
                      <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(x.label)" :data-testid="`open-component-${x.id}`" @click="openPage('feature', x.id)">{{ x.label }}</button><HelpTip v-if="x.description" :text="x.description" :about="x.label" /></span>
                      <!-- The blocks it draws (0585). -->
                      <span v-for="b in blocksOf(x.id)" :key="`block:${b.id}`" class="component-about" :data-testid="`block:${b.id}`">{{ S.components.draws(b.languages) }}</span>
                      <!-- What keeps it from working, in its row (0146). -->
                      <template v-if="featureRelations.get(x.id)">
                        <span v-if="featureRelations.get(x.id)!.waitingFor.length" class="component-about component-unavailable" :data-testid="`feature-needs-${x.id}`">{{ S.components.waitsFor(featureRelations.get(x.id)!.waitingFor) }}</span>
                        <span v-if="featureRelations.get(x.id)!.otherVersion !== null" class="component-about component-unavailable" :data-testid="`feature-other-version-${x.id}`">{{ S.components.otherVersion(featureRelations.get(x.id)!.otherVersion!, POINTS['kuraa.page']) }}</span>
                        <span v-for="p in featureRelations.get(x.id)!.passedOver" :key="`${p.point}@${p.version}`" class="component-about component-unavailable" :data-testid="`feature-passed-over-${x.id}`">{{ S.components.passedOver(p.point, p.version, p.owner, p.offered) }}</span>
                      </template>
                      <!-- What this device lacks that it needs (0369): not used here. -->
                      <span v-if="featureRelations.get(x.id)?.lacks.length" class="component-about component-unavailable" :data-testid="`feature-lacks-${x.id}`">{{ S.components.lacks(featureRelations.get(x.id)!.lacks) }}</span>
                      <!-- What the shell refused of it on this page (0417 §2): keys something else has, a surface it cannot place. -->
                      <span v-for="r in featureRelations.get(x.id)?.refused ?? []" :key="r" class="component-about component-unavailable" :data-testid="`feature-refused-${x.id}`">{{ S.components.refused(r) }}</span>
                      <!-- Where its code would run, not available (0427 §6): what to see to is on its page. -->
                      <span v-for="e in environmentsOf(x.id).filter((e) => e.on && !e.available)" :key="`environment:${e.id}`" class="component-about component-unavailable" :data-testid="`feature-unavailable-${x.id}`">{{ S.components.unavailable(e.message) }}</span>
                      <!-- How its credentials stand (0417's credentials step), yours: added on its page. -->
                      <span v-for="c in featureKeys(x.id)" :key="c.name" class="component-about" :data-testid="`feature-key-${c.name}`">{{ c.seat && !c.seat.here ? S.credentials.notOnServerShort : c.account ? S.components.credentialYours(c.account.name) : S.components.credentialNone }}</span>
                    </td>
                    <td class="component-cell">
                      <!-- For everyone in the open workspace (by whoever may change its settings). -->
                      <template v-if="switchOf(l.level, x) === 'workspace'">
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
                      <template v-else-if="switchOf(l.level, x) === 'person'">
                        <label v-if="x.status" class="component-check">
                          <input
                            type="checkbox"
                            :checked="chosenOn(x.status, choices)"
                            :disabled="chosenOn(x.status, choices) && !!kept?.includes(x.id)"
                            :title="kept?.includes(x.id) ? S.components.onlyEditor : undefined"
                            :aria-label="S.components.onForYou(x.label)"
                            :data-testid="`feature-person-${x.id}`"
                            @change="setPersonFeature?.(x.id, checked($event))"
                          >
                        </label>
                        <span v-else class="component-none" :title="L.notHere">–</span>
                      </template>
                      <!-- A device's feature (0417 §10): on or off for this device, as Settings › Host's card has it. -->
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
              </template>
              <!-- What the workspace has on that this host lacks (0201). -->
              <tr v-for="id in l.missing" :key="`missing:${id}`" class="component-row" :data-testid="`component:feature-missing:${id}`">
                <td class="component-text">
                  <span class="component-name">{{ id }}</span>
                  <span class="component-about component-unavailable" :data-testid="`feature-missing-${id}`">{{ S.components.featureMissing }}</span>
                </td>
                <td class="component-cell"><span class="component-none" :title="S.components.featureMissing">–</span></td>
              </tr>
              <tr v-if="l.id === 'workspace' && workspaceName && features.some((x) => !x.mayChange)" class="component-more">
                <td colspan="2"><p class="muted components-note">{{ S.components.workspaceMayNot }}</p></td>
              </tr>
            </tbody>
          </table>
        </div>

        <template v-if="!attention">
          <!-- Document formats: every one the host has, on (0201); formatting as you type, yours. -->
          <div v-if="formatRows.length" class="settings-part component-panel" data-level="formats" data-testid="components-formats">
            <header class="component-kind-intro">
              <div class="component-kind-head">
                <h4>{{ S.components.kinds.formats }}</h4>
                <DeviceChoice v-if="here" :overrides="here" setting="editorsOff" :label="S.components.deviceChoice.items.formats" />
              </div>
              <p class="pref-note component-tier-about" data-testid="components-about-formats">{{ S.components.kindAbout.formats }}</p>
            </header>
            <table class="component-table">
              <thead>
                <tr>
                  <th scope="col" class="component-col-name">{{ S.components.component }}</th>
                  <th scope="col" :title="heads.editing.about" data-testid="column:editing"><span>{{ heads.editing.label }}</span><span class="component-col-about">{{ heads.editing.who }}</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in formatRows" :key="t.id" class="component-row" :data-testid="`component:format:${t.id}`">
                  <td class="component-text">
                    <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(t.label)" :data-testid="`open-component-${t.id}`" @click="openPage('format', t.id)">{{ t.label }}</button><HelpTip v-if="t.description" :text="t.description" :about="t.label" /></span>
                    <span v-if="t.extensions.length" class="component-about">{{ S.components.files(t.extensions.join(', ')) }}</span>
                  </td>
                  <td class="component-cell">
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
            </table>
          </div>

          <!-- Blocks (0196, step 12): the block renderers this page has that no feature listed brings (0585: a feature's are in its row). -->
          <div v-if="ownBlocks.length" class="settings-part component-panel" data-level="blocks" data-testid="components-blocks">
            <header class="component-kind-intro">
              <div class="component-kind-head"><h4>{{ S.components.kinds.blocks }}</h4></div>
              <p class="pref-note component-tier-about">{{ S.components.kindAbout.blocks }}</p>
            </header>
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
          </div>

          <!-- Downloads neither a feature nor a format here gives, at the foot: the host's all the same. -->
          <div v-if="tools && strayTools.length" class="settings-part component-panel" data-testid="components-stray-tools">
            <header class="component-kind-intro">
              <div class="component-kind-head"><h4>{{ S.components.strayTools }}</h4></div>
            </header>
            <div class="component-text">
              <ComponentTool v-for="t in strayTools" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
            </div>
          </div>
        </template>
      </section>
    </form>
  </div>
</template>
