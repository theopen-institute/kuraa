<script setup lang="ts">
// A server's settings and how it stands (decision 0638), shown in its own view in Settings › You › Your servers (0647).
// Its owner changes them; an admin sees them. Asked of the server itself, as its identity proves who asks.
//
// - Each setting as the server has it: one given on its command line is fixed there, said so and not changed here.
// - Each setting saved as it is changed (0947): a box as it is ticked, a field as it is left (or Enter), the Mail card's
//   as a whole as the card is left (its server, port, user and password go together), or as a test mail is sent. Said in
//   its card; refused, said there, a box put back.
// - Saved, a change is in effect once the server starts again: said in a banner at the top of the server's view that
//   stays in view as it scrolls (in YourServersSetting.vue, put there by a Teleport), with Restart… where a service starts
//   it again. Restarting, it is said there with a running bar until the server says it started since (or two minutes
//   pass), and its settings are then asked again. A new name shows on its row once it is back (0645): restarted from here,
//   its row asks it again until it says it.
// - Its SMTP password is never said back, only whether one is kept: left empty, it is kept as it is.
// - Send a test mail saves the Mail card first, then tries it, so whoever sets accounts up knows they will work.
// - How it stands: its release, since when it runs, its disk, each workspace it holds (Let go… for its owner), and the
//   last changes made to its settings, by whom.
// - Its accounts (0642): those made, and those invited, with Add a person… for its owner (an address and a name,
//   mailed an invitation whose link opens Kuraa with them filled in), and each invitation sent again or called off.
// - The workspaces it gives its accounts' people (0698): each with whom to (domains, addresses), whether they may leave,
//   and how many links are left; Give a workspace… (one held here, whose admin you are) and Stop giving. Add a person…
//   ticks those it gives them besides.
// - What it sets for those people (0699): each component for you as they choose, on or off at first, or always on or
//   off; and the most workspaces it keeps for each, and the room they take. Changed by its owner, shown to its admins.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { ApiError } from './hostApi.js';
import type { FeatureStatus } from '@kuraa-writer/feature-kit';
import type { ComponentSet, HubApi, HubWorkspace, ServerSettingKey, YourServer, YourServerAbout, YourServerAccounts, YourServerForPeople, YourServerGiven, YourServerInvitation, YourServerSettings, YourServerSettingsChange } from './hubApi.js';
import { ago, time } from './labels.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi; server: YourServer }>();
/**
 * Restarted from here: `name`, with a new name waiting to take effect (0645), for the row to take it once it is back.
 * `unreached`: not reached as its settings were asked, said once by the view's dot and Check again, not here as well.
 */
const emit = defineEmits<{ restarted: [name: boolean]; unreached: [why: string]; updated: [version: string] }>();

const T = S.yourServerSettings;
const settings = shallowRef<YourServerSettings | null>(null);
const about = shallowRef<YourServerAbout | null>(null);
/** Its accounts and invitations (0642); null until it answers, or where it serves no web pages. */
const accounts = shallowRef<YourServerAccounts | null>(null);
const adding = ref(false);
const newEmail = ref('');
const newName = ref('');
/** The workspaces given ticked for someone invited (0698), by their own ids. */
const newBrings = ref<string[]>([]);
/** The workspaces it gives (0698); null until it answers, or where it keeps no accounts. */
const given = shallowRef<YourServerGiven[] | null>(null);
const giving = ref(false);
/** The workspaces here that could be given: those that sync, by their id here. */
const here = shallowRef<HubWorkspace[]>([]);
const giveWhat = ref('');
const giveDomains = ref('');
const giveEmails = ref('');
const giveKept = ref(false);
/** What it sets for its people (0699); null until it answers, or where it keeps no accounts. */
const forPeople = shallowRef<YourServerForPeople | null>(null);
/** The components for you this app has, to set: those switched on their own (not with another's). */
const personComponents = shallowRef<FeatureStatus[]>([]);
/** Those of them that are not part of Kuraa (1152): what each is called and the repository it is from, told its people's apps, which may not have it. */
const addedHere = shallowRef<Record<string, Pick<ComponentSet, 'label' | 'git'>>>({});
/** Each component as set in the form: as they choose (''), on or off at first, or always. */
type SetMode = '' | 'on' | 'off' | 'always-on' | 'always-off';
const setModes = ref<Record<string, SetMode>>({});
const limitWorkspaces = ref('');
const limitGb = ref('');
/** Its people's reports sent here (0936). */
const peopleReports = ref(false);
const modeOf = (c: ComponentSet | undefined): SetMode => (!c ? '' : c.fixed ? (c.on ? 'always-on' : 'always-off') : c.on ? 'on' : 'off');
function fillForPeople(f: YourServerForPeople) {
  forPeople.value = f;
  // Each of this app's components too, set or not: one it does not set is as they choose, not a blank select.
  setModes.value = {
    ...Object.fromEntries(personComponents.value.map((c) => [c.id, '' as SetMode])),
    ...Object.fromEntries(Object.entries(f.components).map(([id, c]) => [id, modeOf(c)])),
  };
  limitWorkspaces.value = f.limits.workspaces === null ? '' : String(f.limits.workspaces);
  limitGb.value = f.limits.bytes === null ? '' : String(Math.round((f.limits.bytes / 1e9) * 100) / 100);
  peopleReports.value = f.reports === true;
}
const from = (c: ComponentSet | undefined): Pick<ComponentSet, 'label' | 'git'> => ({ ...(c?.label ? { label: c.label } : {}), ...(c?.git ? { git: c.git } : {}) });
/** The form as the server would keep it, or why not. */
const forPeopleChange = computed((): Pick<YourServerForPeople, 'components' | 'limits' | 'reports'> | string => {
  const components: Record<string, ComponentSet> = {};
  for (const [id, m] of Object.entries(setModes.value)) if (m) components[id] = { on: m === 'on' || m === 'always-on', fixed: m.startsWith('always'), ...(addedHere.value[id] ?? from(forPeople.value?.components[id])) };
  const n = limitWorkspaces.value.trim();
  const gb = limitGb.value.trim();
  if (n && !/^\d+$/.test(n)) return T.limitNotNumber;
  if (gb && !(Number(gb) > 0)) return T.limitNotNumber;
  return { components, limits: { workspaces: n ? Number(n) : null, bytes: gb ? Math.round(Number(gb) * 1e9) : null }, ...(forPeople.value?.reports !== undefined ? { reports: peopleReports.value } : {}) };
});
const forPeopleDirty = computed(() => {
  const c = forPeopleChange.value;
  const f = forPeople.value;
  // How each is set; not where it is from, which a server before 1152 does not keep.
  const set = (of: Record<string, ComponentSet>) => Object.entries(of).map(([id, { on, fixed }]) => [id, on, fixed]);
  return typeof c !== 'string' && !!f && JSON.stringify({ ...c, components: set(c.components) }) !== JSON.stringify({ components: set(f.components), limits: f.limits, ...(f.reports !== undefined ? { reports: f.reports } : {}) });
});
/** Saved as it is changed (0947), after any save before it; nothing where it changes nothing or cannot be kept. */
function saveForPeople() {
  if (!owner.value) return;
  queued = queued.then(async () => {
    const c = forPeopleChange.value;
    if (typeof c === 'string' || !forPeopleDirty.value) return;
    const sent = JSON.stringify(c);
    try {
      const f = await props.hub.servers.setYourServerForPeople(props.server.key, c);
      // What was changed meanwhile kept, to be saved next.
      if (JSON.stringify(forPeopleChange.value) === sent) fillForPeople(f);
      else forPeople.value = f;
      tell('forPeople', T.savedNow);
    } catch (e) {
      tell('forPeople', '', e);
    }
  });
}
const error = shallowRef<unknown>(null);
/** Not reached as its settings were asked: shown once it is (the view asks again). */
const unreached = ref(false);
const busy = ref(false);
/** What was just done, said in the card it was done in (0722). */
const said = ref('');
/** The settings' cards are the first four. */
type Part = 'settings' | 'devices' | 'accounts' | 'mail' | 'people' | 'given' | 'forPeople' | 'standing';
type SettingsPart = 'settings' | 'devices' | 'accounts' | 'mail' | 'forPeople';
const saidIn = ref<Part>('settings');
const owner = computed(() => props.server.role === 'owner');

