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
  you: ['formats', 'features'],
};
</script>

<script setup lang="ts">
// Settings › Components (decisions 0083, 0084, 0095, 0104; divided by who decides since 0201, step 1b): a tab
// for each tier, Host, Workspace and You, and in each the kinds of component it decides about (document formats,
// blocks, features) as subheadings, each with only that tier's switches. A component can have settings at every tier; each is in its tier's tab alone, and what one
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
//   backups, 0422). A device's feature is in Settings › Host, not here; and
//   neither is listed where the workspace decides.
//
// What only serves another component is listed with it (0585, step 1): a feature's block renderers in its row; a
// part (a source, a voice, an import plan, a kind of annotation or of device: partsOf) straight after the feature it
// serves, set in, with its own switch. Blocks are left only those no feature brings.
//
// A level a kind is not switched at shows a dash. A component's name opens its
// page (0585, step 2, ComponentPage), in place of the list: every level it is
// switched at, its settings for the workspace and for you, your keys for it, its
// downloads; none is drawn in the list. Which components the host has is
// decided as it starts (--component); what may not be changed here is shown, not
// offered; a feature the workspace has on that this host lacks is said in a row
// of its own. How many are available at the highest level this person switches
// them at is said to the window, for the list (`available`): to the host's owner,
// every one the host has; to whoever may change the workspace's settings, those
// in use beneath the host; to anyone else, those on for them.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { POINTS, type FeatureStatus } from '@kuraa-writer/page-kit';
import type { ComponentsInfo, CredentialsInfo, HostApi, ToolInfo, ToolsInfo } from './api.js';
import ComponentTool from './ComponentTool.vue';
import ComponentPage, { type PageLevel, type PageLine, type PagePanel } from './ComponentPage.vue';
import { chosenOn, partsOf, type ActiveFeature, type FeatureChoices, type FeatureRelations } from './features.js';
import type { FeatureScope } from '@kuraa-writer/feature-kit';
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
const emit = defineEmits<{ editorsOff: [ids: string[]]; hiddenFeatures: [ids: string[]]; available: [available: ComponentsAvailable | null]; tier: [tier: ComponentsTier]; host: [] }>();
const { view, f, editable, flagged } = props.form;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

// ── A component's page (0585, step 2), in place of the list: everything about one component. Back, the list is where
// it was left.
type Opened = { kind: 'feature' | 'format'; id: string };
const opened = ref<Opened | null>(null);
let listScroll = 0;
/** Opened from another place (0183), not from the list: back is the tab that decides about it, said once all is known. */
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
    chosenTier.value = lastTier = tierOf(o.kind === 'feature' ? 'features' : 'formats', o.id);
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

/**
 * The features a tier lists (0417 §10): the host every one it has; the workspace those it turns on; you those you hide
 * or show and those for you. A device's is in Settings › Host.
 */
const rowsOf = (t: ComponentsTier) => featureRows.value.filter((x) => t === 'host' || x.scope === 'workspace' || (t === 'you' && x.scope === 'person'));
/** A tier's features, each part after what it serves (0585: no longer headed by where each is switched, 0427; each row says it). */
const listedIn = (t: ComponentsTier) => withParts(rowsOf(t));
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

