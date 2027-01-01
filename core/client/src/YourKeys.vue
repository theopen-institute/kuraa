<script setup lang="ts">
// Your keys, in Settings › You (decision 0433): who you are here and on which devices, and the acts that change that,
// kept apart from the rest of You. In the order people come to them:
//
// - on a device removed from another of yours: that it was, and Sign in again (the words, your identity or your
//   recovery key), which gives it a new key and brings its workspaces back;
// - your devices, by name, this one first, each other with when it was last seen; each row opens the device's own view
//   (0767), as a person's in People does: its key's first digits, its browsers, Remove… (RemoveDeviceDialog: one act,
//   asked, named), and for this device what it signed; Add a device…, a subpanel with a way back, the rest of You hidden
//   meanwhile (`sub`), which asks where (0435): another computer or phone (your identity copied or shown as words,
//   0171), or a browser on a server (its sign-in approved here, 0170; the server made one of your devices, by name for
//   yours with a role, else by its address: 0912, SignInOnServer), shown then as one row, the server's, with the
//   browsers signing in there within it (0533: yourDevices.ts), its view offering Another browser… (Add a device… again);
//   Sign out of this device… (0402) not here but beside You's name (0772: SettingsWindow); who else is signed in here,
//   and signing someone in beside you, not here either (0690: the People menu);
// - Your identity, beneath them (0484): its name and where it is kept (0772), its (?) saying its key's first
//   digits and, once saved, your recovery key's state (0767); a warning while that key is here only; Move your
//   identity…, to another device or to a server account, one subpanel (0767); then Recovery options…, a dialog (0759:
//   IdentityTroubleDialog) asking what happened and doing it; folded, signing in here as you from another device (only
//   where this device has no identity yet).
//
// A browser signed in to a server (0170) shows whom it is signed in as there, with its own sign-in and sign out. Kept by
// the host where it listens only on this computer (0047); where it does not, only a server device's part is shown.
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { HostApi } from './api.js';
import { ensureIdentity, personShellFor } from './hostPerson.js';
import type { Settings } from './settings.js';
import type { DeviceAsking, PersonInfo, PersonShell, ServerAccountInfo, Shell } from './shell.js';
import { ago, longUnused } from './labels.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import { devicesWithBrowsers, identityHolder, serverOf, type BrowserRow, type DeviceRow, type KeyRow } from './yourDevices.js';
import AccountPasskeys from './AccountPasskeys.vue';
import HelpTip from './HelpTip.vue';
import LostCredentials from './LostCredentials.vue';
import type { HubApi, PeopleHere } from './hubApi.js';
import type { SucceedsInfo } from '@kuraa-writer/core-routes';
import { switchPerson } from './people.js';
import PairingCode from './PairingCode.vue';
import IdentityTroubleDialog from './IdentityTroubleDialog.vue';
import ClaimOwnershipDialog from './ClaimOwnershipDialog.vue';
import RemoveDeviceDialog from './RemoveDeviceDialog.vue';
import ServerAccount from './ServerAccount.vue';
import SignInOnServer from './SignInOnServer.vue';
import SubpanelLink from './SubpanelLink.vue';
import SignedByDevice from './SignedByDevice.vue';
import type { YouPlace } from './settingsWindow.js';

const props = defineProps<{
  api: HostApi;
  /** The hub, for this device's name (0332) and its people (0402), where the shell runs it. */
  hub?: HubApi;
  shell: Shell;
  settings: Settings;
  /** This device's name, as You's field says (0332). */
  deviceName?: string | null;
  /** Where to open (0502: a link's): Add a device…, for a browser on a server with its address, or Sign in here. */
  at?: YouPlace | null;
}>();
/** `sub`: a subpanel opened or closed, for You to hide the rest meanwhile. */
const emit = defineEmits<{ sub: [open: boolean] }>();

// You on this computer: through the host, where it listens only on this computer (0047).
const person = shallowRef<PersonShell | null>(null);
const me = shallowRef<PersonInfo | null>(null);
/** The people this device keeps (0402), where it keeps them: Sign out… then. */
const people = shallowRef<PeopleHere | null>(null);
/** What was said last, and whether it went well. */
const message = ref<{ ok: boolean; text: string } | null>(null);

/**
 * Names for keys no device names (0454: a browser's present key), and which server device each browser signs in through (0533),
 * from your settings; where the host keeps none (0205: the page keeps your settings then), this page's own.
 */
