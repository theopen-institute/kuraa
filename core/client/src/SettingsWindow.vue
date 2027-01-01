<script setup lang="ts">
// Settings, in one window (decisions 0060, 0064), its sections by who each
// applies to and where it is kept:
//
// - You (SettingsYou): yours alone, in this browser.
// - Document (SettingsDocument): the open document's, in its file.
// - Workspace (SettingsWorkspace): the open workspace's, in the workspace.
// - Host (SettingsHost): the host's, for everyone using it, changed by whoever runs it.
// - Components (SettingsComponents, 0095): every component, a tab for each level
//   it is switched at (0614): You, Workspace, Device; and every setting that is
//   a component's, on its page (1007), but those of a topic. You, Document, Workspace and Host are drawn by
//   the core alone, components giving them choices and fields (1008).
// - Editor and Notifications (SettingsTopic, 1009): the topics, components'
//   settings by what they are about. Drawn by SettingsComponents.
// - Acknowledgments (SettingsAcknowledgments, 0267): the open-source projects
//   Kuraa is built on. Nothing to set there.
//
// Each place that opens it opens it at one (`section`); the list on the left
// goes to the others. Each section says first who it applies to. A section that
// does not apply now (no document open, say) says why, and stays in the list,
// so the window is always the same (a topic with nothing in it here is the one
// left out). The list keeps three groups apart (1009): the core's four, what
// components bring, and Acknowledgments at the foot. All four stay as they are while
// another is shown, so going between them loses nothing.
//
// On a phone (PHONE_QUERY: 0879) the list and the section are two screens, as a
// phone's own settings are: opened plainly (no section asked for), it shows the
// list, each section a row with what it is about beneath; a row tapped shows the
// section, ‹ Settings at its head going back to the list. Opened at a section, it
// shows that section at once, the list behind ‹ Settings. There a bar at the top
// has the way back and a ×, and Done's bar at the foot is there only while
// something waits on it (1007).
//
// Nothing changed here is lost by closing it (Done, Escape, a click outside, all
// the same; 0063): you, and the workspace's things, as each is changed; the
// document's header, written as it closes; the host and access code, used as
// it closes; and the host's settings, applied as it closes (reopening every
// workspace, so said by Done once changed). Refused (a value not valid), it
// stays open at that section, saying why, with Discard changes.
//
// Another workspace is opened from here (0552), by its key or the chooser in the
// bar at the foot (on a phone, at the foot of the list), the window staying open on it, at the same section, so
// several workspaces' settings are changed one after another: the document's
// header written first, as closing would, the rest following the workspace now
// open (Workspace read again for it).
import { computed, inject, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { EditorView } from 'prosemirror-view';
import type { HostApi, HubApi, WorkspaceInfo } from './api.js';
import type { Settings } from './settings.js';
import { SETTINGS_GROUPS, topicOf, type ComponentsPlace, type SettingsSection } from './settingsSections.js';
import type { SettingsTopic } from '@kuraa-writer/feature-kit';
import { useBackHeld } from './browserTrail.js';
import { PHONE_QUERY, useNarrow } from './widths.js';
import type { YouPlace } from './settingsWindow.js';
import { useHostSettings } from './hostSettings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import ModalDialog from './ModalDialog.vue';
import SettingsDocument from './SettingsDocument.vue';
import SettingsComponents, { type ComponentsAvailable } from './SettingsComponents.vue';
import type { SlotOffer } from './featureHost.js';
import ComponentsElsewhere from './ComponentsElsewhere.vue';
import SettingsAcknowledgments from './SettingsAcknowledgments.vue';
import SettingsHost from './SettingsHost.vue';
import SettingsWorkspace from './SettingsWorkspace.vue';
import SettingsWorkspaceSwitch from './SettingsWorkspaceSwitch.vue';
import SettingsYou from './SettingsYou.vue';
import SignOutDialog from './SignOutDialog.vue';
import type { FeatureStatus, ThemeEditorPanel } from '@kuraa-writer/page-kit';
import { keyLabel } from './keys.js';
import { WORKSPACE_KEYS } from './workspaceKeys.js';
import type { ActiveFeature, FeatureChoices, FeatureRelations } from './features.js';
import type { DeviceOverrides, YouPlacesView } from './you.js';
import type { PersonExceptionsView } from './features.js';
import type { PeopleHere, YourWorkspace } from './hubApi.js';

const props = defineProps<{
  hub: HubApi;
  api: HostApi;
  shell: Shell;
  settings: Settings;
  /** Your settings set differently on this device (0241), where your settings are kept in step (0205). */
  youHere?: DeviceOverrides | null;
  /** The section to open at; none, the window's own first: You, or on a phone the list of sections (0879). */
  section: SettingsSection | null;
  /** Where in Components to open at, if there (0183): a kind's tab, and one component's own settings. */
  at?: ComponentsPlace | null;
  /** Where in You to open at, if there (0502: a link's): Add a device…, or Sign in here. */
  youAt?: YouPlace | null;
  /** Counted up as a place is asked for: open already, the window goes to it (0502: a link followed meanwhile). */
  asked?: number;
  /** The host's settings may be changed here (its owner, decision 0047). */
  canChangeSettings: boolean;
  /** Why they cannot be, if they cannot. */
  ownerOff: string | null;
  /** The open document, what it is called, and its header (if its format has one). */
  path: string | null;
  docName: string | null;
  /** The files opened lately here (0955), for Document to open one of with none open (1023). */
  recentDocuments?: { path: string; name: string }[];
  header: { type: DocumentType; version: number; hidden?: string[] } | null;
  /** The workspace is shared with other people's devices: the open document's Permissions… is offered (0646, 0656). */
  shared?: boolean;
  /** The open document's editor is not ready yet. */
  opening: boolean;
  /** The open document's live view (none while its editor opens it, or opens it again). */
  documentView: () => EditorView | null;
  /** The open document's header as its surface gives it (`OpenDocument.header`), for the form Document settings draws. */
  documentHeader: () => OpenDocumentHeader | null;
  workspace: WorkspaceInfo | null;
  /** What a new document is made as in the open workspace (1154). */
  documents?: { id: string; label: string } | null;
  canRemoveWorkspace: boolean;
  /** The host copies folders (its owner's): Duplicate… (0914). */
  canDuplicateWorkspace?: boolean;
  /** Workspaces may be added here: You lists yours on your other devices, to copy here (0376). */
  canAddWorkspace?: boolean;
  /** The open workspace's id on the hub: its People hand it to a server of yours (0442). */
  hubWorkspace?: string | null;
  editors: Record<string, FormatEditor>;
  editorsOff: string[];
  toolsKey?: number;
  /** Features (0082): how each the host has stands for the workspace; the client halves on there (for their parts of Settings); those you hid. */
  features?: FeatureStatus[];
  /** Turn a feature on or off for the workspace (the app's: it goes through if Settings closes meanwhile). */
  turnFeature?: (id: string, on: boolean) => Promise<void>;
  featureParts?: ActiveFeature[];
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it. */
  featureRelations?: Map<string, FeatureRelations>;
  /** Features that may not be turned off or hidden now (0423 §2: the only surface in use that opens documents). */
  keptFeatures?: readonly string[];
  /**
   * The features for you and for this device (0417 §10), as they stand now (with a workspace open or none); which are
   * switched on or off; whether this device's hub keeps its choices; and switching one.
   */
  scopedFeatures?: FeatureStatus[];
  featureChoices?: FeatureChoices;
  deviceKeptByHub?: boolean;
  setPersonFeature?: (id: string, on: boolean) => void;
  /** A person's features set otherwise for a workspace or this device (0657), on each feature's page. */
  personExceptions?: PersonExceptionsView | null;
  /** How a format's documents open (1019), set otherwise for a workspace or this device (0662). */
  formatExceptions?: PersonExceptionsView | null;
  /** A component's settings for you set otherwise for a workspace or this device (0669), on its page. */
  youPlaces?: YouPlacesView | null;
  setDeviceFeature?: (id: string, on: boolean) => Promise<void>;
  /** The components' theme editors (0212), opened from Settings › You › Theme: a workspace open or none. */
  themeEditors?: { id: string; panel: ThemeEditorPanel }[];
  /** The slots (0417 §7): what may fill each, and choosing (at the head of Components' Workspace and Device tabs). */
  slotOffers?: SlotOffer[];
  setSlot?: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
}>();
const emit = defineEmits<{
  close: [];
  /** The host's settings were applied: the page starts again with them. */
  saved: [];
  /** Another workspace to open (0552), the window staying open on it: the open document's header written already. */
  switchWorkspace: [id: string];
  /** A workspace was put on the list, its history given a folder again (1068). */
  listed: [];
  /** Your settings changed: those given, the rest as they are now. */
  saveSettings: [settings: Partial<Settings>];
  /** How a format's documents open, chosen as your default: as formatted text, or in the Source view (1019). */
  editing: [format: string, on: boolean];
  renameWorkspace: [];
  /** How the open workspace treats its files was changed (1154): read it again. */
  workspaceBehaves: [];
  removeWorkspace: [];
  /** Delete this workspace… (0545): on all your computers. */
  deleteWorkspace: [];
  /** Duplicate… (0914): a copy of this workspace, of your own. */
  duplicateWorkspace: [];
  invite: [];
  /** This workspace joined again by a new invite link (0730), where this device was removed from it. */
  rejoin: [];
  /** One of your servers' own view, in You (0995), by its key. */
  yourServer: [key: string];
  /** One of your workspaces on your other devices, to copy here (0376). */
  openYours: [w: YourWorkspace];
  /** A file's or folder's permissions, to open (0069). */
  permissions: [path: string];
  /** A file to open (0687: the owner's, left out of their file list). */
  openFile: [path: string];
  /** A document chosen in Document with none open (1023): opened behind the window, which stays. */
  openDocument: [path: string];
}>();

/** This device's features are Components' Device tab's (1007; Host's from 0485): a place asking for them (a component's) opens it there. */
const sectionOf = (s: SettingsSection | null): SettingsSection => (s === 'device' ? 'components' : s ?? 'you');
const section = ref<SettingsSection>(sectionOf(props.section));
/**
 * On a phone (0879), the list of sections is a screen of its own: shown first where no section was asked for, and
 * again by ‹ Settings at a section's head. Above a phone's width the list is beside the section, whatever this says.
 */
const phone = useNarrow(PHONE_QUERY);
const listShown = ref(props.section === null && phone.value);
/** Where in Components it is opened at: as asked, or where a setting refused as the window closes is. */
const componentsAt = shallowRef<ComponentsPlace | null>(props.at ?? null);
// A place asked for while open (0502: a link from another app): there, as it would have opened.
watch(() => props.asked, () => {
  section.value = sectionOf(props.section);
  componentsAt.value = props.at ?? null;
  topicAt.value = null;
  listShown.value = false;
});
/** The topics that have something in them here (1009; SettingsComponents says), and the card asked for in the one shown. */
const topics = ref<SettingsTopic[]>([]);
/** Whether all of them are known yet: Running code only once it is known whether code can run here. */
const topicsKnown = ref(false);
const topicAt = shallowRef<{ id: string } | null>(null);
const topic = computed(() => topicOf(section.value));
/** A component's settings asked for that a topic has: there, at its card. */
function showTopic(t: SettingsTopic, id: string | null) {
  section.value = t;
  topicAt.value = id ? { id } : null;
}
/** The component whose card in Workspace was asked for (1086): there, at it; none, at its head. */
const workspaceAt = shallowRef<{ id: string } | null>(null);
function showWorkspaceCard(id: string | null) {
  section.value = 'workspace';
  workspaceAt.value = id ? { id } : null;
}
/** A component's page asked for from its card in Workspace: that page, not the place its settings are at (`at`). */
const pageAsked = shallowRef<{ id: string } | null>(null);
function openComponent(id: string) {
  section.value = 'components';
  pageAsked.value = { id };
}
/** A section chosen in the list: shown, on a phone in the list's place. */
function show(id: SettingsSection) {
  section.value = id;
  topicAt.value = null;
  listShown.value = false;
}

// Another section opens at its top (the tester: each kept "memory" of how far down it was): the sections are kept as
// they are, only hidden, and share one scrolling part, so it was left where the last one was scrolled to.
const content = useTemplateRef<HTMLElement>('content');
// The browser's Back, and Android's button (1149): out of the page shown here, then out of Settings.
useBackHeld(content);
watch(section, () => content.value?.scrollTo({ top: 0 }), { flush: 'post' });

const you = useTemplateRef<InstanceType<typeof SettingsYou>>('you');
const documentPart = useTemplateRef<InstanceType<typeof SettingsDocument>>('documentPart');
// Left for another section and come back to: its form as it was, not still adding a field (it stays mounted, 0895).
watch(section, (now, was) => {
  if (was === 'document' && now !== 'document') documentPart.value?.escape();
});
/** The host's settings as its owner changes them: one form for Host and Components, applied as the window closes. */
const hostForm = useHostSettings(props.hub, props.canChangeSettings, () => emit('saved'));

/** How many components are on for you, and how many need attention (0585, step 3; SettingsComponents says, once it knows). */
const available = ref<ComponentsAvailable | null>(null);
/** Whether Components shows its whole list (0592, step 3): components from elsewhere beneath it only then, not under a page or Needs attention. */
const componentsListed = ref(true);
/** A component your server has on for you, asked to be added from Components' list (1152): its repository, for Your components' form. */
const componentOffered = shallowRef<{ url: string; branch?: string; folder?: string } | null>(null);
/** What each section is called in the list, with what it is about now beneath. */
const nav = computed(() => SETTINGS_GROUPS.map((g) => ({ id: g.id, sections: g.sections.filter((id) => id === section.value || !topicOf(id) || topics.value.some((t) => t === id)).map((id) => ({
  id,
  label: S.sections[id],
  about: id === 'you' ? props.settings.name
    : id === 'document' ? props.docName ?? S.sections.noDocumentOpen
    : id === 'workspace' ? props.workspace?.name ?? ''
    : id === 'host' ? (props.canChangeSettings ? S.sections.thisComputer : S.sections.elsewhere)
    : id === 'acknowledgments' ? S.sections.acknowledgmentsAbout
    : id === 'editor' ? S.sections.editorAbout
    : id === 'notifications' ? S.sections.notificationsAbout
    : id === 'connections' ? S.sections.connectionsAbout
    : id === 'running-code' ? S.sections.runningCodeAbout
    : available.value ? S.sections.componentsOn(available.value.on, available.value.of, available.value.attention) : '',
  /** Components' count not yet known: a placeholder holds its line, so the list does not shift as the count arrives. */
  pending: id === 'components' && !available.value,
  /** Nothing here to change now: shown, but quieter. A document not open is not that: it says so beneath, in the same colour. */
  idle: (id === 'workspace' && !props.workspace) || (id === 'host' && !props.canChangeSettings),
})) })));

/** The people this device keeps (0402), where it keeps them: Sign out… beside You's name then (0772). */
const people = shallowRef<PeopleHere | null>(null);
const signingOut = ref(false);
/** The release the host runs, quietly at the foot of the list: null from the repository; undefined not said (an older hub). */
const release = ref<string | null | undefined>(undefined);
onMounted(async () => {
  void props.hub.thisDevice.device().then((d) => (release.value = d?.release), () => undefined);
  if (!props.shell.signedIn) people.value = await props.hub.peopleHere.people().catch(() => null);
});

/** The section's heading: its name alone, with no (?) beside it (0772). */
const heading = computed((): { title: string } => {
  switch (section.value) {
    case 'you': return { title: S.sections.you };
    case 'document': return { title: props.docName ?? S.sections.document };
    case 'workspace': return { title: props.workspace?.name ?? S.sections.workspace };
    case 'editor':
    case 'notifications':
    case 'connections':
    case 'running-code': return { title: S.sections[section.value] };
    case 'components': return { title: S.sections.components };
    case 'acknowledgments': return { title: S.sections.acknowledgments };
    default: return { title: S.sections.host };
  }
});

/** A host setting was changed: applied as the window closes, and said by Done. */
const hostChanged = computed(() => hostForm.changed.value);
const busy = computed(() => hostForm.busy.value);

/** Closing was refused (a value not valid): a way out that keeps nothing not saved yet. */
const stuck = ref(false);

/**
 * Close the window, keeping what was changed: the document's header (written),
 * the host and access code (if changed, and both given), then the host's
 * settings (applied: the page reloads). Any refused, it stays open there.
 */
async function close(then?: () => void): Promise<boolean> {
  if (busy.value) return false;
  if (documentPart.value && !(await documentPart.value.commit())) {
    section.value = 'document';
    return false;
  }
  const conn = you.value?.pending() ?? null;
  if (conn === 'invalid') {
    section.value = 'you';
    stuck.value = true;
    return false;
  }
  if (hostChanged.value && !(await hostForm.save())) {
    // Why is said by Done, wherever one is; where only one place's settings were changed, that place is shown (1007).
    const [whose, ...others] = hostForm.changedOf();
    if (whose !== undefined && !others.length) {
      section.value = whose === null ? 'host' : 'components';
      if (whose !== null) componentsAt.value = { kind: 'features', id: whose };
      listShown.value = false;
    }
    stuck.value = true;
    return false;
  }
  if (conn) emit('saveSettings', conn);
  // Said before closing: once closed, the window can say nothing more (Vue drops what an unmounted component emits).
  then?.();
  emit('close');
  return true;
}

/**
 * Something waits on Done, or says why it cannot close: on a phone its bar is there only then, the × at the top closing
 * the window otherwise (1007).
 */
const waiting = computed(() => hostChanged.value || busy.value || stuck.value);

/** Things done in another dialog (inviting people, removing the workspace): this one closes as it starts, if it can. */
function thenClose(then: () => void) {
  void close(then);
}

/** The hub's workspaces as arranged (0463), with their keys (0532): one chosen at the window's foot opened here (0552). */
const workspaceKeys = inject(WORKSPACE_KEYS, null);
const workspaceChoices = computed(() => {
  const list = workspaceKeys?.workspaces.value ?? [];
  if (list.length < 2 || !props.hubWorkspace) return [];
  return list.map((w) => {
    const key = workspaceKeys!.keyOf(w);
    return { id: w.id, label: key ? `${w.name} · ${keyLabel(key)}` : w.name };
  });
});
const firstKey = computed(() => {
  const first = workspaceKeys?.workspaces.value[0];
  const key = first ? workspaceKeys!.keyOf(first) : null;
  return key ? keyLabel(key) : null;
});

/**
 * Before another workspace opens with the window open (0552): the open document's header written, as closing would;
 * refused (a value not valid), it stays as it is, at Document, saying why. The rest is kept as it is changed, or as the
 * window closes (the host's, the same whichever workspace is open).
 */
async function beforeSwitch(): Promise<boolean> {
  if (busy.value) return false;
  if (documentPart.value && !(await documentPart.value.commit())) {
    section.value = 'document';
    return false;
  }
  return true;
}

async function chooseWorkspace(id: string) {
  if (await beforeSwitch()) emit('switchWorkspace', id);
}
defineExpose({ beforeSwitch, close });

function onEscape() {
  if (section.value === 'document' && documentPart.value?.escape()) return;
  if (hostForm.pickingFolder.value) return;
  void close();
}
</script>

<template>
  <ModalDialog labelledby="settings-title" @escape="onEscape" @backdrop="close()">
    <div :class="['modal', 'preferences', 'settings', { 'list-shown': listShown }]" data-testid="settings-window">
      <!-- On a phone (0879, 1007), a bar over a section with the way back to the list. Not drawn wider. -->
      <div class="settings-bar">
        <button type="button" class="settings-back subpanel-back" data-testid="settings-back" @click="listShown = true">{{ S.person.back(S.sections.label) }}</button>
      </div>
      <div class="settings-layout">
        <nav class="settings-nav" :aria-label="S.sections.label">
          <!-- The heading, and beside it, small and faint, the release this device's host runs. -->
          <div class="settings-nav-head">
            <h2 id="settings-title">{{ S.preferences.title }}</h2>
            <span v-if="release !== undefined" class="settings-release" data-testid="settings-release" :title="S.sections.release(release)">{{ S.sections.release(release) }}</span>
          </div>
          <!-- Three groups, kept apart (1009): the core's, what components bring, and at the foot what Kuraa is built on. -->
          <template v-for="g in nav" :key="g.id">
            <div class="settings-nav-group" :data-testid="`settings-group-${g.id}`">
              <template v-for="n in g.sections" :key="n.id">
              <!-- What a topic still to come would move down waits for it (1121). -->
              <span v-if="n.id === 'components' && !topicsKnown" hidden data-waiting />
              <button
                type="button"
                :class="['settings-tab', { active: section === n.id, idle: n.idle }]"
                :aria-current="section === n.id ? 'page' : undefined"
                :data-testid="`settings-tab-${n.id}`"
                @click="show(n.id)"
              >
                <span class="settings-tab-label">{{ n.label }}</span>
                <!-- Each row its two lines always, so none shifts as what it says arrives: a line with nothing to say yet held blank, Components' count by a placeholder. -->
                <span v-if="n.about" class="settings-tab-about">{{ n.about }}</span>
                <span v-else :class="['settings-tab-about', { pending: n.pending }]" aria-hidden="true">&nbsp;</span>
              </button>
              </template>
            </div>
          </template>
          <!-- Another workspace, the window staying open on it (0552): on a phone here, as the bar at the foot is not shown there. -->
          <SettingsWorkspaceSwitch v-if="phone && hubWorkspace && workspaceChoices.length" :choices="workspaceChoices" :current="hubWorkspace" :first-key="firstKey" @choose="chooseWorkspace" />
        </nav>
        <div ref="content" class="settings-content">
          <header class="settings-head">
            <div class="settings-head-title">
              <h3 data-testid="settings-title"><span :data-testid="section === 'workspace' && workspace ? 'settings-workspace-name' : undefined">{{ heading.title }}</span></h3>
              <!-- The workspace's name is its heading: renamed here, for everyone in it (0061). -->
              <button v-if="section === 'workspace' && workspace" type="button" :title="S.menu.renameWorkspaceTitle" data-testid="menu-rename-workspace" @click="emit('renameWorkspace')">{{ S.menu.renameWorkspace }}</button>
              <!-- Duplicate… (0914) beside it (0953), on a computer of your own: its folder copied beside it, the copy a
                   workspace of your own. -->
              <span v-if="section === 'workspace' && workspace && canDuplicateWorkspace" class="settings-head-command"><button type="button" data-testid="menu-duplicate-workspace" @click="thenClose(() => emit('duplicateWorkspace'))">{{ S.menu.duplicateWorkspace }}</button></span>
              <!-- Signing out of this device, so someone else can use it (0402), beside You's name as Rename… is beside the
                   workspace's (0772): where the device keeps people. Who else is signed in is the People menu's (0690). -->
              <button v-if="section === 'you' && people" type="button" data-testid="device-sign-out" @click="signingOut = true">{{ S.onDevice.signOut }}</button>
            </div>
          </header>
          <SignOutDialog v-if="signingOut && people" :hub="hub" :out-of-sight="people.outOfSight" @cancel="signingOut = false" />
          <SettingsYou
            v-show="section === 'you'"
            ref="you"
            :api="api"
            :hub="hub"
            :shell="shell"
            :settings="settings"
            :theme-editors="themeEditors ?? []"
            :here="youHere ?? null"
            :can-add="canAddWorkspace ?? false"
            :at="youAt ?? null"
            @save-settings="(s) => emit('saveSettings', s)"
            @open-yours="(w) => thenClose(() => emit('openYours', w))"
          />
          <!-- Its permissions a tile in it (0656), said there (0691), in a workspace shared with others, not beside its name in the heading (0646). -->
          <SettingsDocument
            v-show="section === 'document'"
            ref="documentPart"
            :path="path"
            :header="header"
            :opening="opening"
            :view="documentView"
            :open-header="documentHeader"
            :shared="shared ?? false"
            :api="api"
            :person="{ name: settings.name, email: settings.email, color: settings.color }"
            :recent="recentDocuments"
            @permissions="(p) => thenClose(() => emit('permissions', p))"
            @open-document="(p) => emit('openDocument', p)"
          />
          <!-- Read again for each workspace opened while the window is (0552). -->
          <SettingsWorkspace
            v-show="section === 'workspace'"
            :key="hubWorkspace ?? ''"
            :api="api"
            :hub="hub"
            :hub-workspace="hubWorkspace ?? null"
            :workspace="workspace"
            :documents="documents ?? null"
            :by="{ name: settings.name, email: settings.email }"
            :can-remove="canRemoveWorkspace"
            :parts="featureParts ?? []"
            :features="[...(features ?? []), ...(scopedFeatures ?? [])]"
            :card-at="workspaceAt"
            @component="openComponent"
            @behaves="emit('workspaceBehaves')"
            @you="section = 'you'"
            @your-server="(key) => emit('yourServer', key)"
            @switch="chooseWorkspace"
            @remove="thenClose(() => emit('removeWorkspace'))"
            @delete="thenClose(() => emit('deleteWorkspace'))"
            @invite="thenClose(() => emit('invite'))"
            @rejoin="thenClose(() => emit('rejoin'))"
            @permissions="(p) => thenClose(() => emit('permissions', p))"
            @open="(p) => thenClose(() => emit('openFile', p))"
          />
          <!-- The core's settings for this computer (1007): a component's are in its topic (1009) or on its page. -->
          <SettingsHost
            v-show="section === 'host'"
            :hub="hub"
            :api="api"
            :shell="shell"
            :form="hostForm"
            :can-change-settings="canChangeSettings"
            :owner-off="ownerOff"
            @listed="emit('listed')"
          />
          <SettingsComponents
            v-show="section === 'components' || topic"
            :at="componentsAt"
            :topic="topic"
            :topic-at="topicAt"
            :page-asked="pageAsked"
            :here="youHere ?? null"
            :api="api"
            :hub="hub"
            :shell="shell"
            :form="hostForm"
            :can-change-settings="canChangeSettings"
            :tools-key="toolsKey"
            :workspace-name="workspace?.name ?? null"
            :features="features ?? []"
            :feature-parts="featureParts ?? []"
            :feature-relations="featureRelations ?? new Map()"
            :kept="keptFeatures ?? []"
            :scoped-features="scopedFeatures ?? []"
            :feature-choices="featureChoices ?? { person: {}, device: {} }"
            :set-person-feature="setPersonFeature ?? (() => undefined)"
            :exceptions="personExceptions ?? null"
            :format-exceptions="formatExceptions ?? null"
            :you-places="youPlaces ?? null"
            :set-device-feature="setDeviceFeature"
            :device-kept-by-hub="deviceKeptByHub ?? false"
            :slot-offers="slotOffers ?? []"
            :set-slot="setSlot ?? (async () => undefined)"
            :turn-feature="turnFeature ?? (async () => undefined)"
            :editors="editors"
            :editors-off="editorsOff"
            @editing="(id, on) => emit('editing', id, on)"
            @available="(a) => (available = a)"
            @listed="(l) => (componentsListed = l)"
            @topics="(t, known) => { topics = t; topicsKnown = known; }"
            @topic="showTopic"
            @list="section = 'components'"
            @you="show('you')"
            @workspace="showWorkspaceCard"
            @add="(from) => (componentOffered = { ...from })"
          />
          <SettingsAcknowledgments v-if="section === 'acknowledgments'" :hub="hub" />
          <!-- Components from elsewhere (0196, step 8): its owner's to see, add and remove; at the foot of the Device tab (0614). -->
          <ComponentsElsewhere v-if="section === 'components' && hostForm.editable.value && componentsListed" :hub="hub" :shell="shell" :form="hostForm" :at="componentsAt?.added" :offered="componentOffered" />
        </div>
      </div>

      <!-- And closing, at the top right of both its screens; after them here, so the window opens with the focus where it was. -->
      <button type="button" class="settings-x" :title="S.common.close" :aria-label="S.common.close" :disabled="busy" data-testid="settings-x" @click="close()">×</button>

      <div :class="['modal-actions', 'settings-done', { waiting }]">
        <!-- Another workspace, the window staying open on it (0552): for every section, so here and not among them. -->
        <SettingsWorkspaceSwitch v-if="!phone && hubWorkspace && workspaceChoices.length" :choices="workspaceChoices" :current="hubWorkspace" :first-key="firstKey" @choose="chooseWorkspace" />
        <!-- Changed: said once, here by Done, where it happens. -->
        <p v-if="hostForm.error.value" class="components-error" role="alert" data-testid="pref-error">{{ hostForm.error.value }}</p>
        <p v-else-if="hostChanged" class="pref-note pending" data-testid="pref-pending">{{ S.preferences.applyOnClose }}<HelpTip :text="S.preferences.applyOnCloseHelp" /></p>
        <button v-if="stuck && !busy" type="button" data-testid="settings-discard" @click="emit('close')">{{ S.preferences.discard }}</button>
        <button type="button" class="primary" :disabled="busy" data-testid="settings-close" @click="close()">{{ busy ? S.preferences.applying : S.common.done }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