/** Each kind the host has any of, with how many, for its tab. */
const kinds = computed(() => {
  const all: [Kind, number][] = [
    ['formats', formatRows.value.length],
    ['blocks', ownBlocks.value.length],
    ['features', unfolded(featureRows.value) + missingFeatures.value.length],
  ];
  return all.filter(([, n]) => n > 0).map(([id, n]) => ({ id, n, label: S.components.kinds[id] }));
});
/** How many components are available at the highest level this person switches them at; null until the host has said. */
const available = computed<ComponentsAvailable | null>(() => {
  const c = components.value;
  if (!c) return null;
  if (editable.value) return { n: kinds.value.reduce((sum, k) => sum + k.n, 0), level: 'host' };
  // Beneath the host: what it has on (every format); features as the workspace and you have them.
  const below = c.formats.length;
  const counted = (on: (x: FeatureStatus) => boolean) => unfolded(featureRows.value.filter((r) => r.status && props.features.includes(r.status) && on(r.status)));
  if (props.workspaceName && props.features.some((x) => x.mayChange)) return { n: below + counted(() => true), level: 'workspace' };
  return { n: below + counted((x) => x.on), level: 'you' };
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
  // switches (0417 §10: a device's in Settings › Host).
  return TIER_KINDS[tier.value].filter((k) => has.has(k) && !(k === 'features' && !rowsOf(tier.value).length && !(tier.value === 'workspace' && missingFeatures.value.length)));
});
const panelTestId = (kind: Kind) => `components-${kind}`;
function showTier(t: ComponentsTier) {
  if (t !== tier.value) root.value?.closest('.settings-content')?.scrollTo({ top: 0 });
  chosenTier.value = lastTier = t;
  waiting = null;
}
/** Which tier a place names (0183), to come back to from its page: a person's feature yours, a device's the host's. */
function tierOf(kind: Kind, id?: string): ComponentsTier {
  if (kind === 'features') {
    const scope = featureRows.value.find((x) => x.id === id)?.scope;
    if (scope === 'person') return 'you';
    if (scope === 'device') return 'host';
    const settings = settingsOf(id ? props.featureParts.find((p) => p.feature.id === id) : null);
    // Settings for you, or keys of yours, and none for the workspace: yours.
    return !settings.workspace && (settings.you || (id && featureKeys(id).length)) ? 'you' : 'workspace';
  }
  return 'host';
}