const keyNames = shallowRef<Record<string, string>>({});
const browserServers = shallowRef<Record<string, string>>({});
const LOCAL_KEY_NAMES = 'key-names';
// Named as before 0713 (a server device was a seat), so what this browser kept is still read.
const LOCAL_BROWSER_SERVERS = 'browser-seats';
const localMap = (name: string): Record<string, string> => {
  try {
    const v = JSON.parse(browserStorage().local.get(name) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
};
/** Your settings as the hub keeps them, or null where it keeps none. */
const keptYou = async () => (props.hub ? await props.hub.yourSettings.you().catch(() => null) : null);
/** The device keeping your identity, by its signing key, as your settings say (0454); null: not said. */
const holder = ref<string | null>(null);
/** The lost identity this one took the place of on this device (0752), its workspaces each with what to do. */
const succeeds = shallowRef<SucceedsInfo | null>(null);
/** Asked again until what is carried over is said (as your settings open, after the identity is made), for a minute. */
async function loadSucceeds(tries = 30): Promise<void> {
  succeeds.value = await props.api.succeeds().catch(() => succeeds.value);
  if (succeeds.value && !succeeds.value.carried && tries > 0) setTimeout(() => void loadSucceeds(tries - 1), 2000);
}
const load = async () => {
  if (person.value) me.value = await person.value.get();
  await loadSucceeds();
  // The server keeping your identity (0611), where one does.
  account.value = (await person.value?.account?.get()) ?? null;
  const you = await keptYou();
  keyNames.value = { ...localMap(LOCAL_KEY_NAMES), ...(you?.keyNames ?? {}) };
  browserServers.value = { ...localMap(LOCAL_BROWSER_SERVERS), ...(you?.browserServers ?? {}) };
  holder.value = you?.identityHolder ?? null;
  // Kept here (alone, 0702): said in your settings, for your other devices to name it.
  const m = me.value;
  if (m?.identity?.keyHere && holder.value !== m.signing && props.hub) {
    if (await props.hub.yourSettings.changeYou({ identityHolder: m.signing }).then(() => true, () => false)) holder.value = m.signing;
  }
  void nameKnownBrowsers();
};

/**
 * Browsers named only in your settings or this page's (0550: approved before their name was signed with their vouch):
 * named by your identity, where it is kept here, for every device of yours to read; each once while this is open.
 */
const naming = new Set<string>();
async function nameKnownBrowsers() {
  const m = me.value;
  // Not where the key store keeps it (0578): read only for something you do, never as this opens.
  if (!person.value || !m?.identity?.keyHere || m.identity.keyHere === 'store') return;
  const unnamed = new Set(m.keys.filter((k) => !k.thisComputer && !k.held && !k.names?.length && keyNames.value[k.key]).map((k) => k.key));
  const asks: { key: string; name: string; serverDevice: string | null }[] = [];
  for (const d of devices.value) {
    if (unnamed.has(d.key)) asks.push({ key: d.key, name: keyNames.value[d.key]!, serverDevice: null });
    for (const b of d.browsers) if (unnamed.has(b.key)) asks.push({ key: b.key, name: keyNames.value[b.key]!, serverDevice: d.key });
  }
  let said = 0;
  for (const a of asks.filter((x) => !naming.has(x.key))) {
    naming.add(a.key);
    const n = await person.value.nameKey(a.key, a.name, a.serverDevice);
    if (typeof n === 'number') said += n;
  }
  if (said) me.value = await person.value.get();
}

/**
 * A browser approved here (0454): its present key named among your devices, as it said what it is and where, and,
 * where it signs in through a server device (`serverDevice`, its key), shown within that server device's row (0533). A device added: its name alone.
 */
async function approvedBrowser(key: string, name: string, serverDevice?: string) {
  const you = await keptYou();
  const change = { keyNames: { ...(you?.keyNames ?? {}), [key]: name }, ...(serverDevice ? { browserServers: { ...(you?.browserServers ?? {}), [key]: serverDevice } } : {}) };
  const stored = you && props.hub ? await props.hub.yourSettings.changeYou(change).then(() => true, () => false) : false;
  if (!stored) {
    try {
      browserStorage().local.set(LOCAL_KEY_NAMES, JSON.stringify({ ...localMap(LOCAL_KEY_NAMES), [key]: name }));
      if (serverDevice) browserStorage().local.set(LOCAL_BROWSER_SERVERS, JSON.stringify({ ...localMap(LOCAL_BROWSER_SERVERS), [key]: serverDevice }));
    } catch {
      // Not kept: the key is still listed, by its number, a row of its own.
    }
  }
  await load();
}
/** Not yet read, as this opens (1121): shown whole once it is, not a piece at a time, each moving the last. */
const waiting = ref(true);
onMounted(async () => {
  try {
    person.value = await personShellFor(props.api);
    if (person.value) {
      await ensureIdentity(person.value, props.settings.name).catch(() => undefined);
      await load();
    }
    await loadPeople();
  } finally {
    waiting.value = false;
  }
});
/** Who this device keeps, and who is signed in now (0479): asked again as someone signs in beside you. */
async function loadPeople() {
  if (props.hub && !props.shell.signedIn) people.value = await props.hub.peopleHere.people().catch(() => null);
}

/**
 * A subpanel of your keys, if one is open: Add a device…, moving your identity (0454, to a server account too: 0767),
 * an account on a server (0611), or one of your devices (0767: `shownKey`).
 */
const sub = ref<'add' | 'move' | 'account' | 'device' | null>(null);
/** The device whose view is open, by its key. */
const shownKey = ref<string | null>(null);
const shownDevice = computed(() => (sub.value === 'device' ? devices.value.find((d) => d.key === shownKey.value) ?? null : null));
function openDevice(d: DeviceRow) {
  shownKey.value = d.key;
  sub.value = 'device';
}
const subTitle = computed(() => {
  if (sub.value === 'add') return S.account.add.replace(/…$/, '');
  if (sub.value === 'move') return S.account.moveTitle;
  if (sub.value === 'device') return shownDevice.value?.name ?? '';
  if (sub.value === 'account') {
    const m = accountAct.value;
    return m === 'email' ? S.serverAccount.changeEmailTitle : m === 'move-in' ? S.serverAccount.moveInTitle : m === 'move-out' ? S.serverAccount.moveOutTitle : S.serverAccount.title;
  }
  return '';
});

// Your identity in a server's control (0611) ----------------------------------

/** The server keeping your identity, where one does. */
const account = shallowRef<ServerAccountInfo | null>(null);
/**
 * What an account on a server does here: signing in, where this device has no identity yet; moving your identity
 * there, where this device keeps it (in a key store: not one kept until Kuraa closes); taking it back, where a server
 * keeps it. None where your identity is kept on another device of yours (Move… is done there).
 */
const accountMode = computed<'sign-in' | 'move-in' | 'move-out' | null>(() => {
  const m = me.value;
  if (!m || !person.value?.account) return null;
  if (!m.identity) return 'sign-in';
  if (account.value && !m.identity.keyHere) return 'move-out';
  if (m.identity.keyHere && m.identity.keyHere !== 'memory') return 'move-in';
  return null;
});
/** Changing the account's address, where it was asked for (Change its address…): else what accountMode says. */
const changing = ref<'email' | null>(null);
watch(sub, (open) => {
  if (open !== 'account') changing.value = null;
});
/** Signing in again at the server keeping your identity (0433), where it was asked for: its sign-in, as you only. */
const againAccount = ref(false);
watch(sub, (open) => {
  if (open !== 'account') againAccount.value = false;
});
const accountAct = computed(() => (changing.value && account.value ? changing.value : againAccount.value ? 'sign-in' : accountMode.value));
/** An account's act done: the subpanel closed, and what was done said. */
async function accountDone(said: string) {
  sub.value = null;
  signInOpen.value = false;
  await done(null, said);
}
/** In Add a device…, where (0435): another computer or phone, the usual, or a browser on a server. */
const addKind = ref<'device' | 'browser'>('device');
watch(addKind, () => {
  message.value = null;
  words.value = false;
});
/**
 * Move your identity… (0767): one link, under Your identity, for every way it moves. Where this device keeps it, to
 * another device of yours or to a server account (chosen in the subpanel, as Add a device…'s where); where neither this
 * device nor a server keeps it, kept here instead (from the device keeping it); where a server keeps it, kept here
 * instead (taken back from the server: its own subpanel, as before).
 */
const moveTo = computed(() => {
  const m = me.value;
  if (!m?.identity || m.identity.keyHere === 'memory') return { device: false, server: false };
  return { device: !account.value, server: accountMode.value === 'move-in' };
});
const moveKind = ref<'device' | 'server'>('device');
watch(moveKind, () => {
  message.value = null;
});
watch(sub, (open) => {
  message.value = null;
  words.value = false;
  addKind.value = 'device';
  moveKind.value = moveTo.value.device ? 'device' : 'server';
  serverAt.value = '';
  serverOn.value = '';
  emit('sub', !!open);
  // A device asking left unanswered as the panel closes (0473 W4): said no, so nothing is signed for it.
  const a = asking.value;
  asking.value = null;
  if (a) void person.value?.answer(a.asking, false);
});

// Opened where a link asks (0502): the panel where words or a code are typed or shown, nothing typed or shown for the
// person. Each asking a place of its own, so the same link followed again opens it again.
/** Sign in here unfolded, by a link. */
const signInOpen = ref(false);
/** A server a sign-in link names (0642, 0643): Sign in with a server account opened there. */
const accountAt = ref<string | null>(null);
watch(sub, (open) => {
  if (open !== 'account') accountAt.value = null;
});
/** The server's address for a browser's sign-in, as its sign-in page's link gave it. */
const serverAt = ref('');
/** The server's name, where its own row asked (Another browser…). */
const serverOn = ref('');
/**
 * Who you are here, once it is known (a place asked for as Settings opens comes before it). Where it never comes, a
 * browser on a server with no identity of its own here, not waited on past ten seconds.
 */
async function knowMe(): Promise<void> {
  if (me.value) return;
  await new Promise<void>((done) => {
    const stop = watch(me, (m) => m && (stop(), done()));
    setTimeout(() => (stop(), done()), 10_000);
  });
}
watch(
  () => props.at,
  async (at) => {
    // One of your servers' own view (0953) is Your servers' to open.
    if (!at || at.open === 'your-server') return;
    // Your recovery key's Save it… (0949: the window's sign, pressed), where it is on this device only: opened, and shown.
    if (at.open === 'save-recovery') {
      await nextTick();
      await knowMe();
      if (me.value?.identity?.recovery === 'here') saving.value = true;
      await nextTick();
      document.querySelector('[data-testid="person-recovery"]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    // A server's sign-in link (0642, 0643), where this device has no identity yet: Sign in with a server account, there.
    if (at.open === 'sign-in' && at.server) {
      // Who you are here, known first: whether this device has an identity says what the link does.
      await knowMe();
      if (accountMode.value === 'sign-in') {
        sub.value = null;
        await nextTick();
        accountAt.value = at.server;
        sub.value = 'account';
        return;
      }
    }
    if (at.open === 'sign-in') {
      sub.value = null;
      signInOpen.value = true;
      await nextTick();
      document.querySelector('[data-testid="account-sign-in-here"]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    sub.value = 'add';
    // After the subpanel's own watch, which starts it at a computer or phone.
    await nextTick();
    addKind.value = at.open === 'add-browser' ? 'browser' : 'device';
    serverAt.value = at.open === 'add-browser' ? (at.server ?? '') : '';
  },
  { immediate: true },
);

async function done(error: string | null, what: string) {
  if (error) {
    message.value = { ok: false, text: error };
    return false;
  }
  await load();
  message.value = { ok: true, text: what };
  return true;
}

const short = (k: string) => `${k.slice(0, 8)}…`;
/** A server's origin as people say it: its host name. */
const serverName = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};

// Where your identity is kept (0454) --------------------------------------------

/** The device keeping your identity (identityHolder): not this one where your settings say so but it has not the key (0748). */
const holding = computed(() => (me.value ? identityHolder({ keyHere: !!me.value.identity?.keyHere, signing: me.value.signing, said: holder.value }) : { key: null, goneHere: false }));
const holderKey = computed(() => holding.value.key);
/** Your settings name this device as keeping your identity, but it has not the key (0748): said so, with the ways back. */
const keyGoneHere = computed(() => !!me.value?.identity && !account.value && holding.value.goneHere);
/** The device keeping it, by name, where it is another of yours known here. */
const holderName = computed(() => {
  const k = holderKey.value;
  return k && k !== me.value?.signing ? keyRows.value.find((d) => d.key === k)?.name ?? null : null;
});

/**
 * The first line under Your identity (0772): its name and where it is kept, in every case: this device (its key store, a
 * file, or memory), a server account, another device of yours, or gone from here (0748). Not who is signed in (0402).
 */
const keptLine = computed(() => {
  const id = me.value?.identity;
  if (!id) return '';
  if (id.keyHere === 'store') return S.account.keptHere(id.name);
  if (id.keyHere === 'file') return S.account.keptInFile(id.name);
  if (id.keyHere === 'memory') return S.account.keptInMemory(id.name);
  if (account.value) return `${S.account.keptByServer(id.name, serverName(account.value.server), account.value.email)} `;
  if (keyGoneHere.value) return S.account.keptGone(id.name);
  return S.account.keptElsewhere(id.name, holderName.value);
});

/**
 * Whether a device of yours can be removed from here: the identity's key signs it, so where this device or a server
 * account has it. Where another device of yours has it, only that one itself, lost, by your recovery key; where which one
 * has it is not known, any may be it.
 */
const removableHere = (d: { key: string }) => !!me.value?.identity?.keyHere || !!account.value || !holderKey.value || holderKey.value === d.key;

/** Move…, on the device keeping it: the words the device to keep it shows, typed here. */
const moveWords = ref('');
const moving = ref(false);
async function moveIt() {
  if (!person.value || !moveWords.value.trim() || moving.value) return;
  moving.value = true;
  try {
    const got = await person.value.move(moveWords.value.trim());
    if (typeof got === 'string') return void (await done(got, ''));
    // What asks, said first (0473 W4): moved only once you say it is yours.
    asking.value = { ...got, kind: 'move' };
  } finally {
    moving.value = false;
  }
}

/** A device asking, by the words typed here, to be yours or to keep your identity (0473 W4): answered before anything is signed. */
const asking = shallowRef<(DeviceAsking & { kind: 'device' | 'move' }) | null>(null);
const answering = ref(false);
async function answerAsking(yes: boolean) {
  const a = asking.value;
  if (!person.value || !a || answering.value) return;
  answering.value = true;
  try {
    const got = await person.value.answer(a.asking, yes);
    asking.value = null;
    if (typeof got === 'string') return void (await done(got, ''));
    if (a.kind === 'move') {
      moveWords.value = '';
      if (!got) return void (await done(null, S.account.notMoved));
      if (props.hub) await props.hub.yourSettings.changeYou({ identityHolder: got.key }).catch(() => undefined);
      sub.value = null;
      return void (await done(null, S.account.moved(got.name)));
    }
    addWords.value = '';
    if (!got) return void (await done(null, S.account.notAdded(a.name)));
    // Its name among your devices at once, before it says it in a workspace (as a browser's is: step 1).
    await approvedBrowser(got.key, got.name);
    await done(null, S.account.added(got.name));
  } finally {
    answering.value = false;
  }
}
/** Kept here now, moved by the device that had it. */
async function movedHere() {
  sub.value = null;
  await done(null, S.account.keptHereNow);
}

/** Your own key named by your identity (1041), asking that it is you. */
async function confirmKey() {
  if (!person.value || sayingName.value) return;
  sayingName.value = true;
  try {
    await done(await person.value.confirmKey(), S.account.keyConfirmed);
  } finally {
    sayingName.value = false;
  }
}
/** Your new name said by your identity (0578), asking that it is you. */
const sayingName = ref(false);
async function sayName() {
  if (!person.value || sayingName.value) return;
  sayingName.value = true;
  try {
    await done(await person.value.sayName(), S.account.nameSaid);
  } finally {
    sayingName.value = false;
  }
}

// Your devices ---------------------------------------------------------------

/** Your keys, each a row: this device first, then the others by when they were last seen. */
const keyRows = computed<KeyRow[]>(() => {
  const m = me.value;
  if (!m?.identity) return [];
  const rows = m.keys.map((k): KeyRow => ({
    key: k.key,
    names: k.names ?? [],
    name: (k.thisComputer ? props.deviceName : null) ?? k.names?.[0] ?? keyNames.value[k.key] ?? S.account.unnamed(short(k.key)),
    here: k.thisComputer,
    serverDevice: !!k.held,
    seen: k.seen ?? null,
    ...(k.removedBefore ? { removedBefore: true as const } : {}),
  }));
  return rows.sort(byHereAndSeen);
});
const byHereAndSeen = (a: KeyRow, b: KeyRow) => Number(b.here) - Number(a.here) || (b.seen ?? 0) - (a.seen ?? 0) || a.name.localeCompare(b.name);
/** Your devices: each browser on a server within its server's row (0533), seen when it or a browser of it last was. */
// The server device each browser signs in through: as your identity said with its vouch (0550), else as your settings say.
const serversOf = computed(() => ({ ...browserServers.value, ...Object.fromEntries((me.value?.keys ?? []).filter((k) => k.within).map((k) => [k.key, k.within!])) }));
const devices = computed<DeviceRow[]>(() => devicesWithBrowsers(keyRows.value, serversOf.value).sort(byHereAndSeen));
/** Those not seen for three months (1109), but the one keeping your identity, folded under one line until it is pressed. */
const unused = computed(() => devices.value.filter((d) => !d.here && d.key !== holderKey.value && longUnused(d.seen)));
const unusedShown = ref(false);
const listed = computed(() => [...devices.value.filter((d) => !unused.value.includes(d)), ...(unusedShown.value ? unused.value : [])]);
/** What a row says beside its name: a server device's one browser by name (several are listed beneath it), and when last seen. */
const facts = (d: DeviceRow) =>
  [d.removedBefore ? S.account.removedBefore : null, d.serverDevice ? S.account.serverDevice : null, d.browsers.length === 1 ? d.browsers[0]!.label : null, d.seen ? S.account.seen(ago(d.seen)) : null].filter(Boolean).join(' · ');

/** Another browser on a server device (0912): Add a device… › A browser, on a server, where it was made, for a new link. */
async function anotherBrowser(d: DeviceRow) {
  sub.value = 'add';
  // After the subpanel's own watch, which starts it at a computer or phone, and no server.
  await nextTick();
  serverOn.value = serverOf(d) ?? '';
  addKind.value = 'browser';
}

/** The device being removed, in RemoveDeviceDialog: a row, its browsers with it; or one browser of a server device's several. */
const removing = shallowRef<DeviceRow | null>(null);
async function removeIt(elsewhere: boolean): Promise<string | null> {
  const r = removing.value;
  if (!person.value || !r) return null;
  // The server device first, so its browsers are signed out there, then each browser's own key (its passkey goes with it).
  for (const key of [r.key, ...r.browsers.map((b) => b.key)]) {
    const why = await person.value.revoke(key, elsewhere);
    if (why) return why;
  }
  return null;
}
function removeBrowser(b: BrowserRow) {
  removing.value = { key: b.key, name: b.name, names: [], here: false, serverDevice: false, seen: b.seen, browsers: [] };
  message.value = null;
}
async function removed(elsewhere: boolean, recovered: boolean) {
  const name = removing.value?.name ?? '';
  // Its view closed with it, back to your devices, where what was done is said; a browser of a server device's several
  // removed, the server device's view stays.
  if (sub.value === 'device' && removing.value?.key === shownKey.value) sub.value = null;
  removing.value = null;
  await done(null, recovered ? S.account.removedRecovered(name) : elsewhere ? S.account.removedElsewhere(name) : S.account.removed(name));
}

// Add a device: the words it shows, typed here (0454) ---------------------------

const addWords = ref('');
const adding = ref(false);
async function addDevice() {
  if (!person.value || !addWords.value.trim() || adding.value) return;
  adding.value = true;
  try {
    const got = await person.value.addDevice(addWords.value.trim());
    if (typeof got === 'string') return void (await done(got, ''));
    // What asks, said first (0473 W4): vouched for only once you say it is yours.
    asking.value = { ...got, kind: 'device' };
  } finally {
    adding.value = false;
  }
}

/** This device's words shown (0454), for the device holding your identity to type: signing in here, or again. */
const words = ref(false);
/**
 * Where they are shown from (1035), kept there until they are taken or put away: what each place shows for (removed,
 * no identity here) ends as the other device's answer comes, while the words are still what it answers.
 */
const wordsFrom = ref<'removed' | 'none'>('none');
function showWords(from: 'removed' | 'none') {
  wordsFrom.value = from;
  words.value = true;
  message.value = null;
}
const wordsHere = (from: 'removed' | 'none') => words.value && wordsFrom.value === from;
// Offered here, so asked for soon: made ready ahead (0837), as a phone takes ten seconds or more to be found by them.
const offered = computed(() => !words.value && !account.value && !!me.value && !me.value.identity?.keyHere && !!me.value.removed);
watch(offered, (is) => {
  if (is) void person.value?.pairing.ahead?.().catch(() => undefined);
}, { immediate: true });
async function paired() {
  words.value = false;
  await done(null, S.person.imported(person.value?.afterChange ?? ''));
}

// The recovery key: saved from Your identity ------------------------------------

const saving = ref(false);
/** What copying it, or saying it is saved, answered (0577): said under Your identity, where it was done. */
const recoveryNote = ref<{ ok: boolean; text: string } | null>(null);
async function copyRecovery() {
  if (!person.value) return;
  const why = await person.value.copyRecovery();
  recoveryNote.value = why ? { ok: false, text: why } : { ok: true, text: S.person.recoveryCopied };
}
/** Saved elsewhere, said under Your identity: taken off this device (its file and the key store's copy). */
async function savedFromIdentity() {
  if (!person.value) return;
  const error = await person.value.recoverySaved();
  if (error) {
    recoveryNote.value = { ok: false, text: error };
    return;
  }
  await load();
  saving.value = false;
  recoveryNote.value = { ok: true, text: S.person.recoveryRemoved };
}
async function recoverySaved() {
  if (!person.value) return;
  if (await done(await person.value.recoverySaved(), S.person.recoveryRemoved)) saving.value = false;
}

// Signing in again on a device removed from another (0433) ------------------------

/** Where a server keeps your identity: Sign in again with your passkey…, at that server. */
async function againAtServer() {
  if (!account.value) return;
  sub.value = null;
  await nextTick();
  accountAt.value = account.value.server;
  againAccount.value = true;
  sub.value = 'account';
}


// Recovering your identity with its recovery key (0066) -----------------------------

/**
 * Recovery options (0753), asked in a dialog (0759): open, at its first question or at the recovery
 * (from Renew… and the removed banner); null, closed.
 */
const trouble = ref<'what' | 'recover' | null>(null);
/** Your identity's key on this device, and working: a new one is made only if someone else may have it. */
const worksHere = computed(() => !!me.value?.identity?.keyHere);
/** Renewing (0702, 3d): the recovery form opened, its key filled in where it is still on this device. */
/** No recovery key to renew with (0736): asked no more, and what that means said once, with the workspaces you own alone. */
/**
 * Lost for good (0752): signed out, this identity kept here, to make a new one in its place, which takes what is yours
 * from it (succession.ts). Only where the device keeps people, so that one can sign out.
 */
async function makeNewInPlace() {
  trouble.value = null;
  if (props.hub) await switchPerson(props.hub, null, { succeed: true });
}
/** A lost device chosen in the dialog: removed as from its row in Your devices. */
function removeLost(d: DeviceRow) {
  trouble.value = null;
  removing.value = d;
  message.value = null;
}
/**
 * One of the lost identity's workspaces it owned (0738, 0753): its folder here opened, then Claim ownership… on it,
 * reclaiming it (you were its owner), its dialog saying what that does.
 */
const founding = ref<string | null>(null);
const claimingEarlier = shallowRef<{ id: string; name: string } | null>(null);
async function foundEarlier(w: SucceedsInfo['workspaces'][number]) {
  if (!props.hub) return;
  founding.value = w.id;
  try {
    const opened = await props.hub.openFolder(w.dir, false, 'claim');
    if ('workspace' in opened) claimingEarlier.value = { id: opened.workspace.id, name: opened.workspace.name };
  } catch (e) {
    message.value = { ok: false, text: (e as Error).message };
  } finally {
    founding.value = null;
  }
}
async function claimedEarlier() {
  claimingEarlier.value = null;
  succeeds.value = await props.api.succeeds().catch(() => succeeds.value);
}
const earlierSays = (w: SucceedsInfo['workspaces'][number]) =>
  w.place === 'owner' ? S.account.earlierOwner : w.place === 'in' ? (w.admins?.length ? S.account.earlierInAsk(w.admins) : S.account.earlierIn) : w.place === 'yours' ? S.account.earlierYours : w.place === 'out' ? S.account.earlierOut : S.account.earlierGone;

/** Your backup key's X-Wing half named once (0806): the recovery key pasted, or the one still on this device. Its field
 *  shown only once asked for (0900), folded back by Cancel or Escape. */
const backupXwingLine = ref('');
const backupXwingOpen = ref(false);
const namingBackup = ref(false);
function foldBackupXwing() {
  backupXwingOpen.value = false;
  backupXwingLine.value = '';
}
async function nameBackupXwing() {
  if (!person.value || namingBackup.value) return;
  namingBackup.value = true;
  try {
    const line = backupXwingLine.value.trim();
    if (await done(await person.value.nameBackupXwing(line || undefined), S.account.backupXwingDone)) foldBackupXwing();
  } finally {
    namingBackup.value = false;
  }
}
/** Recovered here: the credentials the lost device had, listed (0454). */
const recoveredNow = ref(false);
async function recovered() {
  trouble.value = null;
  recoveredNow.value = true;
  await done(null, S.person.recovered);
}
/** The recovery panel opened (0753): from the removed banner's I have my recovery key. */
function openRecovery() {
  trouble.value = 'recover';
}
function closeTrouble() {
  trouble.value = null;
}
/** A key among those to keep, by the device it is, where known. */
const keyName = (k: string) => me.value?.keys.find((x) => x.key === k)?.names?.[0] ?? null;
</script>

<template>
  <div class="your-keys" :data-waiting="waiting ? 'whole' : undefined" data-testid="your-keys">
    <div v-if="sub" class="subpanel-head">
      <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="sub = null">{{ S.person.back(S.sections.you) }}</button>
      <h4 data-testid="subpanel-title">{{ subTitle }}</h4>
      <!-- A device's key, its first digits (0767), as a server's in Your servers: in full when pointed at. -->
      <code v-if="shownDevice" class="device-tag" :title="shownDevice.here ? S.account.hereKeyTitle(shownDevice.key) : S.account.deviceKeyTitle(shownDevice.key)" data-testid="device-key">{{ short(shownDevice.key) }}</code>
      <span v-if="shownDevice?.here" class="device-tag">{{ S.account.thisDevice }}</span>
      <span v-if="shownDevice && shownDevice.key === holderKey" class="device-tag" data-testid="device-keeps">{{ S.account.keeps }}</span>
    </div>

    <!-- Add a device… (0435): where first; then for a computer or phone your identity, for it to take (0171), or for a
         browser a server's sign-in, approved here (0170). -->
    <section v-if="sub === 'add' && person" class="settings-part">
      <fieldset class="add-kind" data-testid="add-kind">
        <legend class="menu-facts">{{ S.account.addKind }}</legend>
        <label class="check">
          <input v-model="addKind" type="radio" value="device" :disabled="!me?.identity" data-testid="add-kind-device">
          <span>{{ S.account.addDevice }}</span>
        </label>
        <label class="check">
          <input v-model="addKind" type="radio" value="browser" data-testid="add-kind-browser">
          <span>{{ S.account.addBrowser }}</span>
        </label>
      </fieldset>
    </section>
    <!-- A computer or phone (0454): it shows four words, typed here, and this device vouches for it. -->
    <!-- Only where your identity's key is (0748): elsewhere the host refuses before the words are spent, so where it is
         is said instead. -->
    <section v-if="sub === 'add' && addKind === 'device' && person && me?.identity && !me.identity.keyHere" class="settings-part" data-testid="add-device-elsewhere">
      <p class="menu-facts">{{ account ? S.account.addDeviceServer : keyGoneHere ? S.account.identityKeyGone : S.account.identityKeyElsewhere(holderName) }}</p>
    </section>
    <form v-else-if="sub === 'add' && addKind === 'device' && person && me?.identity" class="settings-part" data-testid="subpanel-add" @submit.prevent="addDevice">
      <p class="menu-facts">{{ S.account.addDeviceWords }}</p>
      <div v-if="asking?.kind === 'device'" role="alertdialog" :aria-label="S.account.asks(asking.name)" data-testid="device-asking">
        <p>{{ S.account.asks(asking.name) }}</p>
        <p class="menu-facts">{{ S.account.asksAbout }}</p>
        <div class="menu-actions">
          <button type="button" class="primary" :disabled="answering" data-testid="device-asking-yes" @click="answerAsking(true)">{{ S.account.asksYes }}</button>
          <button type="button" :disabled="answering" data-testid="device-asking-no" @click="answerAsking(false)">{{ S.account.asksNo }}</button>
        </div>
      </div>
      <div v-else class="person-row">
        <input v-model="addWords" :placeholder="S.account.addDevicePlaceholder" :aria-label="S.account.addDeviceLabel" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" data-testid="add-device-words">
        <button type="submit" class="primary" :disabled="!addWords.trim() || adding" data-testid="add-device">{{ S.account.addDeviceGo }}</button>
      </div>
    </form>
    <section v-if="sub === 'add' && addKind === 'browser' && person" class="settings-part" data-testid="subpanel-server">
      <SignInOnServer :person="person" :hub="hub" :given-address="serverAt" :given-name="serverOn" />
    </section>

    <!-- Where it goes (0767), where both are open: another device of yours, or an account on a server. The names alone
         (0876): what each asks for is seen once chosen. -->
    <section v-if="sub === 'move' && moveTo.device && moveTo.server" class="settings-part">
      <fieldset class="add-kind" data-testid="move-kind">
        <legend class="menu-facts">{{ S.account.moveKind }}</legend>
        <label class="check">
          <input v-model="moveKind" type="radio" value="device" data-testid="move-kind-device">
          <span>{{ S.account.moveToDevice }}</span>
        </label>
        <label class="check">
          <input v-model="moveKind" type="radio" value="server" data-testid="move-kind-server">
          <span>{{ S.account.moveToServer }}</span>
        </label>
      </fieldset>
    </section>
    <!-- Moving your identity (0454): the device to keep it shows four words, typed on the one keeping it now. One line,
         where the other device shows them (0876). -->
    <form v-if="sub === 'move' && moveKind === 'device' && person && me?.identity?.keyHere" class="settings-part" data-testid="subpanel-move" @submit.prevent="moveIt">
      <p class="menu-facts">{{ S.account.moveAbout }}</p>
      <div v-if="asking?.kind === 'move'" role="alertdialog" :aria-label="S.account.movingAsks(asking.name)" data-testid="move-asking">
        <p>{{ S.account.movingAsks(asking.name) }}</p>
        <p class="menu-facts">{{ S.account.asksAbout }}</p>
        <div class="menu-actions">
          <button type="button" class="primary" :disabled="answering" data-testid="move-asking-yes" @click="answerAsking(true)">{{ S.account.movingYes }}</button>
          <button type="button" :disabled="answering" data-testid="move-asking-no" @click="answerAsking(false)">{{ S.account.asksNo }}</button>
        </div>
      </div>
      <div v-else class="person-row">
        <input v-model="moveWords" v-focus :placeholder="S.account.movePlaceholder" :aria-label="S.account.moveLabel" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" data-testid="move-words">
        <button type="submit" class="primary" :disabled="!moveWords.trim() || moving" data-testid="move">{{ S.account.moveGo }}</button>
      </div>
    </form>
    <section v-if="sub === 'move' && moveKind === 'device' && person && me?.identity && !me.identity.keyHere" class="settings-part" data-testid="subpanel-move-here">
      <PairingCode :source="person.moving" :about="S.account.keepHereAbout" @close="sub = null" @paired="movedHere" />
    </section>

    <!-- Or to an account on a server (0611), as moving it to a device is (0767). -->
    <section v-if="sub === 'move' && moveKind === 'server' && person?.account" class="settings-part" data-testid="subpanel-account">
      <ServerAccount :account="person.account" mode="move-in" :kept="account" :at="null" :again="false" @done="accountDone" />
    </section>

    <!-- One of your devices (0767), as a person in People: what is known of it, its browsers, Remove…; for this device,
         what it signed (0743). -->
    <template v-if="shownDevice">
      <!-- What is known of it, where there is more than the heading says: this device's view is what it signed alone. -->
      <section v-if="!shownDevice.here" class="settings-part" :data-testid="`device-view:${shownDevice.name}`">
        <div class="account-device-line">
          <span v-if="facts(shownDevice)" class="menu-facts">{{ facts(shownDevice) }}</span>
          <span v-if="!removableHere(shownDevice)" class="menu-facts" data-testid="remove-elsewhere">{{ S.account.removeElsewhere(holderName) }}</span>
          <button v-else type="button" class="account-device-remove" :title="S.account.removeTitle(shownDevice.name)" :data-testid="`remove-device:${shownDevice.name}`" @click="removing = shownDevice; message = null">{{ S.account.remove }}</button>
        </div>
        <!-- A server device (0912): a new link there, for another browser, from Add a device… as it was made. -->
        <div v-if="shownDevice.serverDevice" class="menu-actions">
          <button type="button" data-testid="another-browser" @click="anotherBrowser(shownDevice)">{{ S.account.anotherBrowser }}</button>
        </div>
        <!-- Several browsers signing in through one server (0533): each removed alone. -->
        <template v-if="shownDevice.browsers.length > 1">
          <h5 class="account-browsers-head">{{ S.account.browsers }}</h5>
          <ul class="account-browsers">
            <li v-for="b in shownDevice.browsers" :key="b.key" class="account-device-line" :data-testid="`device-browser:${b.label}`">
              <span>{{ b.label }}</span>
              <code class="device-tag" :title="S.account.deviceKeyTitle(b.key)">{{ short(b.key) }}</code>
              <span v-if="b.seen" class="menu-facts">{{ S.account.seen(ago(b.seen)) }}</span>
              <button v-if="removableHere(b)" type="button" class="account-device-remove" :title="S.account.removeTitle(b.name)" :data-testid="`remove-device:${b.name}`" @click="removeBrowser(b)">{{ S.account.remove }}</button>
            </li>
          </ul>
        </template>
      </section>
      <SignedByDevice v-if="shownDevice.here" :api="api" />
    </template>

    <!-- An account on a server (0611): signing in or making one, or taking your identity back from it. -->
    <section v-if="sub === 'account' && person?.account && accountAct" class="settings-part" data-testid="subpanel-account">
      <ServerAccount :account="person.account" :mode="accountAct!" :kept="account" :at="accountAt" :again="againAccount" @done="accountDone" />
    </section>

    <template v-if="!sub">
      <!-- Signed in to a server from this browser (0170): who, and their sign-in there. -->
      <section v-if="shell.signedIn" class="settings-part" data-testid="settings-signed-in">
        <!-- What being signed in to a server means, in its (?) (0930). -->
        <p>{{ S.person.signedInTo(shell.signedIn.server, shell.signedIn.name) }}<HelpTip :text="S.person.signedInAbout" /></p>
        <p v-if="shell.signedIn.shared" class="menu-facts" data-testid="signed-in-shared">{{ S.person.signedInShared }}</p>
        <div class="menu-actions">
          <button type="button" data-testid="your-sign-in" @click="shell.signedIn.account()">{{ S.person.yourSignIn }}</button>
          <button type="button" data-testid="sign-out" @click="shell.signedIn.signOut()">{{ S.person.signOut }}</button>
        </div>
      </section>

      <template v-if="person && me">

        <!-- Removed from another device of yours (0433): signing in again brings this one back, where your identity is:
             at the server keeping it (your passkey), or from the device keeping it (the words) or your recovery key. -->
        <section v-if="me.removed && account && !me.identity?.keyHere" class="settings-part account-warning" data-testid="removed-here">
          <p role="alert">{{ S.account.removedHere }}</p>
          <div class="menu-actions"><button type="button" class="primary" data-testid="again-server" @click="againAtServer">{{ S.account.againServer }}</button></div>
        </section>
        <!-- The words here; the recovery key in the one recovery panel (0753), not a field of its own. -->
        <section v-else-if="me.removed || wordsHere('removed')" class="settings-part account-warning" data-testid="removed-here">
          <p role="alert">{{ S.account.removedHere }}</p>
          <div class="menu-actions">
            <button v-if="!words" type="button" data-testid="again-words" @click="showWords('removed')">{{ S.person.showWordsHere }}</button>
            <button type="button" data-testid="again-recovery-key" @click="openRecovery()">{{ S.account.againWithKey }}</button>
          </div>
          <PairingCode v-if="words" :source="person.pairing" :about="S.person.wordsAbout" @close="words = false" @paired="paired" />
        </section>
        <!-- Signed in with your account before the server named this device's X-Wing key (0871): signing in again names it. -->
        <section v-else-if="me.xwingUnnamed && account" class="settings-part account-warning" data-testid="xwing-unnamed">
          <p role="alert">{{ S.account.xwingUnnamed }}</p>
          <div class="menu-actions"><button type="button" class="primary" data-testid="xwing-unnamed-again" @click="againAtServer">{{ S.account.againServer }}</button></div>
        </section>

        <!-- Your own key not yet named where a server keeps your identity (1041): it names it as this device signs in again. -->
        <section v-else-if="me.identity?.keyToSignIn && account" class="settings-part account-warning" data-testid="key-to-sign-in">
          <p role="alert">{{ S.account.keyToSignIn }}</p>
          <div class="menu-actions"><button type="button" class="primary" data-testid="key-to-sign-in-again" @click="againAtServer">{{ S.account.againServer }}</button></div>
        </section>

        <!-- Your devices, by name: this one first, renamed in its row; each other removed by one asked act. -->
        <section v-if="me.identity" class="settings-part" data-testid="your-devices">
          <h4 class="account-head">{{ S.account.devices }}</h4>
          <!-- Each a line as People's (MemberRow): what is worth a glance, the whole of it opening the device's own view. -->
          <ul class="account-devices">
            <li v-for="d in listed" :key="d.key" :class="{ here: d.here, unused: unused.includes(d) }" :data-testid="`device-row:${d.name}`">
              <button type="button" class="member-row" :data-testid="`device:${d.name}`" @click="openDevice(d)">
                <span class="account-device-name" :title="d.names.length > 1 ? d.names.join(', ') : undefined">{{ d.name }}</span>
                <span v-if="d.here" class="device-tag">{{ S.account.thisDevice }}</span>
                <span v-if="d.key === holderKey" class="device-tag">{{ S.account.keeps }}</span>
                <span v-else-if="facts(d)" class="menu-facts">{{ facts(d) }}</span>
                <span class="member-go" aria-hidden="true">›</span>
              </button>
              <button v-if="unused.includes(d) && removableHere(d)" type="button" :title="S.account.removeTitle(d.name)" :data-testid="`remove-unused:${d.name}`" @click="removing = d; message = null">{{ S.account.remove }}</button>
            </li>
          </ul>
          <button v-if="unused.length" type="button" class="link" :aria-expanded="unusedShown" data-testid="unused-devices" @click="unusedShown = !unusedShown">{{ S.devices.longUnused(unused.length) }}</button>
          <!-- Add a device… (0772): a button under the list, not a row like the devices', which are things to open.
               Sign out… is beside You's name (SettingsWindow, 0772). -->
          <div class="account-device-actions menu-actions" data-testid="device-actions">
            <button type="button" data-testid="open-add-device" @click="sub = 'add'">{{ S.account.add }}</button>
          </div>
        </section>
      </template>

      <!-- Your identity (0484): who you are here, your recovery key, where the key is kept, then folded what is rarely
           needed. Under your devices, as it is read and acted on less often than they are. -->
      <section v-if="person && me" class="settings-part account-folded" data-testid="your-identity">
        <h4 class="account-head">{{ S.account.identityHead }}</h4>
        <!-- What your identity is called and where it is kept (0772), then your recovery key's state. -->
        <div class="account-top" data-testid="person-key">
          <p class="menu-facts" data-testid="you-here">
            <!-- Its (?) (0767): what your identity does, its key, and your recovery key's state once saved. -->
            <template v-if="me.identity">{{ keptLine }}<button v-if="me.identity.keyHere === null && account" type="button" class="link" data-testid="account-change-email" @click="changing = 'email'; sub = 'account'">{{ S.serverAccount.changeEmail }}</button><HelpTip :about="S.account.identityHead">
              <span>{{ S.person.markedHelp }}</span>
              <span data-testid="identity-key">{{ S.account.identityKey(me.identity.id.slice(0, 8)) }}</span>
              <span v-if="me.identity.recovery === 'saved'" data-testid="recovery-fine">{{ S.account.recoverySaved }}</span>
            </HelpTip></template>
            <template v-else>{{ S.account.noIdentity }}</template>
          </p>
          <template v-if="me.identity">
            <!-- Your recovery key on this device only (0577, 0760): a warning here, with your identity, until you save it
                 elsewhere; Save it… opens Copy recovery key and I've saved it in place, their answers said there. -->
            <div v-if="me.identity.recovery === 'here'" class="person-recovery account-warning" data-testid="person-recovery">
              <p class="menu-facts" data-testid="recovery-only-here">
                {{ S.account.recoveryHere }}
                <button v-if="!saving" type="button" class="link" data-testid="recovery-save" @click="saving = true">{{ S.account.saveRecovery }}</button>
              </p>
              <template v-if="saving">
                <p class="menu-facts">{{ S.person.recoveryHere }}</p>
                <div class="menu-actions">
                  <button type="button" data-testid="recovery-copy" @click="copyRecovery">{{ S.person.copyRecovery }}</button>
                  <button type="button" data-testid="recovery-saved" @click="savedFromIdentity">{{ S.person.recoverySaved }}</button>
                </div>
              </template>
              <p v-if="recoveryNote" :class="['menu-facts', recoveryNote.ok ? '' : 'person-error']" data-testid="recovery-note" role="status">{{ recoveryNote.text }}</p>
            </div>
            <!-- Just saved: that it is removed from here, in the place of the line saying it is saved. -->
            <p v-else-if="recoveryNote" :class="['menu-facts', recoveryNote.ok ? '' : 'person-error']" data-testid="recovery-note" role="status">{{ recoveryNote.text }}</p>
            <p v-else-if="me.identity.recovery === 'missing'" class="menu-facts" data-testid="recovery-missing">
              {{ S.account.recoveryMissing }}
              <button type="button" class="link" data-testid="recovery-have-it" @click="recoverySaved">{{ S.account.recoveryHaveIt }}</button>
            </p>
            <!-- In a server account (0611): its passkeys. -->
            <AccountPasskeys v-if="me.identity.keyHere === null && account && person?.account" :account="person.account" :email="account.email" />
            <!-- Renamed while its key is in the system's key store (0578): said by it once you confirm it is you. -->
            <div v-if="me.identity.nameToSay" class="account-warning" data-testid="name-to-say">
              <p class="menu-facts">{{ S.account.nameToSay(me.identity.name) }}</p>
              <div class="menu-actions"><button type="button" :disabled="sayingName" data-testid="say-name" @click="sayName">{{ S.account.sayName }}</button></div>
            </div>
            <!-- Its person's own key still to be named (1041), after an update or a device's removal: named once you confirm it is you. -->
            <div v-if="me.identity.keyToConfirm" class="account-warning" data-testid="key-to-confirm">
              <p class="menu-facts">{{ S.account.keyToConfirm }}</p>
              <div class="menu-actions"><button type="button" :disabled="sayingName" data-testid="confirm-key" @click="confirmKey">{{ S.account.sayName }}</button></div>
            </div>
            <!-- Its backup key's X-Wing half not yet named (0806, step 4): the recovery key used once, pasted or the one here. -->
            <div v-if="me.identity.backupXwing === 'asked'" class="account-warning" data-testid="backup-xwing">
              <p class="menu-facts">{{ S.account.backupXwing }}</p>
              <div v-if="me.identity.recovery === 'here'" class="menu-actions">
                <button type="button" :disabled="namingBackup" data-testid="backup-xwing-here" @click="nameBackupXwing">{{ S.account.backupXwingHere }}</button>
              </div>
              <form v-else-if="backupXwingOpen" class="menu-actions" @submit.prevent="nameBackupXwing" @keydown.esc.stop.prevent="foldBackupXwing">
                <input v-model="backupXwingLine" v-focus :aria-label="S.account.backupXwingPaste" :placeholder="S.account.backupXwingPaste" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" data-testid="backup-xwing-line">
                <button type="submit" :disabled="namingBackup || !backupXwingLine.trim()" data-testid="backup-xwing-use">{{ S.account.backupXwingUse }}</button>
                <button type="button" data-testid="backup-xwing-cancel" @click="foldBackupXwing">{{ S.common.cancel }}</button>
              </form>
              <div v-else class="menu-actions">
                <button type="button" data-testid="backup-xwing-open" @click="backupXwingOpen = true">{{ S.account.backupXwingOpen }}</button>
              </div>
            </div>
          </template>
        </div>
        <!-- In the place of a lost identity, on this device (0752): what was taken from it, and its workspaces, each with
             what to do there: found again what it owned, be invited back to the rest. -->
        <div v-if="succeeds" class="pref-group subpanel-group" data-testid="account-succeeds">
          <h4>{{ S.account.succeeds(succeeds.name) }}</h4>
          <p class="menu-facts" data-testid="account-carried">{{ succeeds.carried ? S.account.carried(succeeds.carried.settings, succeeds.carried.themes, succeeds.carried.credentials) : S.account.carrying }}</p>
          <ul v-if="succeeds.workspaces.length" class="person-keys" data-testid="account-earlier">
            <li v-for="w in succeeds.workspaces" :key="w.id" :data-testid="`earlier:${w.name}`">
              <strong>{{ w.name }}</strong> <span class="menu-facts">{{ earlierSays(w) }}</span>
              <button v-if="w.place === 'owner' && hub" type="button" :disabled="founding !== null" :data-testid="`earlier-found:${w.name}`" @click="foundEarlier(w)">{{ S.claim.open }}</button>
            </li>
          </ul>
          <p class="menu-facts" data-testid="account-earlier-again">{{ S.account.earlierAgain }}</p>
          <ClaimOwnershipDialog v-if="claimingEarlier && hub" :api="hub.workspaceApi(claimingEarlier.id)" :workspace="claimingEarlier.name" reclaim @cancel="claimingEarlier = null" @claimed="claimedEarlier" />
        </div>
        <!-- Recovery options… (0753, 0759): a dialog, asking what happened, then doing it: a lost
             device removed, your identity recovered with its key, or a new identity made in its place. -->
        <!-- Move your identity key… (0767): one button for each way it moves (moveTo), or, where a server keeps it, taking
             it back; a button beside Recovery options…, not a row (0772). -->
        <div class="menu-actions account-trouble">
          <button v-if="moveTo.device || moveTo.server" type="button" data-testid="open-move" @click="sub = 'move'">{{ me.identity?.keyHere ? S.account.move : S.account.keepHereInstead }}</button>
          <button v-else-if="accountMode === 'move-out'" type="button" data-testid="open-account-move-out" @click="sub = 'account'">{{ S.serverAccount.moveOut }}</button>
          <button type="button" data-testid="account-lost" @click="trouble = 'what'">{{ S.account.lost }}</button>
        </div>
        <!-- Being you from another device: the usual way is the welcome's (0386); here only where this device has no
             identity yet (0484): one that has is Add a device…'s other end, and moves its identity by Move your identity…. -->
        <details v-if="!me.identity || wordsHere('none')" :open="signInOpen" data-testid="account-sign-in-here" @toggle="signInOpen = ($event.target as HTMLDetailsElement).open">
          <summary>{{ S.account.signInHere }}</summary>
          <div class="pref-group subpanel-group">
            <SubpanelLink v-if="accountMode === 'sign-in'" :title="S.serverAccount.open" testid="open-account-sign-in" @open="sub = 'account'" />
            <button v-if="!words" type="button" data-testid="person-words" @click="showWords('none')">{{ S.person.showWordsHere }}</button>
            <PairingCode v-else :source="person.pairing" :about="S.person.wordsAbout" @close="words = false" @paired="paired" />
          </div>
        </details>
      </section>
    </template>

    <p v-if="message" :class="['menu-facts', message.ok ? '' : 'person-error']" data-testid="person-status" role="status">{{ message.text }}</p>
    <IdentityTroubleDialog
      v-if="trouble && person && me"
      :devices="devices.filter((d) => !d.here)"
      :facts="facts"
      :preview="(line) => person!.previewRecovery(line)"
      :recover="(line, keep, undo) => person!.recover(line, keep, undo)"
      :key-name="keyName"
      :identity="me.identity?.id ?? null"
      :name="me.identity?.name ?? ''"
      :works-here="worksHere"
      :may-make-new="!!(people && hub && me.identity)"
      :start="trouble === 'recover' ? 'recover' : undefined"
      @cancel="closeTrouble"
      @remove="removeLost"
      @recovered="recovered"
      @make-new="makeNewInPlace"
    />
    <LostCredentials v-if="recoveredNow && person && !sub" :person="person" />
    <RemoveDeviceDialog v-if="removing" :name="removing.name" :seen="removing.seen" :browsers="removing.browsers.map((b) => b.label)" :remove="removeIt" :device-key="removing.key" :person="person" :holds="holderKey ? removing.key === holderKey : null" @cancel="removing = null" @removed="removed" />
  </div>
</template>

<style scoped>
.account-head { margin-top: 0; }
.account-device-actions { margin-top: 0.75rem; }
.account-top { margin-bottom: var(--sp-8); }
.account-top .menu-facts { margin: 0 0 var(--sp-6); }
.add-kind { border: 0; padding: 0; margin: 0; display: grid; gap: var(--sp-8); }
.add-kind legend { padding: 0; margin-bottom: 4px; }
.add-kind .check { display: grid; grid-template-columns: auto 1fr; gap: var(--sp-8); align-items: baseline; }
.add-kind-about { display: block; margin: 2px 0 0; }
/* Each row a MemberRow (0767), with its own padding, as Your servers' list. */
.account-devices { list-style: none; margin: 0 0 12px; padding: 0; display: grid; }
.account-devices .unused { display: flex; align-items: center; gap: var(--sp-8); }
.account-device-line { display: flex; align-items: baseline; gap: var(--sp-8); flex-wrap: wrap; }
.account-device-name { font-weight: 600; }
.account-device-remove { margin-left: auto; }
/* What is known of a device (a server's browser, when it was seen) takes the room left on its line and wraps within it,
   its Remove… beside it: as a box its own width, long facts went to a line of their own and took the button with them. */
.account-device-line > .menu-facts { flex: 1 1 12ch; min-width: 0; }
.account-browsers { list-style: none; margin: var(--sp-6) 0 0; padding: 0; }
.account-browsers-head { margin: var(--sp-12) 0 0; }
.account-browsers li { border-bottom: none; padding: var(--sp-2) 0; }
.account-folded details { margin: 6px 0; }
.account-trouble { margin: var(--sp-8) 0; }
.account-folded summary { cursor: pointer; }
.account-warning { border-left: 3px solid var(--warn); padding-left: 0.75rem; margin: 0.25rem 0 0.75rem; }
.person-recovery .link { border: 0; background: none; padding: 0; color: var(--accent, var(--text)); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
</style>