/** Who may use it as one of their devices (0950), besides people with accounts. */
type DevicesFor = NonNullable<YourServerSettings['devicesFor']>;
/** The form, as typed: set from what the server says. */
const form = ref({
  name: '',
  keepRemovedDays: 7,
  lookForUpdates: true,
  autoUpdate: false,
  reports: false,
  devicesFor: 'members' as DevicesFor,
  deviceMemory: 2048,
  accounts: false,
  accountDomains: '',
  accountsByInvitation: false,
  accountsKeepWorkspaces: false,
  mailFrom: '',
  smtpHost: '',
  smtpPort: 587,
  smtpUser: '',
  smtpPassword: '',
  smtpSecure: false,
});
const testTo = ref('');
type Form = typeof form.value;

function fill(s: YourServerSettings) {
  settings.value = s;
  form.value = formOf(s);
}

/** The form as the server says it. */
function formOf(s: YourServerSettings): Form {
  return {
    name: s.name ?? '',
    keepRemovedDays: s.keepRemovedDays,
    lookForUpdates: s.lookForUpdates !== false,
    autoUpdate: s.autoUpdate,
    reports: s.reports === true,
    devicesFor: s.devicesFor ?? 'members',
    deviceMemory: s.deviceMemory,
    accounts: s.accounts,
    accountDomains: s.accountDomains.join(', '),
    accountsByInvitation: s.accountsByInvitation,
    accountsKeepWorkspaces: s.accountsKeepWorkspaces,
    mailFrom: s.mailFrom ?? '',
    smtpHost: s.smtp?.host ?? '',
    smtpPort: s.smtp?.port ?? 587,
    smtpUser: s.smtp?.user ?? '',
    smtpPassword: '',
    smtpSecure: s.smtp?.secure ?? false,
  };
}

/** Saved: what the server says, but where a field was changed since it was sent, the change, to be saved next. */
function merge(s: YourServerSettings, sent: Form) {
  const fresh = formOf(s);
  const now = form.value;
  form.value = Object.fromEntries((Object.keys(fresh) as (keyof Form)[]).map((k) => [k, now[k] === sent[k] ? fresh[k] : now[k]])) as Form;
  settings.value = s;
}

onMounted(async () => {
  void props.hub.workspaces().then((l) => (mine.value = l?.workspaces ?? []), () => {});
  busy.value = true;
  try {
    const [s, a] = await Promise.all([props.hub.servers.yourServerSettings(props.server.key), props.hub.servers.yourServerAbout(props.server.key)]);
    fill(s);
    about.value = a;
    // Asked after: the request limit is per address.
    accounts.value = s.web ? await props.hub.servers.yourServerAccounts(props.server.key) : null;
    given.value = accounts.value?.on ? await props.hub.servers.yourServerGiven(props.server.key) : null;
    // What it sets for them (0699), with the components for you this app has.
    // For every server device here since 0950, not its accounts' people alone: refused by a server before, with accounts off.
    const f = s.web ? await props.hub.servers.yourServerForPeople(props.server.key).catch(() => null) : null;
    if (f) {
      personComponents.value = ((await props.hub.thisDevice.scopedFeatures().catch(() => null)) ?? []).filter((x) => x.scope === 'person' && !x.listedWith).sort((a, b) => a.label.localeCompare(b.label));
      addedHere.value = Object.fromEntries(((await props.hub.hostSettings.settings().catch(() => null))?.components ?? []).flatMap((c) => c.id ? [[c.id, {
        label: c.label,
        ...(c.source?.kind === 'git' ? { git: { url: c.source.url, branch: c.source.branch, ...(c.source.folder ? { folder: c.source.folder } : {}) } } : {}),
      }]] : []));
      fillForPeople(f);
    }
  } catch (e) {
    // Not reached (the hub's 502): the view's dot says so, with Check again, which asks for these again once it is.
    if (e instanceof ApiError && e.status === 502) {
      unreached.value = true;
      emit('unreached', e.message);
    } else error.value = e;
  } finally {
    busy.value = false;
  }
});

const fixed = (k: ServerSettingKey) => !!settings.value?.fixed.includes(k);
/** Changed only by its owner, and not where its command line set it. */
const locked = (k: ServerSettingKey) => restarting.value || !owner.value || fixed(k);

const domains = (text: string) => text.split(/[\s,]+/).map((d) => d.trim().toLowerCase()).filter(Boolean);