// ── Opened at a place (0183: a component's link to where something is set): the component's page once the host has
// said it has it, its tier the list's behind it; anything chosen here meanwhile is not taken from the person.
function pageAt(kind: Kind, id: string): Opened | null {
  if (kind === 'features') return featureRows.value.some((x) => x.id === id) ? { kind: 'feature', id } : null;
  if (kind === 'formats') return formatRows.value.some((x) => x.id === id) ? { kind: 'format', id } : null;
  return null;
}
if (props.at?.kind) {
  lastTier = tierOf(props.at.kind, props.at.id);
  chosenTier.value = lastTier;
}
let waiting: { kind: Kind; id: string } | null = props.at?.kind && props.at.id ? { kind: props.at.kind, id: props.at.id } : null;
watch([featureRows, formatRows], () => {
  const o = waiting && pageAt(waiting.kind, waiting.id);
  if (!o) return;
  waiting = null;
  chosenTier.value = lastTier = tierOf(o.kind === 'feature' ? 'features' : 'formats', o.id);
  opened.value = o;
  placed = true;
}, { immediate: true });
watch(opened, () => (waiting = null));
// Another place asked for while Settings is open (a panel's link to another component's key, 0427: References' to its
// provider's): gone to, as one opening Settings is.
watch(() => props.at, (at) => {
  if (!at?.kind) return;
  chosenTier.value = lastTier = tierOf(at.kind, at.id);
  const o = at.id ? pageAt(at.kind, at.id) : null;
  opened.value = o;
  placed = true;
  // Not known yet: opened once it is (after the change of `opened` has cleared what was waiting).
  const id = at.id;
  if (!o && id) void nextTick(() => (waiting = { kind: at.kind!, id }));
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
// ── Your choices on all your devices or this one only (0201, step 2, as 0486 shows it): formatting as you type, and
// the features you hid, each beside its kind's heading.
const DEVICE_CHOICE: Partial<Record<Kind, YouKey>> = { formats: 'editorsOff', features: 'featuresHidden' };
/** What a feature's settings for you say they apply to: on every device of yours where your settings follow you (0205). */
const featureSettingsYou = computed(() => (props.here ? S.components.featureSettingsYouKept : S.components.featureSettingsYou));

// ── What a component's page shows (0585, step 2): drawn by ComponentPage. Each level it is switched at, never hidden:
// where this person may not change it, who decides it or what it waits for.
const P = S.components.page;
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
  for (const e of environmentsOf(x.id)) if (e.on && !e.available) problems.push({ text: S.components.unavailable(e.message) });
  if (featureError.value) problems.push({ text: featureError.value });
  const about: PageLine[] = [
    ...blocksOf(x.id).map((b) => ({ text: S.components.draws(b.languages), testid: `block:${b.id}` })),
    ...enginesOf(x.id).map((e) => ({ text: S.components.gives.engine(e.label, e.on) })),
    ...environmentsOf(x.id).map((e) => ({ text: S.components.gives.environment(envName(e.label), e.on) + (e.sandboxed ? '' : S.components.notSandboxed) })),
    ...renderersOf(x.id).map((r) => ({ text: S.components.gives.renderer(r.label) })),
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
    />
    <form v-else :data-testid="canChangeSettings ? 'preferences-components' : undefined" novalidate @submit.prevent>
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

                  <!-- Default (the same on all your devices) or This device (0486), where your settings follow you (0205). -->
                  <DeviceChoice
                    v-if="tier === 'you' && here && DEVICE_CHOICE[kind]"
                    :overrides="here"
                    :setting="DEVICE_CHOICE[kind]!"
                    :label="S.components.deviceChoice.items[kind as 'formats' | 'features']"
                  />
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
                      <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(t.label)" :data-testid="`open-component-${t.id}`" @click="openPage('format', t.id)">{{ t.label }}</button><HelpTip v-if="t.description" :text="t.description" :about="t.label" /></span>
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

                <!-- Blocks (0196, step 12): the block renderers this page has that no feature listed brings (0585: a feature's are in its row). -->
                <tbody v-else-if="kind === 'blocks'">
                  <tr v-for="r in ownBlocks" :key="r.id" class="component-row" :data-testid="`component:block:${r.id}`">
                    <td class="component-text">
                      <span class="component-name">{{ r.label }}</span>
                      <span class="component-about">{{ S.components.blockLanguages(r.languages) }}</span>
                    </td>
                  </tr>
                </tbody>

                <!-- Features: listed by the host; on for the workspace (and those it has on that this host lacks); shown for you. -->
                <tbody v-else-if="kind === 'features'">
                  <!-- Each part straight after the feature it serves, set in (0585, step 1). -->
                  <template v-for="{ row: x, serves } in listedIn(tier)" :key="x.id">
                    <tr :class="['component-row', { 'component-part': serves }]" :data-part-of="serves?.id" :data-testid="`component:feature:${x.id}`">
                      <td class="component-text">
                        <!-- Its name opens its page (0585, step 2): where it is on, its settings, how it stands with others. -->
                        <span class="component-name"><button type="button" class="component-open" :title="S.components.page.open(x.label)" :data-testid="`open-component-${x.id}`" @click="openPage('feature', x.id)">{{ x.label }}</button><HelpTip v-if="x.description" :text="x.description" :about="x.label" /></span>
                        <!-- The blocks it draws (0585), in every tier. -->
                        <span v-for="b in blocksOf(x.id)" :key="`block:${b.id}`" class="component-about" :data-testid="`block:${b.id}`">{{ S.components.draws(b.languages) }}</span>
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
                          <template v-if="tools">
                            <ComponentTool v-for="t in toolsOf(x.id)" :key="`tool:${t.id}`" :tool="t" :allow-installs="tools.allowInstalls" @action="(a) => toolAction(t, a)" />
                          </template>
                        </template>
                        <!-- Yours to show only once the workspace has it on: said, with the way to where that is decided. -->
                        <span v-if="tier === 'you' && x.scope === 'workspace' && workspaceName && x.status && !x.status.workspace" class="component-about component-unavailable" :data-testid="`feature-off-for-workspace-${x.id}`">
                          {{ S.components.offForWorkspace }}
                          <button type="button" class="link" :data-testid="`to-workspace-${x.id}`" @click="showTier('workspace')">{{ S.components.tiers.workspace }} ›</button>
                        </span>
                        <!-- How its credentials stand (0417's credentials step), yours whether or not a workspace has it on: added on its page. -->
                        <template v-if="tier === 'you'">
                          <span v-for="c in featureKeys(x.id)" :key="c.name" class="component-about" :data-testid="`feature-key-${c.name}`">{{ c.seat && !c.seat.here ? S.credentials.notOnServerShort : c.account ? S.components.credentialYours(c.account.name) : S.components.credentialNone }}</span>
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

              </table>
            </div>
          </TabsContent>
        </TabsRoot>
      </section>
    </form>
  </div>
</template>