/** What the form changes, against what the server said: nothing where it changes nothing. */
const change = computed<YourServerSettingsChange>(() => {
  const s = settings.value;
  if (!s) return {};
  const f = form.value;
  const c: YourServerSettingsChange = {};
  const name = f.name.trim();
  if (!fixed('name') && name !== (s.name ?? '')) c.name = name || null;
  if (!fixed('keepRemovedDays') && f.keepRemovedDays !== s.keepRemovedDays && Number.isInteger(f.keepRemovedDays)) c.keepRemovedDays = f.keepRemovedDays;
  // Looking for updates (1147): none from a server before, which offers no switch.
  if (s.lookForUpdates !== undefined && !fixed('lookForUpdates') && f.lookForUpdates !== s.lookForUpdates) c.lookForUpdates = f.lookForUpdates;
  if (!fixed('autoUpdate') && f.autoUpdate !== s.autoUpdate) c.autoUpdate = f.autoUpdate;
  // Reports (0936): none from a server before, which offers no switch.
  if (s.reports !== undefined && f.reports !== s.reports) c.reports = f.reports;
  // Who may use it as a device (0950): none from a server before, which offers no choice.
  if (s.devicesFor !== undefined && !fixed('devicesFor') && f.devicesFor !== s.devicesFor) c.devicesFor = f.devicesFor;
  if (!fixed('deviceMemory') && f.deviceMemory !== s.deviceMemory && Number.isInteger(f.deviceMemory)) c.deviceMemory = f.deviceMemory;
  if (!fixed('accounts') && f.accounts !== s.accounts) c.accounts = f.accounts;
  if (!fixed('accountDomains') && domains(f.accountDomains).join(',') !== s.accountDomains.join(',')) c.accountDomains = domains(f.accountDomains);
  if (!fixed('accountsByInvitation') && f.accountsByInvitation !== s.accountsByInvitation) c.accountsByInvitation = f.accountsByInvitation;
  if (!fixed('accountsKeepWorkspaces') && f.accountsKeepWorkspaces !== s.accountsKeepWorkspaces) c.accountsKeepWorkspaces = f.accountsKeepWorkspaces;
  const mailFrom = f.mailFrom.trim();
  if (!fixed('mailFrom') && mailFrom !== (s.mailFrom ?? '')) c.mailFrom = mailFrom || null;
  if (!fixed('smtp')) {
    const host = f.smtpHost.trim();
    if (!host) {
      if (s.smtp) c.smtp = null;
    } else if (!Number.isInteger(f.smtpPort)) {
      // A port being typed: not saved till it is one.
    } else if (host !== s.smtp?.host || f.smtpPort !== s.smtp.port || f.smtpUser !== s.smtp.user || f.smtpSecure !== s.smtp.secure || f.smtpPassword) {
      c.smtp = { host, port: f.smtpPort, user: f.smtpUser, secure: f.smtpSecure, ...(f.smtpPassword ? { password: f.smtpPassword } : {}) };
    }
  }
  return c;
});
/** The card each setting is in. */
const PART_OF: Record<keyof YourServerSettingsChange, SettingsPart> = {
  name: 'settings', keepRemovedDays: 'settings', lookForUpdates: 'settings', autoUpdate: 'settings', reports: 'settings',
  devicesFor: 'devices', deviceMemory: 'devices',
  accounts: 'accounts', accountDomains: 'accounts', accountsByInvitation: 'accounts',
  // What each account starts with (0952): in New accounts.
  accountsKeepWorkspaces: 'forPeople',
  mailFrom: 'mail', smtp: 'mail',
};
/** What a card changes. */
const changeIn = (part: SettingsPart) =>
  Object.fromEntries(Object.entries(change.value).filter(([k]) => PART_OF[k as keyof YourServerSettingsChange] === part)) as YourServerSettingsChange;
/** Accounts cannot be turned on until Mail is set up, as the server would refuse them. */
const accountsNeedMail = computed(() => !!settings.value && !settings.value.accounts && !(settings.value.smtp && settings.value.mailFrom));
/**
 * Who can make an account (0952): no one (accounts off), those its owner invites, anyone at an allowed address, or
 * anyone (no addresses). Only the third has addresses: choosing another lets them go, as hidden they would still limit.
 */
type AccountsWho = 'none' | 'invited' | 'addresses' | 'anyone';
/** At an allowed address chosen, its addresses not given yet: nothing saved until they are, lest it open to anyone. */
const addressesToCome = ref(false);
const accountsWho = computed<AccountsWho>({
  get: () => {
    const f = form.value;
    if (addressesToCome.value) return 'addresses';
    if (!f.accounts) return 'none';
    if (f.accountsByInvitation) return 'invited';
    return domains(f.accountDomains).length ? 'addresses' : 'anyone';
  },
  set: (v) => {
    const f = form.value;
    addressesToCome.value = v === 'addresses' && !domains(f.accountDomains).length;
    if (addressesToCome.value) return;
    f.accounts = v !== 'none';
    if (v === 'none') return;
    f.accountsByInvitation = v === 'invited';
    if (v !== 'addresses') f.accountDomains = '';
  },
});
/** The allowed addresses changed: saved once there are some; emptied, they wait for others rather than open it to anyone. */
function addressesChanged() {
  const f = form.value;
  if (!domains(f.accountDomains).length) {
    addressesToCome.value = true;
    return;
  }
  addressesToCome.value = false;
  f.accounts = true;
  f.accountsByInvitation = false;
  void commit('accounts');
}

/** Saves one after another, each asking what is left to save as its turn comes. */
let queued: Promise<void> = Promise.resolve();

/** Said in the card it was done in (0722). */
function tell(part: Part, what: string, e: unknown = null) {
  saidIn.value = part;
  said.value = what;
  error.value = e;
}

/** A card's changes saved (0947), after any save before it; what it resolves to, whether the card has none left. */
function commit(part: SettingsPart): Promise<boolean> {
  const done = queued.then(async () => {
    if (!owner.value || !settings.value) return true;
    const c = changeIn(part);
    if (!Object.keys(c).length) return true;
    const sent = { ...form.value };
    try {
      const s = await props.hub.servers.setYourServerSettings(props.server.key, c);
      merge(s, sent);
      tell(part, Object.keys(c).some((k) => s.pending.includes(k as ServerSettingKey)) ? T.saved : T.savedNow);
      return true;
    } catch (e) {
      // Refused: a box put back, as it is not so; what was typed left, to be put right.
      const back = formOf(settings.value!) as Record<string, unknown>;
      const now = form.value as Record<string, unknown>;
      for (const k of Object.keys(c)) if (typeof back[k] === 'boolean') now[k] = back[k];
      tell(part, '', e);
      return false;
    }
  });
  queued = done.then(() => undefined);
  return done;
}

/** Every card's, and what it sets for people: as Enter is pressed, and as the view closes. */
function commitAll() {
  for (const p of ['settings', 'devices', 'accounts', 'mail', 'forPeople'] as const) void commit(p);
  if (forPeople.value) saveForPeople();
}
onBeforeUnmount(commitAll);

/** The Mail card is saved as a whole once focus leaves it (its server's parts go together). */
const mailCard = ref<HTMLElement | null>(null);
function leftMail() {
  // Asked once focus has moved: in WebKit a box clicked takes none, and the card's own box saves it then.
  setTimeout(() => {
    if (!mailCard.value?.contains(document.activeElement)) void commit('mail');
  });
}

async function act(fn: () => Promise<string | void>, part: Part = 'settings') {
  error.value = null;
  said.value = '';
  saidIn.value = part;
  busy.value = true;
  try {
    said.value = (await fn()) ?? '';
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

/** Mail saved, then tried. */
function testMail() {
  const to = testTo.value.trim();
  if (!to) return;
  void (async () => {
    if (!(await commit('mail'))) return;
    await act(async () => {
      await props.hub.servers.yourServerTestMail(props.server.key, to);
      return T.testSent(to);
    }, 'mail');
  })();
}

/**
 * Restarted from here, until it is back with its settings in effect (or has not come back): said beside the button,
 * with a running bar, where it is in view as it is clicked (what is said under the form may be scrolled out of it).
 */
const restarting = ref(false);
/** How the last restart from here went: back, or not within the time given. */
const restartSaid = ref('');
let gone = false;
onBeforeUnmount(() => {
  gone = true;
});

/** How long it is given to come back, and how often it is asked meanwhile. */
const BACK_WITHIN_MS = 120_000;
const ASK_EVERY_MS = 3_000;

/**
 * Restarted (0638), from the banner of what waits for a restart, or from How it stands (0951): said where it was pressed,
 * as the other may be scrolled out of view.
 */
async function restart(where: Part = 'settings') {
  if (!(await askConfirm(T.restartAsk(props.server.name), T.restart.replace(/…$/, '')))) return;
  // What is being saved, saved first, to be in effect as it starts.
  await queued;
  const name = !!settings.value?.pending.includes('name');
  const startedBefore = about.value?.started;
  begin(where);
  restarting.value = true;
  try {
    await props.hub.servers.restartYourServer(props.server.key);
    emit('restarted', name);
    const back = await backAfter(startedBefore);
    if (gone) return;
    tellBack(back ? T.restarted(props.server.name) : T.restartLate(props.server.name), where);
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
    restarting.value = false;
  }
}

/** Updating (0951): the release being downloaded and put in place, until the server answers; then restarting, as above. */
const updatingTo = ref<string | null>(null);
const updating = ref(false);
/** It can be updated from here: to the newer release it said, or, where it does not look on its own (1147), to whatever it finds. */
const updatable = computed(() => !!about.value?.canUpdate && !about.value.placed && (!!about.value.newer || settings.value?.lookForUpdates === false));

/**
 * Updated to the latest release (0951), its owner's: downloaded and put in place by the server, then restarted to where
 * its service starts it again, and waited for as a restart is; by hand, said to be ready for its next start.
 */
async function update() {
  const a = about.value;
  if (!a || !updatable.value) return;
  if (!(await askConfirm(a.newer ? T.updateAsk(props.server.name, a.newer, a.service) : T.updateLookAsk(props.server.name, a.service), T.updateButton))) return;
  await queued;
  const name = !!settings.value?.pending.includes('name');
  begin('standing');
  updatingTo.value = a.newer ?? null;
  updating.value = true;
  try {
    const r = await props.hub.servers.updateYourServer(props.server.key);
    updating.value = false;
    if (!r.version) {
      said.value = T.updateLatest;
      about.value = await props.hub.servers.yourServerAbout(props.server.key).catch(() => about.value);
      return;
    }
    // By hand: in place, for its next start (How it stands says so).
    if (!r.restarting) {
      about.value = await props.hub.servers.yourServerAbout(props.server.key).catch(() => about.value);
      return;
    }
    restarting.value = true;
    emit('restarted', name);
    const back = await backAfter(a.started);
    if (gone) return;
    if (back?.release) emit('updated', back.release);
    tellBack(back ? T.updated(props.server.name, back.release ?? r.version) : T.restartLate(props.server.name), 'standing');
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
    restarting.value = false;
    updating.value = false;
  }
}

/** Something begun in a part: what was said before cleared, and the view busy until it is done. */
function begin(where: Part) {
  error.value = null;
  said.value = '';
  saidIn.value = where;
  restartSaid.value = '';
  busy.value = true;
}

/** How a restart went, said where it was pressed: at the top of its settings, or under How it stands. */
function tellBack(text: string, where: Part) {
  if (where === 'settings') restartSaid.value = text;
  else said.value = text;
}

/**
 * Back once it says it started since `before`: it answers for a moment before it stops, as it was. Its settings, and its
 * accounts, asked again then. Null where it is not back within the time given.
 */
async function backAfter(before: number | undefined): Promise<YourServerAbout | null> {
  const until = Date.now() + BACK_WITHIN_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, ASK_EVERY_MS));
    if (gone) return null;
    const a = await props.hub.servers.yourServerAbout(props.server.key).catch(() => null);
    if (!a || a.started === before) continue;
    about.value = a;
    const s = await props.hub.servers.yourServerSettings(props.server.key).catch(() => null);
    if (s) fill(s);
    if (s?.web) accounts.value = await props.hub.servers.yourServerAccounts(props.server.key).catch(() => accounts.value);
    return a;
  }
  return null;
}

type Held = YourServerAbout['workspaces'][number];
/** This device's workspaces, by which a server's are named: a sealed one's name the server cannot read ("Shared workspace"). */
const mine = shallowRef<HubWorkspace[]>([]);
const nameOf = (w: Held) => (w.settingsOf !== undefined ? T.settingsOf(w.settingsOf) : w.workspace && mine.value.find((h) => h.workspace === w.workspace)?.name) || w.name;
/** Those it is in first, the latest work first; then those taken out, opening or waiting. */
const heldShown = computed(() => [...(about.value?.workspaces ?? [])].sort((a, b) =>
  Number(b.in) - Number(a.in) || (b.lastBrought ?? 0) - (a.lastBrought ?? 0) || nameOf(a).localeCompare(nameOf(b))));
/** The room its workspaces take in all, where it says. */
const heldBytes = computed(() => {
  const sizes = (about.value?.workspaces ?? []).filter((w) => w.in && w.bytes !== null).map((w) => w.bytes!);
  return sizes.length ? sizes.reduce((n, b) => n + b, 0) : null;
});

async function leave(w: Held) {
  if (!(await askConfirm(T.leaveAsk(nameOf(w), props.server.name), T.leave.replace(/…$/, ''), true))) return;
  void act(async () => {
    await props.hub.servers.yourServerLeave(props.server.key, w.id);
    // Said by its row, gone or taken out, not by a line below them all (0876: said where it happens).
    about.value = await props.hub.servers.yourServerAbout(props.server.key).catch(() => about.value);
  }, 'standing');
}

/** Someone invited (0642): mailed a link that opens Kuraa with their address and name filled in. */
function invite() {
  const email = newEmail.value.trim();
  if (!email) return;
  void act(async () => {
    const i = await props.hub.servers.inviteToYourServer(props.server.key, email, newName.value.trim(), newBrings.value);
    accounts.value = await props.hub.servers.yourServerAccounts(props.server.key).catch(() => accounts.value);
    if (newBrings.value.length) given.value = await props.hub.servers.yourServerGiven(props.server.key).catch(() => given.value);
    newEmail.value = '';
    newName.value = '';
    newBrings.value = [];
    adding.value = false;
    return T.invited(i.email);
  }, 'people');
}

function invitation(i: YourServerInvitation, act_: 'resend' | 'cancel') {
  void act(async () => {
    await props.hub.servers.yourServerInvitation(props.server.key, i.email, act_);
    accounts.value = await props.hub.servers.yourServerAccounts(props.server.key).catch(() => accounts.value);
    return act_ === 'resend' ? T.invited(i.email) : T.inviteCancelled(i.email);
  }, 'people');
}

/** Addresses or domains typed, by commas, spaces or lines. */
const listOf = (typed: string) => typed.split(/[\s,;]+/).map((x) => x.trim().replace(/^@/, '').toLowerCase()).filter(Boolean);

async function openGive() {
  giving.value = true;
  giveWhat.value = '';
  giveDomains.value = '';
  giveEmails.value = '';
  giveKept.value = false;
  const list = await props.hub.workspaces().catch(() => null);
  const already = new Set(given.value?.map((g) => g.workspace));
  here.value = (list?.workspaces ?? []).filter((w) => !w.error && !w.copy && !(w.workspace && already.has(w.workspace)));
}

/** A workspace given (0698): to people at the domains or addresses typed, kept or not. */
function give() {
  const w = here.value.find((x) => x.id === giveWhat.value);
  if (!w) return;
  const domains = listOf(giveDomains.value);
  const emails = listOf(giveEmails.value);
  void act(async () => {
    given.value = await props.hub.servers.giveFromYourServer(props.server.key, w.id, { domains, emails, kept: giveKept.value });
    giving.value = false;
    return T.givenSaid(w.name);
  }, 'given');
}

async function ungive(g: YourServerGiven) {
  if (!(await askConfirm(T.ungiveAsk(g.name, props.server.name), T.ungive.replace(/…$/, ''), true))) return;
  void act(async () => {
    given.value = await props.hub.servers.ungiveFromYourServer(props.server.key, g.workspace);
    return T.ungivenSaid(g.name);
  }, 'given');
}

/** Whom a workspace is given to, said in a line. */
const whomOf = (g: YourServerGiven) => [...g.domains.map((d) => `@${d}`), ...g.emails].join(', ') || T.givenInvitedOnly;

/** Why a setting cannot be changed here, where it cannot. */
function whyFixed(k: ServerSettingKey): string | null {
  if (!fixed(k)) return null;
  if (k === 'autoUpdate') return settings.value?.released ? T.autoUpdateNotOffered : T.fromRepository;
  return T.fixed;
}

const keyName = (k: ServerSettingKey) => T.keys[k];
/** Settings by their names, each once: two are said as one (who can make an account: on, by invitation). */
const keyNames = (ks: readonly ServerSettingKey[]) => [...new Set(ks.map(keyName))];
/** Those its command line set, said once above the form: updating itself and accounts have notes of their own. */
const shownFixed = computed(() => (['name', 'keepRemovedDays', ...(settings.value?.web ? ['devicesFor', 'deviceMemory'] : []), 'lookForUpdates'] as ServerSettingKey[]).filter(fixed));
</script>

<template>
  <!-- Its settings, its people and how it stands (0638, 0642, 0698, 0699), each part a card under a heading (0722). -->
  <div class="your-server-settings" :data-testid="`your-server-settings-panel:${server.key}`">
    <!-- Saved and waiting for a restart (0947): a banner at the top of the server's view, never scrolled out of it, with
         Restart… where a service runs it. Updating (0951), said there too, as long as it takes. -->
    <Teleport v-if="settings && (restarting || updating || settings.pending.length)" to="#your-server-banner" defer>
      <div class="menu-actions your-server-actions" role="status" data-testid="your-server-restart-banner">
        <template v-if="updating">
          <button type="button" disabled data-testid="your-server-update-running">{{ T.updatingButton }}</button>
          <span class="signing-out-bar" aria-hidden="true" />
          <span class="muted" data-testid="your-server-updating">{{ T.updating(updatingTo) }}</span>
        </template>
        <template v-else-if="restarting">
          <button type="button" disabled data-testid="your-server-restart">{{ T.restartingButton }}</button>
          <span class="signing-out-bar" aria-hidden="true" />
          <span class="muted" data-testid="your-server-restarting">{{ T.restarting }}</span>
        </template>
        <template v-else>
          <span data-testid="your-server-settings-pending">
            {{ T.pending(keyNames(settings.pending)) }}<template v-if="owner && !settings.canRestart"> {{ T.restartByHand }}</template>
          </span>
          <button v-if="owner && settings.canRestart" type="button" :disabled="busy" data-testid="your-server-restart" @click="restart()">{{ T.restart }}</button>
        </template>
      </div>
    </Teleport>
    <!-- The settings' cards, each setting saved as it is changed (0947); Enter saves them all. -->
    <form class="your-server-settings-cards" @submit.prevent="commitAll">
      <section class="settings-part">
        <fieldset class="pref-group">
          <legend>{{ S.yourServers.settingsHeading }}</legend>
          <p v-if="!owner" class="muted">{{ T.aboutAdmin }}</p>
          <p v-if="restartSaid && !restarting && !settings?.pending.length" class="muted" role="status" data-testid="your-server-restarted">{{ restartSaid }}</p>
          <p v-if="!settings && busy" class="muted">{{ S.yourServers.peopleLoading }}</p>
          <p v-else-if="!settings && unreached" class="muted" data-testid="your-server-settings-unreached">{{ S.yourServers.shownOnceReached }}</p>
          <ErrorBanner v-else-if="!settings && error" :error="error" inline />
          <template v-if="settings">
            <p v-if="shownFixed.length" class="muted components-note" data-testid="your-server-settings-fixed">{{ T.fixedList(shownFixed.map(keyName)) }}</p>
            <label class="field" :title="whyFixed('name') ?? T.nameAbout">
              <span>{{ T.name }}</span>
              <input v-model="form.name" maxlength="80" :placeholder="T.namePlaceholder" :disabled="locked('name')" data-testid="your-server-setting-name" @change="commit('settings')">
            </label>
            <label class="field" :title="whyFixed('keepRemovedDays') ?? undefined">
              <span>{{ T.keepRemovedDays }}</span>
              <input v-model.number="form.keepRemovedDays" type="number" min="0" max="3650" step="1" :disabled="locked('keepRemovedDays')" data-testid="your-server-setting-keep" @change="commit('settings')">
            </label>
            <label v-if="settings.released && settings.lookForUpdates !== undefined" class="check" :title="whyFixed('lookForUpdates') ?? T.lookForUpdatesAbout">
              <input v-model="form.lookForUpdates" type="checkbox" :disabled="locked('lookForUpdates')" data-testid="your-server-setting-look" @change="commit('settings')">
              {{ T.lookForUpdates }}
            </label>
            <!-- Not without looking (1147). -->
            <label v-if="form.lookForUpdates" class="check" :title="whyFixed('autoUpdate') ?? T.autoUpdateAbout">
              <input v-model="form.autoUpdate" type="checkbox" :disabled="locked('autoUpdate')" data-testid="your-server-setting-update" @change="commit('settings')">
              {{ T.autoUpdate }}
            </label>
            <p v-if="form.lookForUpdates && whyFixed('autoUpdate')" class="muted components-note">{{ whyFixed('autoUpdate') }}</p>
            <!-- Reports (0936): taken at its web side, in effect at once. -->
            <label v-if="settings.web && settings.reports !== undefined" class="check" :title="T.reportsAbout">
              <input v-model="form.reports" type="checkbox" :disabled="!owner" data-testid="your-server-setting-reports" @change="commit('settings')">
              {{ T.reports }}
            </label>
            <details v-if="settings.changes.length" class="your-server-changes">
              <summary>{{ T.changes }}</summary>
              <ul>
                <li v-for="(c, i) in settings.changes" :key="i">{{ T.changed(c.by.name, time(new Date(c.at).toISOString()), keyNames(c.what)) }}</li>
              </ul>
            </details>
          </template>
          <template v-if="saidIn === 'settings' && settings">
            <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
            <ErrorBanner v-if="error" :error="error" inline />
          </template>
        </fieldset>
      </section>

      <template v-if="settings">
        <section class="settings-part">
          <fieldset class="pref-group">
            <legend>{{ T.accounts }}</legend>
            <p v-if="!settings.web" class="muted components-note">{{ T.noWeb }}</p>
            <template v-else>
              <p v-if="fixed('accounts')" class="muted components-note">{{ T.accountsFixed }}</p>
              <!-- Who can make an account (0952), as User Login says who can use it from a browser. -->
              <label class="field">
                <span>{{ T.accountsWho }}</span>
                <select v-model="accountsWho" :disabled="locked('accounts')" data-testid="your-server-setting-accounts" @change="commit('accounts')">
                  <option value="none">{{ T.accountsWhoChoices.none }}</option>
                  <option value="invited" :disabled="accountsNeedMail">{{ T.accountsWhoChoices.invited }}</option>
                  <option value="addresses" :disabled="accountsNeedMail">{{ T.accountsWhoChoices.addresses }}</option>
                  <option value="anyone" :disabled="accountsNeedMail">{{ T.accountsWhoChoices.anyone }}</option>
                </select>
              </label>
              <p v-if="owner && accountsNeedMail && !fixed('accounts')" class="muted components-note" data-testid="your-server-accounts-need-mail">{{ T.accountsNeedMail }}</p>
              <label v-if="accountsWho === 'addresses'" class="field">
                <span>{{ T.accountDomains }}</span>
                <input v-model="form.accountDomains" :placeholder="T.accountDomainsPlaceholder" :disabled="locked('accountDomains')" autocapitalize="off" spellcheck="false" data-testid="your-server-setting-domains" @change="addressesChanged">
              </label>
              <p v-if="form.accounts && settings.accountsRecovery === false" class="muted components-note" data-testid="your-server-no-recovery">{{ T.noRecoveryKey }}<HelpTip :text="T.noRecoveryKeyAbout" :about="T.noRecoveryKey" /></p>
            </template>
            <template v-if="saidIn === 'accounts'">
              <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
              <ErrorBanner v-if="error" :error="error" inline />
            </template>
          </fieldset>
        </section>

        <section class="settings-part">
          <fieldset class="pref-group">
            <legend>{{ T.serverDevices }}</legend>
            <p v-if="!settings.web" class="muted components-note">{{ T.noWeb }}</p>
            <template v-else>
              <!-- Who may use it as one of their devices (0950); people with accounts are Accounts'. -->
              <label v-if="settings.devicesFor !== undefined" class="field" :title="whyFixed('devicesFor') ?? undefined">
                <span>{{ T.devicesFor }}</span>
                <select v-model="form.devicesFor" :disabled="locked('devicesFor')" data-testid="your-server-setting-devices-for" @change="commit('devices')">
                  <!-- Anyone using Kuraa only where the server understands it (0.37); one before refuses it. -->
                  <option v-if="settings.devicesForAnyone || settings.devicesFor === 'anyone'" value="anyone">{{ T.devicesForChoices.anyone }}</option>
                  <option value="members">{{ T.devicesForChoices.members }}</option>
                  <option value="admins">{{ T.devicesForChoices.admins }}</option>
                  <option value="none">{{ settings.accounts ? T.devicesForAccountsOnly : T.devicesForChoices.none }}</option>
                </select>
              </label>
              <!-- People with accounts always can (0950): said where accounts are on, unless the choice already says it. -->
              <p v-if="settings.devicesFor !== undefined && settings.accounts && form.devicesFor !== 'none'" class="muted components-note" data-testid="your-server-devices-accounts-too">{{ T.devicesForAccountsToo }}</p>
              <label class="field" :title="whyFixed('deviceMemory') ?? T.deviceMemoryAbout">
                <span>{{ T.deviceMemory }}</span>
                <input v-model.number="form.deviceMemory" type="number" min="256" max="65536" step="256" :disabled="locked('deviceMemory')" data-testid="your-server-setting-device-memory" @change="commit('devices')">
              </label>
            </template>
            <template v-if="saidIn === 'devices'">
              <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
              <ErrorBanner v-if="error" :error="error" inline />
            </template>
          </fieldset>
        </section>

        <!-- The mail accounts are sent by: only where people sign in from a browser. Saved as a whole as focus leaves it. -->
        <section v-if="settings.web" class="settings-part">
          <fieldset ref="mailCard" class="pref-group" @focusout="leftMail">
            <legend>{{ T.mail }}</legend>
            <label class="field">
              <span>{{ T.mailFrom }}</span>
              <input v-model="form.mailFrom" :placeholder="T.mailFromPlaceholder" :disabled="locked('mailFrom')" autocapitalize="off" spellcheck="false" data-testid="your-server-setting-mail-from">
            </label>
            <div class="your-server-smtp">
              <label class="field">
                <span>{{ T.smtpHost }}</span>
                <input v-model="form.smtpHost" :placeholder="T.smtpHostPlaceholder" :disabled="locked('smtp')" autocapitalize="off" spellcheck="false" data-testid="your-server-setting-smtp-host">
              </label>
              <label class="field">
                <span>{{ T.smtpPort }}</span>
                <input v-model.number="form.smtpPort" type="number" min="1" max="65535" :disabled="locked('smtp')" data-testid="your-server-setting-smtp-port">
              </label>
              <label class="field">
                <span>{{ T.smtpUser }}</span>
                <input v-model="form.smtpUser" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="locked('smtp')" data-testid="your-server-setting-smtp-user">
              </label>
              <label class="field">
                <span>{{ T.smtpPassword }}</span>
                <input v-model="form.smtpPassword" type="password" autocomplete="new-password" :placeholder="settings.smtp?.password ? T.smtpPasswordKept : ''" :title="settings.smtp?.password ? T.smtpPasswordAbout : undefined" :disabled="locked('smtp')" data-testid="your-server-setting-smtp-password">
              </label>
            </div>
            <label class="check" :title="T.smtpSecureAbout">
              <input v-model="form.smtpSecure" type="checkbox" :disabled="locked('smtp')" data-testid="your-server-setting-smtp-secure" @change="leftMail">
              {{ T.smtpSecure }}
            </label>
            <div v-if="owner && form.smtpHost.trim() && form.mailFrom.trim()" class="your-server-test-mail">
              <label class="field">
                <span>{{ T.testTo }}</span>
                <input v-model="testTo" type="email" :placeholder="T.testToPlaceholder" :disabled="busy" data-testid="your-server-test-to">
              </label>
              <button type="button" :disabled="busy || !testTo.trim()" data-testid="your-server-test-mail" @click="testMail">{{ T.testMail }}</button>
            </div>
            <template v-if="saidIn === 'mail'">
              <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
              <ErrorBanner v-if="error" :error="error" inline />
            </template>
          </fieldset>
        </section>

      </template>
    </form>

    <!-- Its accounts and invitations (0642). -->
    <section v-if="accounts" class="settings-part">
      <fieldset class="pref-group">
        <legend>{{ T.people }}</legend>
        <p v-if="!accounts.on" class="muted components-note">{{ T.accountsOff }}</p>
        <template v-else>
          <p v-if="!accounts.accounts.length && !accounts.invitations.length" class="muted">{{ T.noAccounts }}</p>
          <ul class="your-server-workspaces" data-testid="your-server-accounts">
            <li v-for="a in accounts.accounts" :key="a.email" :data-testid="`your-server-account:${a.email}`">
              <span>{{ a.name }} <span class="muted">{{ a.email }}</span></span>
              <span class="muted">{{ T.accountLine(a.devices, a.passkeys, ago(a.made)) }}</span>
            </li>
            <li v-for="i in accounts.invitations" :key="i.email" :data-testid="`your-server-invitation:${i.email}`">
              <span>{{ i.name || i.email }} <span v-if="i.name" class="muted">{{ i.email }}</span></span>
              <span class="muted">{{ i.expires > Date.now() ? T.invitedLine(i.by.name, ago(i.made)) : T.invitationOver }}</span>
              <template v-if="owner">
                <button type="button" :disabled="busy" :data-testid="`your-server-invite-again:${i.email}`" @click="invitation(i, 'resend')">{{ T.inviteAgain }}</button>
                <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-invite-cancel:${i.email}`" @click="invitation(i, 'cancel')">{{ T.inviteCancel }}</button>
              </template>
            </li>
          </ul>
          <form v-if="owner && adding" class="your-server-settings-form" data-testid="your-server-invite-form" @submit.prevent="invite">
            <label class="field">
              <span>{{ T.addEmail }}</span>
              <input v-model="newEmail" type="email" autocapitalize="off" spellcheck="false" :disabled="busy" data-testid="your-server-invite-email">
            </label>
            <label class="field">
              <span>{{ T.addName }}</span>
              <input v-model="newName" maxlength="200" :disabled="busy" data-testid="your-server-invite-name">
            </label>
            <fieldset v-if="given?.length" class="field">
              <legend>{{ T.addBrings }}</legend>
              <label v-for="g in given" :key="g.workspace" class="check">
                <input v-model="newBrings" type="checkbox" :value="g.workspace" :disabled="busy" :data-testid="`your-server-invite-brings:${g.name}`">
                {{ g.name }}
              </label>
            </fieldset>
            <div class="menu-actions">
              <button type="button" :disabled="busy" @click="adding = false">{{ S.common.cancel }}</button>
              <button type="submit" class="primary" :disabled="busy || !newEmail.trim()" data-testid="your-server-invite-send">{{ T.addSend }}</button>
            </div>
          </form>
          <div v-else-if="owner" class="menu-actions">
            <button type="button" :disabled="busy" data-testid="your-server-add-person" @click="adding = true">{{ T.addPerson }}</button>
          </div>
        </template>
        <template v-if="saidIn === 'people'">
          <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
          <ErrorBanner v-if="error" :error="error" inline />
        </template>
      </fieldset>
    </section>

    <!-- New accounts (0952): what each starts with; what it sets for the people using it (0699), on every server device here
         too (0950), and in its accounts' people's apps. Where accounts are off, its components alone. -->
    <section v-if="forPeople" class="settings-part">
      <fieldset class="pref-group">
        <legend>{{ accounts?.on ? T.newAccounts : T.forPeople }}</legend>
        <form class="your-server-settings-form" data-testid="your-server-for-people" @submit.prevent="saveForPeople">
          <!-- Their workspaces kept here too (0697): a setting of the server's, saved as it is ticked, in effect once it restarts. -->
          <label v-if="accounts?.on && settings" class="check" :title="T.keepWorkspacesAbout">
            <input v-model="form.accountsKeepWorkspaces" type="checkbox" :disabled="locked('accountsKeepWorkspaces')" data-testid="your-server-setting-keep-workspaces" @change="commit('forPeople')">
            {{ T.keepWorkspaces }}
          </label>
          <!-- A row for each component is many windows high: folded, its line saying how many are set (0722). -->
          <details class="your-server-for-people-list">
            <summary data-testid="your-server-for-people-summary">{{ T.componentsSet(personComponents.filter((c) => setModes[c.id]).length, personComponents.length) }}</summary>
            <table class="your-server-for-people">
              <tbody>
                <tr v-for="c in personComponents" :key="c.id" :data-testid="`your-server-for-people:${c.id}`">
                  <th scope="row">{{ c.label }}</th>
                  <td>
                    <select v-model="setModes[c.id]" :disabled="!owner" @change="saveForPeople" :aria-label="T.setModeFor(c.label)" :data-testid="`your-server-set:${c.id}`">
                      <option value="">{{ T.setModes.chosen(c.onByDefault === true) }}</option>
                      <option value="on">{{ T.setModes.on }}</option>
                      <option value="off">{{ T.setModes.off }}</option>
                      <option value="always-on">{{ T.setModes.alwaysOn }}</option>
                      <option value="always-off">{{ T.setModes.alwaysOff }}</option>
                    </select>
                  </td>
                </tr>
              </tbody>
            </table>
          </details>
          <!-- Limits on what it keeps of people with accounts (0697). -->
          <template v-if="accounts?.on">
          <label class="field">
            <span>{{ T.limitWorkspaces }}</span>
            <input v-model="limitWorkspaces" inputmode="numeric" :placeholder="T.noLimit" :disabled="!owner" data-testid="your-server-limit-workspaces" @change="saveForPeople">
          </label>
          <label class="field">
            <span>{{ T.limitRoom }}</span>
            <input v-model="limitGb" inputmode="decimal" :placeholder="T.noLimit" :disabled="!owner" data-testid="your-server-limit-room" @change="saveForPeople">
          </label>
          </template>
          <!-- Their reports sent here (0936): where theirs go unless they say otherwise; while it takes reports. -->
          <label v-if="forPeople.reports !== undefined && settings?.reports" class="check">
            <input v-model="peopleReports" type="checkbox" :disabled="!owner" data-testid="your-server-for-people-reports" @change="saveForPeople">
            {{ T.forPeopleReports }}
          </label>
          <p v-if="typeof forPeopleChange === 'string'" class="muted" role="alert">{{ forPeopleChange }}</p>
        </form>
        <template v-if="saidIn === 'forPeople'">
          <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
          <ErrorBanner v-if="error" :error="error" inline />
        </template>
      </fieldset>
    </section>


    <!-- The workspaces it gives its accounts' people (0698). -->
    <section v-if="accounts?.on && given" class="settings-part">
      <fieldset class="pref-group">
        <legend>{{ T.given }}<HelpTip :text="T.givenAbout" :about="T.given" /></legend>
        <ul v-if="given.length" class="your-server-workspaces" data-testid="your-server-given">
          <li v-for="g in given" :key="g.workspace" :data-testid="`your-server-given:${g.name}`">
            <span>{{ g.name }} <span class="muted">{{ whomOf(g) }}</span></span>
            <span class="muted">{{ T.givenLine(g.kept, g.left, g.people, g.by.name) }}</span>
            <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-ungive:${g.name}`" @click="ungive(g)">{{ T.ungive }}</button>
          </li>
        </ul>
        <form v-if="giving" class="your-server-settings-form" data-testid="your-server-give-form" @submit.prevent="give">
          <label class="field">
            <span>{{ T.giveWhat }}</span>
            <select v-model="giveWhat" :disabled="busy" data-testid="your-server-give-workspace">
              <option value="" disabled>{{ T.giveChoose }}</option>
              <option v-for="w in here" :key="w.id" :value="w.id">{{ w.name }}</option>
            </select>
          </label>
          <label class="field">
            <span>{{ T.giveDomains }}</span>
            <input v-model="giveDomains" autocapitalize="off" spellcheck="false" :placeholder="T.giveDomainsExample" :disabled="busy" data-testid="your-server-give-domains">
          </label>
          <label class="field">
            <span>{{ T.giveEmails }}</span>
            <input v-model="giveEmails" autocapitalize="off" spellcheck="false" :disabled="busy" data-testid="your-server-give-emails">
          </label>
          <p class="muted components-note">{{ T.giveWhomAbout }}</p>
          <label class="check" :title="T.giveKeptAbout">
            <input v-model="giveKept" type="checkbox" :disabled="busy" data-testid="your-server-give-kept">
            {{ T.giveKept }}
          </label>
          <div class="menu-actions">
            <button type="button" :disabled="busy" @click="giving = false">{{ S.common.cancel }}</button>
            <button type="submit" class="primary" :disabled="busy || !giveWhat" data-testid="your-server-give-send">{{ T.giveSend }}</button>
          </div>
        </form>
        <div v-else class="menu-actions">
          <button type="button" :disabled="busy" data-testid="your-server-give" @click="openGive">{{ T.give }}</button>
        </div>
        <template v-if="saidIn === 'given'">
          <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
          <ErrorBanner v-if="error" :error="error" inline />
        </template>
      </fieldset>
    </section>

    <section v-if="about" class="settings-part">
      <fieldset class="pref-group">
        <legend>{{ T.standing }}</legend>
        <!-- Facts with names, not one run-on line (2026-12-21). -->
        <dl class="your-server-facts" data-testid="your-server-about">
          <div><dt>{{ T.version }}</dt><dd>{{ T.release(about.release) }}</dd></div>
          <div><dt>{{ T.started }}</dt><dd>{{ T.startedWhen(ago(about.started), about.service) }}</dd></div>
          <div v-if="about.disk"><dt>{{ T.diskLabel }}</dt><dd>{{ T.disk(S.images.bytes(about.disk.free), S.images.bytes(about.disk.total)) }}</dd></div>
        </dl>
        <!-- A newer release (0951), or one ready for its next start; Update… and Restart… for its owner, where they work. -->
        <p v-if="about.placed" class="menu-facts" data-testid="your-server-placed">
          {{ T.placed(about.placed) }}<template v-if="owner && !about.service"> {{ T.restartByHand }}</template>
        </p>
        <p v-else-if="about.newer" class="menu-facts" data-testid="your-server-newer">
          {{ T.newer(about.newer) }}<template v-if="about.notes && /^https:\/\//.test(about.notes)">{{ ' ' }}<a :href="about.notes" target="_blank" rel="noopener noreferrer" data-testid="your-server-notes">{{ T.notes }}</a></template><template v-if="owner && !about.canUpdate"> {{ T.updateByHand }}</template>
        </p>
        <div v-if="owner && (updatable || (about.service && !settings?.pending.length))" class="menu-actions">
          <button v-if="updatable" type="button" :class="{ primary: about.newer }" :disabled="busy" data-testid="your-server-update" @click="update">{{ T.update }}</button>
          <button v-if="about.service && !settings?.pending.length" type="button" :disabled="busy" data-testid="your-server-restart-now" @click="restart('standing')">{{ T.restart }}</button>
        </div>
        <p v-if="!about.workspaces.length" class="muted">{{ T.noWorkspaces }}</p>
        <template v-else>
          <h4 class="your-server-workspaces-head">{{ T.heldWorkspaces(about.workspaces.length, heldBytes !== null ? S.images.bytes(heldBytes) : null) }}</h4>
          <!-- Each by the name this device knows it by, its size to the right, how it syncs beneath; Let go… small, at its end. -->
          <ul class="your-server-workspaces">
            <li v-for="w in heldShown" :key="w.id" :data-testid="`your-server-workspace:${w.name}`">
              <div class="your-server-workspace-head">
                <span class="your-server-workspace-name">{{ nameOf(w) }}</span>
                <span v-if="w.in && w.bytes !== null" class="muted" :title="T.sizeAbout">{{ S.images.bytes(w.bytes) }}</span>
                <button v-if="owner && !w.out" type="button" class="danger" :disabled="busy" :data-testid="`your-server-leave:${w.name}`" @click="leave(w)">{{ T.leave }}</button>
              </div>
              <span class="muted"><template v-if="w.whose">{{ w.whose }} · </template>{{ w.in ? T.workspaceLine(w.online, w.devices, w.lastBrought ? ago(w.lastBrought) : null) : T.notIn(w) }}</span>
            </li>
          </ul>
        </template>
        <template v-if="saidIn === 'standing'">
          <p v-if="said" class="muted" role="status" data-testid="your-server-settings-said">{{ said }}</p>
          <ErrorBanner v-if="error" :error="error" inline />
        </template>
      </fieldset>
    </section>
  </div>
</template>
