<script setup lang="ts">
// Your keys, in Settings › You (decision 0433): who you are here and on which devices, and the acts that change that,
// kept apart from the rest of You. In the order people come to them:
//
// - on a device removed from another of yours: that it was, and Sign in again (the words, your identity or your
//   recovery key), which gives it a new key and brings its workspaces back;
// - your devices, by name, this one first, each other with when it was last seen and Remove… (RemoveDeviceDialog: one
//   act, asked, named; no key shown outside Keys); Add a device…, a subpanel with a way back, the rest of You hidden
//   meanwhile (`sub`), which asks where (0435): another computer or phone (your identity copied or shown as words,
//   0171), or a browser on a server (its sign-in approved here, 0170), shown then as one row, the server's, with the
//   browsers signing in there within it (0533: yourDevices.ts);
//   Sign out of this device… (0402) beneath them (0484), where the device keeps people (a section of its own where no
//   devices are listed); who else is signed in here, and signing someone in beside you, not here (0690: the People menu);
// - Your identity, beneath them (0484): whom you are signed in as, on which device, and your recovery key's state,
//   saved from here; then folded, recovering your identity (what it costs said first), signing in here as you from
//   another device (only where this device has no identity yet), and the keys themselves.
//
// A browser signed in to a server (0170) shows whom it is signed in as there, with its own sign-in and sign out. Kept by
// the host where it listens only on this computer (0047); where it does not, only a server device's part is shown.
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { HostApi } from './api.js';
import { ensureIdentity, personShellFor } from './hostPerson.js';
import type { Settings } from './settings.js';
import type { DeviceAsking, PersonInfo, PersonShell, ServerAccountInfo, Shell } from './shell.js';
import { ago } from './labels.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import { addedBefore, devicesWithBrowsers, identityHolder, type BrowserRow, type DeviceRow, type KeyRow } from './yourDevices.js';
import AccountPasskeys from './AccountPasskeys.vue';
import HelpTip from './HelpTip.vue';
import LostCredentials from './LostCredentials.vue';
import type { HubApi, PeopleHere } from './hubApi.js';
import type { SucceedsInfo } from './apiTypes.js';
import { askConfirm } from './ask.js';
import { switchPerson } from './people.js';
import PairingCode from './PairingCode.vue';
import RemoveDeviceDialog from './RemoveDeviceDialog.vue';
import ServerAccount from './ServerAccount.vue';
import SignInOnServer from './SignInOnServer.vue';
import SignOutDialog from './SignOutDialog.vue';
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
const signingOut = ref(false);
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
const keptYou = async () => (props.hub ? await props.hub.you().catch(() => null) : null);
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
    if (await props.hub.changeYou({ identityHolder: m.signing }).then(() => true, () => false)) holder.value = m.signing;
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
  const stored = you && props.hub ? await props.hub.changeYou(change).then(() => true, () => false) : false;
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
onMounted(async () => {
  person.value = await personShellFor(props.api);
  if (person.value) {
    await ensureIdentity(person.value, props.settings.name).catch(() => undefined);
    await load();
  }
  await loadPeople();
});
/** Who this device keeps, and who is signed in now (0479): asked again as someone signs in beside you. */
async function loadPeople() {
  if (props.hub && !props.shell.signedIn) people.value = await props.hub.people().catch(() => null);
}

/** A subpanel of your keys, if one is open: Add a device…, moving your identity (0454), or an account on a server (0611). */
const sub = ref<'add' | 'move' | 'account' | 'signed' | null>(null);
const subTitle = computed(() => {
  if (sub.value === 'add') return S.account.add.replace(/…$/, '');
  if (sub.value === 'move') return S.account.moveTitle;
  if (sub.value === 'signed') return S.account.signedTitle;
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
/** Signing in again at the server keeping your identity (0433, 0727), where it was asked for: its sign-in, as you only. */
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
watch(sub, (open) => {
  message.value = null;
  words.value = false;
  addKind.value = 'device';
  serverAt.value = '';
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
watch(
  () => props.at,
  async (at) => {
    if (!at) return;
    // A server's sign-in link (0642, 0643), where this device has no identity yet: Sign in with a server account, there.
    if (at.open === 'sign-in' && at.server) {
      // Who you are here, known first: whether this device has an identity says what the link does.
      // (Where it never comes, a browser on a server with no identity of its own here, not waited on past ten seconds.)
      if (!me.value) {
        await new Promise<void>((done) => {
          const stop = watch(me, (m) => m && (stop(), done()));
          setTimeout(() => (stop(), done()), 10_000);
        });
      }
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
      if (!got) return void (await done(null, S.account.notMoved(a.name)));
      if (props.hub) await props.hub.changeYou({ identityHolder: got.key }).catch(() => undefined);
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
/** A move this device never made (0702, M6), stopped by a move of its own at the same place. */
const stoppingMove = ref(false);
async function stopMove() {
  if (!person.value || stoppingMove.value) return;
  stoppingMove.value = true;
  try {
    await done(await person.value.stopMove(), S.account.moveStopped);
  } finally {
    stoppingMove.value = false;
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
    before: addedBefore(k),
  }));
  return rows.sort(byHereAndSeen);
});
const byHereAndSeen = (a: KeyRow, b: KeyRow) => Number(b.here) - Number(a.here) || (b.seen ?? 0) - (a.seen ?? 0) || a.name.localeCompare(b.name);
/** Your devices: each browser on a server within its server's row (0533), seen when it or a browser of it last was. */
// The server device each browser signs in through: as your identity said with its vouch (0550), else as your settings say.
const serversOf = computed(() => ({ ...browserServers.value, ...Object.fromEntries((me.value?.keys ?? []).filter((k) => k.within).map((k) => [k.key, k.within!])) }));
const devices = computed<DeviceRow[]>(() => devicesWithBrowsers(keyRows.value, serversOf.value).sort(byHereAndSeen));
/** What a row says beside its name: a server device's one browser by name (several are listed beneath it), and when last seen. */
const facts = (d: DeviceRow) =>
  [d.serverDevice ? S.account.serverDevice : null, d.browsers.length === 1 ? d.browsers[0]!.label : null, d.seen ? S.account.seen(ago(d.seen)) : null].filter(Boolean).join(' · ');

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
async function paired() {
  words.value = false;
  await done(null, S.person.imported(person.value?.afterChange ?? ''));
}

// The recovery key: saved from the top line --------------------------------------

const saving = ref(false);
/** What copying it, or saying it is saved, answered (0577): said in its line at the top, where it was done. */
const recoveryNote = ref<{ ok: boolean; text: string } | null>(null);
async function copyRecovery() {
  recoveryNote.value = person.value && (await person.value.copyRecovery()) ? { ok: true, text: S.person.recoveryCopied } : { ok: false, text: S.person.nothing };
}
/** Saved elsewhere, said from the top line: taken off this device (its file and the key store's copy). */
async function savedFromTop() {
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

const againLine = ref('');
const againBusy = ref(false);
/** Where a server keeps your identity: Sign in again with your passkey…, at that server. */
async function againAtServer() {
  if (!account.value) return;
  sub.value = null;
  await nextTick();
  accountAt.value = account.value.server;
  againAccount.value = true;
  sub.value = 'account';
}
/** Where your identity is kept here (0727): stated again, once you confirm it is you. */
async function againHere() {
  if (!person.value || againBusy.value) return;
  againBusy.value = true;
  try {
    await done(await person.value.againHere(), S.account.againDone);
  } finally {
    againBusy.value = false;
  }
}
/** A server's host name, as people say it. */
const hostName = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};
async function signInAgain() {
  if (!person.value || !againLine.value.trim() || againBusy.value) return;
  againBusy.value = true;
  try {
    if (await done(await person.value.again(againLine.value.trim()), S.account.againDone)) againLine.value = '';
  } finally {
    againBusy.value = false;
  }
}


// Recovering your identity with its recovery key (0066) -----------------------------

const recoveryLine = ref('');
const lostDetails = ref<HTMLDetailsElement | null>(null);
/** Renewing (0702, 3d): the recovery form opened, its key filled in where it is still on this device. */
/** No recovery key to renew with (0736): asked no more, and what that means said once, with the workspaces you own alone. */
/**
 * Lost for good (0752): signed out, this identity kept here, to make a new one in its place, which takes what is yours
 * from it (succession.ts). Only where the device keeps people, so that one can sign out.
 */
async function makeNewInPlace() {
  const name = me.value?.identity?.name ?? '';
  if (!props.hub || !(await askConfirm(S.account.makeNewInPlaceAsk(name), S.account.makeNewInPlaceButton, true))) return;
  await switchPerson(props.hub, null, { succeed: true });
}
/** One of the lost identity's workspaces it owned, founded again from its folder here, this identity its owner (0738). */
const founding = ref<string | null>(null);
async function foundEarlier(w: SucceedsInfo['workspaces'][number]) {
  if (!props.hub) return;
  founding.value = w.id;
  try {
    await props.hub.openFolder(w.dir, false, 'found');
    succeeds.value = await props.api.succeeds().catch(() => succeeds.value);
  } catch (e) {
    message.value = { ok: false, text: (e as Error).message };
  } finally {
    founding.value = null;
  }
}
const earlierSays = (place: SucceedsInfo['workspaces'][number]['place']) =>
  place === 'owner' ? S.account.earlierOwner : place === 'in' ? S.account.earlierIn : place === 'yours' ? S.account.earlierYours : place === 'out' ? S.account.earlierOut : S.account.earlierGone;

async function renewDeclined() {
  if (!person.value) return;
  const alone = me.value?.identity?.ownedAlone ?? [];
  await done(await person.value.renewDeclined(), S.account.renewDeclined(alone));
}
async function renewStart() {
  if (lostDetails.value) lostDetails.value.open = true;
  if (!recoveryLine.value.trim() && person.value) recoveryLine.value = (await person.value.recoveryLine()) ?? '';
  lostDetails.value?.scrollIntoView({ block: 'nearest' });
}
/** The recovery key pasted, checked: whose, and which of their keys stay theirs (ticked). */
const recovering = shallowRef<{ name: string; keys: string[]; vouched?: { key: string; by: string; at: number }[]; revoked?: { key: string; names: string[] }[] } | null>(null);
const keepKeys = ref<string[]>([]);
/** Keys the identity's key revoked, kept as yours again by the recovery (0454): none ticked at first. */
const undoKeys = ref<string[]>([]);
/** Recovered here: the credentials the lost device had, listed (0454). */
const recoveredNow = ref(false);
async function checkRecovery() {
  if (!person.value) return;
  const r = await person.value.previewRecovery(recoveryLine.value.trim());
  if (typeof r === 'string') {
    message.value = { ok: false, text: r };
    return;
  }
  message.value = null;
  recovering.value = r;
  // Ticked at first only those the host suggests (0702, H3): whoever had the key may have vouched for their own.
  keepKeys.value = [...(r.suggested ?? r.keys)];
  undoKeys.value = [];
}
async function recover() {
  if (!person.value || !recovering.value) return;
  // The keys ticked, and those alone (0708): one not shown is never kept.
  const keep = recovering.value.keys.filter((k) => keepKeys.value.includes(k));
  const error = await person.value.recover(recoveryLine.value.trim(), keep, undoKeys.value);
  if (!error) {
    recovering.value = null;
    recoveryLine.value = '';
    recoveredNow.value = true;
  }
  await done(error, S.person.recovered);
}
/** A key among those to keep, by the device it is, where known. */
const keyName = (k: string) => me.value?.keys.find((x) => x.key === k)?.names?.[0] ?? null;
/** When a key to keep was vouched for (0702, H3), as a date; null where not known. */
const vouchedOn = (k: string) => {
  const at = recovering.value?.vouched?.find((v) => v.key === k)?.at;
  return at ? new Date(at).toLocaleDateString() : null;
};
</script>

<template>
  <div class="your-keys" data-testid="your-keys">
    <div v-if="sub" class="subpanel-head">
      <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="sub = null">{{ S.person.back(S.sections.you) }}</button>
      <h4 data-testid="subpanel-title">{{ subTitle }}</h4>
    </div>

    <!-- Add a device… (0435): where first; then for a computer or phone your identity, for it to take (0171), or for a
         browser a server's sign-in, approved here (0170). -->
    <section v-if="sub === 'add' && person" class="settings-part">
      <fieldset class="add-kind" data-testid="add-kind">
        <legend class="menu-facts">{{ S.account.addKind }}</legend>
        <label class="check">
          <input v-model="addKind" type="radio" value="device" :disabled="!me?.identity" data-testid="add-kind-device">
          <span>{{ S.account.addDevice }}<span class="menu-facts add-kind-about">{{ S.account.addDeviceAbout }}</span></span>
        </label>
        <label class="check">
          <input v-model="addKind" type="radio" value="browser" data-testid="add-kind-browser">
          <span>{{ S.account.addBrowser }}<span class="menu-facts add-kind-about">{{ S.account.addBrowserAbout }}</span></span>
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
      <SignInOnServer :person="person" :given-address="serverAt" />
    </section>

    <!-- Moving your identity (0454): the device to keep it shows four words, typed on the one keeping it now. -->
    <form v-if="sub === 'move' && person && me?.identity?.keyHere" class="settings-part" data-testid="subpanel-move" @submit.prevent="moveIt">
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
    <section v-if="sub === 'move' && person && me?.identity && !me.identity.keyHere" class="settings-part" data-testid="subpanel-move-here">
      <PairingCode :source="person.moving" :about="S.account.keepHereAbout" @close="sub = null" @paired="movedHere" />
    </section>

    <!-- An account on a server (0611): signing in or making one, or Move… either way between it and this device. -->
    <SignedByDevice v-if="sub === 'signed'" :api="api" />
    <section v-if="sub === 'account' && person?.account && accountAct" class="settings-part" data-testid="subpanel-account">
      <ServerAccount :account="person.account" :mode="accountAct!" :kept="account" :at="accountAt" :again="againAccount" @done="accountDone" />
    </section>

    <template v-if="!sub">
      <!-- Signed in to a server from this browser (0170): who, and their sign-in there. -->
      <section v-if="shell.signedIn" class="settings-part" data-testid="settings-signed-in">
        <p>{{ S.person.signedInTo(shell.signedIn.server, shell.signedIn.name) }}</p>
        <p class="menu-facts">{{ S.person.signedInAbout }}</p>
        <p v-if="shell.signedIn.shared" class="menu-facts" data-testid="signed-in-shared">{{ S.person.signedInShared }}</p>
        <div class="menu-actions">
          <button type="button" data-testid="your-sign-in" @click="shell.signedIn.account()">{{ S.person.yourSignIn }}</button>
          <button type="button" data-testid="sign-out" @click="shell.signedIn.signOut()">{{ S.person.signOut }}</button>
        </div>
      </section>

      <template v-if="person && me">

        <!-- Removed from another device of yours (0433), or added before Kuraa 0.29 (0727): signing in again brings this
             one back, where your identity is: at the server keeping it (your passkey), here (your presence), or from the
             device keeping it (the words) or your recovery key. -->
        <section v-if="me.removed && account && !me.identity?.keyHere" class="settings-part account-warning" data-testid="removed-here">
          <p role="alert">{{ me.addedBefore ? S.account.addedBeforeHere : S.account.removedHere }}</p>
          <p class="menu-facts">{{ S.account.againServerAbout(hostName(account.server)) }}</p>
          <div class="menu-actions"><button type="button" class="primary" data-testid="again-server" @click="againAtServer">{{ S.account.againServer }}</button></div>
        </section>
        <section v-else-if="me.removed && me.addedBefore && me.identity?.keyHere" class="settings-part account-warning" data-testid="removed-here">
          <p role="alert">{{ S.account.addedBeforeHere }}</p>
          <p class="menu-facts">{{ S.account.againHereAbout }}</p>
          <div class="menu-actions"><button type="button" class="primary" :disabled="againBusy" data-testid="again-here" @click="againHere">{{ S.account.again }}</button></div>
        </section>
        <form v-else-if="me.removed" class="settings-part account-warning" data-testid="removed-here" @submit.prevent="signInAgain">
          <p role="alert">{{ me.addedBefore ? S.account.addedBeforeHere : S.account.removedHere }}</p>
          <p class="menu-facts">{{ S.account.againAbout }}</p>
          <button v-if="!words" type="button" data-testid="again-words" @click="words = true; message = null">{{ S.person.showWordsHere }}</button>
          <PairingCode v-else :source="person.pairing" :about="S.person.wordsAbout" @close="words = false" @paired="paired" />
          <div class="person-row">
            <input v-model="againLine" :placeholder="S.account.againPlaceholder" spellcheck="false" autocapitalize="off" autocorrect="off" :aria-label="S.account.againLabel" data-testid="again-line">
            <button type="submit" class="primary" :disabled="!againLine.trim() || againBusy" data-testid="again">{{ S.account.again }}</button>
          </div>
        </form>

        <!-- Your recovery key on this device only (0577): said first, where you look, until you save it elsewhere; nothing
             else waits on it. -->
        <section v-if="me.identity?.recovery === 'here' || recoveryNote" :class="['settings-part', 'person-recovery', { 'account-warning': me.identity?.recovery === 'here' }]" data-testid="person-recovery">
          <template v-if="me.identity?.recovery === 'here'">
            <p>
              {{ S.account.recoveryHere }}
              <button v-if="!saving" type="button" class="link" data-testid="recovery-save" @click="saving = true">{{ S.account.saveRecovery }}</button>
            </p>
            <template v-if="saving">
              <p class="menu-facts">{{ S.person.recoveryHere }}</p>
              <div class="menu-actions">
                <button type="button" data-testid="recovery-copy" @click="copyRecovery">{{ S.person.copyRecovery }}</button>
                <button type="button" data-testid="recovery-saved" @click="savedFromTop">{{ S.person.recoverySaved }}</button>
              </div>
            </template>
          </template>
          <p v-if="recoveryNote" :class="['menu-facts', recoveryNote.ok ? '' : 'person-error']" data-testid="recovery-note" role="status">{{ recoveryNote.text }}</p>
        </section>

        <!-- Your devices, by name: this one first, renamed in its row; each other removed by one asked act. -->
        <section v-if="me.identity" class="settings-part" data-testid="your-devices">
          <h4 class="account-head">{{ S.account.devices }}</h4>
          <ul class="account-devices">
            <li v-for="d in devices" :key="d.key" :class="{ here: d.here }" :data-testid="`device-row:${d.name}`">
              <div class="account-device-line">
                <span class="account-device-name" :title="d.names.length > 1 ? d.names.join(', ') : undefined">{{ d.name }}</span>
                <span v-if="d.here" class="device-tag">{{ S.account.thisDevice }}</span>
                <span v-if="d.key === holderKey" class="device-tag" data-testid="device-keeps">{{ S.account.keeps }}</span>
                <span v-else-if="facts(d)" class="menu-facts">{{ facts(d) }}</span>
                <button v-if="!d.here" type="button" class="account-device-remove" :title="S.account.removeTitle(d.name)" :data-testid="`remove-device:${d.name}`" @click="removing = d; message = null">{{ S.account.remove }}</button>
              </div>
              <!-- Vouched for before statements (0702), in none of your workspaces since 0712: removed and added again (0727). -->
              <p v-if="d.before" class="menu-facts account-device-before" :data-testid="`device-before:${d.name}`">{{ S.account.addedBefore }}</p>
              <!-- Several browsers signing in through one server (0533): each beneath it, removed alone. -->
              <ul v-if="d.browsers.length > 1" class="account-browsers">
                <li v-for="b in d.browsers" :key="b.key" class="account-device-line" :data-testid="`device-browser:${b.label}`">
                  <span>{{ b.label }}</span>
                  <span v-if="b.seen" class="menu-facts">{{ S.account.seen(ago(b.seen)) }}</span>
                  <button type="button" class="account-device-remove" :title="S.account.removeTitle(b.name)" :data-testid="`remove-device:${b.name}`" @click="removeBrowser(b)">{{ S.account.remove }}</button>
                </li>
              </ul>
            </li>
          </ul>
          <SubpanelLink :title="S.account.add" testid="open-add-device" @open="sub = 'add'" />
          <SubpanelLink v-if="me.identity.keyHere !== 'memory' && !account" :title="me.identity.keyHere ? S.account.move : S.account.keepHereInstead" testid="open-move" @open="sub = 'move'" />
          <SubpanelLink :title="S.account.signed" :about="S.account.signedAbout" testid="open-signed" @open="sub = 'signed'" />
          <!-- The bridge between your control and a server's (0611): either way, as Move… is between your devices. -->
          <SubpanelLink v-if="accountMode === 'move-in'" :title="S.serverAccount.moveIn" :about="S.serverAccount.moveInAbout" testid="open-account-move-in" @open="sub = 'account'" />
          <SubpanelLink v-else-if="accountMode === 'move-out'" :title="S.serverAccount.moveOut" :about="S.serverAccount.moveOutAbout" testid="open-account-move-out" @open="sub = 'account'" />
          <!-- Several people on this device (0402): signing out, so someone else can use it; with your devices (0484).
               Who else is signed in here is not said (0690): the app's People menu has them. -->
          <div v-if="people && hub" class="account-sign-out menu-actions" data-testid="settings-sign-out">
            <button type="button" :title="S.onDevice.signOutTitle" data-testid="device-sign-out" @click="signingOut = true">{{ S.onDevice.signOut }}</button>
          </div>
        </section>
      </template>

      <!-- Signing out where your devices are not listed (no identity yet): a section of its own. -->
      <section v-if="people && hub && !(person && me?.identity)" class="settings-part" data-testid="settings-sign-out">
        <div class="menu-actions"><button type="button" :title="S.onDevice.signOutTitle" data-testid="device-sign-out" @click="signingOut = true">{{ S.onDevice.signOut }}</button></div>
      </section>
      <SignOutDialog v-if="signingOut && people && hub" :hub="hub" :out-of-sight="people.outOfSight" @cancel="signingOut = false" />

      <!-- Your identity (0484): who you are here, your recovery key, where the key is kept, then folded what is rarely
           needed. Under your devices, as it is read and acted on less often than they are. -->
      <section v-if="person && me" class="settings-part account-folded" data-testid="your-identity">
        <h4 class="account-head">{{ S.account.identityHead }}</h4>
        <!-- Who you are here, and your recovery key's state. -->
        <div class="account-top" data-testid="person-key">
          <p class="menu-facts" data-testid="you-here">
            <template v-if="me.identity">{{ S.account.signedIn(me.identity.name, deviceName ?? null) }}<HelpTip :text="S.person.markedHelp" /></template>
            <template v-else>{{ S.account.noIdentity }}</template>
          </p>
          <template v-if="me.identity">
            <p v-if="me.identity.recovery === 'here'" class="menu-facts" data-testid="recovery-only-here">{{ S.account.recoveryHereShort }}</p>
            <p v-else-if="me.identity.recovery === 'missing'" class="menu-facts" data-testid="recovery-missing">
              {{ S.account.recoveryMissing }}
              <button type="button" class="link" data-testid="recovery-have-it" @click="recoverySaved">{{ S.account.recoveryHaveIt }}</button>
            </p>
            <p v-else class="menu-facts" data-testid="recovery-fine">{{ S.account.recoverySaved }}</p>
            <!-- Where its key is (0454): kept nowhere that outlasts Kuraa, or not here at all. -->
            <p v-if="me.identity.keyHere === 'memory'" class="menu-facts" data-testid="identity-key-memory">{{ S.account.identityKeyMemory }}</p>
            <p v-else-if="me.identity.keyHere === null && account" class="menu-facts" data-testid="identity-key-server">
              {{ S.serverAccount.kept(serverName(account.server), account.email) }}
              <button type="button" class="link" data-testid="account-change-email" @click="changing = 'email'; sub = 'account'">{{ S.serverAccount.changeEmail }}</button>
            </p>
            <AccountPasskeys v-if="me.identity.keyHere === null && account && person?.account" :account="person.account" :email="account.email" />
            <p v-else-if="keyGoneHere" class="menu-facts" data-testid="identity-key-gone">{{ S.account.identityKeyGone }}</p>
            <p v-else-if="me.identity.keyHere === null" class="menu-facts" data-testid="identity-key-elsewhere">{{ S.account.identityKeyElsewhere(holderName) }}</p>
            <!-- No key store (0576): this device's own keys in files, said where the line above about the identity's does not. -->
            <p v-if="me.keysInFiles && me.identity.keyHere !== 'memory'" class="menu-facts" data-testid="keys-in-files">{{ S.account.keysInFiles }}</p>
            <!-- Renamed while its key is in the system's key store (0578): said by it once you confirm it is you. -->
            <div v-if="me.identity.nameToSay" class="account-warning" data-testid="name-to-say">
              <p class="menu-facts">{{ S.account.nameToSay(me.identity.name) }}</p>
              <div class="menu-actions"><button type="button" :disabled="sayingName" data-testid="say-name" @click="sayName">{{ S.account.sayName }}</button></div>
            </div>
            <!-- From before its log named a backup key (0702, 3d): renewed once, by recovering it with the recovery key. -->
            <div v-if="me.identity.renew && !me.identity.movedWithout" class="account-warning" data-testid="renew-identity">
              <p class="menu-facts">{{ S.account.renew }}</p>
              <div class="menu-actions">
                <button type="button" data-testid="renew-start" @click="renewStart">{{ S.account.renewStart }}</button>
                <button type="button" data-testid="renew-no-key" @click="renewDeclined">{{ S.account.renewNoKey }}</button>
              </div>
            </div>
            <!-- Moved from this device's key by a move it never made (0702, M6): its key kept, the move to stop. -->
            <div v-if="me.identity.movedWithout" class="account-warning" data-testid="moved-without">
              <p class="menu-facts">{{ S.account.movedWithout }}</p>
              <div class="menu-actions"><button type="button" :disabled="stoppingMove" data-testid="stop-move" @click="stopMove">{{ S.account.stopMove }}</button></div>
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
              <strong>{{ w.name }}</strong> <span class="menu-facts">{{ earlierSays(w.place) }}</span>
              <button v-if="w.place === 'owner' && hub" type="button" :disabled="founding !== null" :data-testid="`earlier-found:${w.name}`" @click="foundEarlier(w)">{{ S.account.foundAgainHere }}</button>
            </li>
          </ul>
        </div>
        <!-- An emergency: what recovering costs said before the key is asked for. -->
        <details ref="lostDetails" data-testid="account-lost">
          <summary>{{ S.account.lost }}</summary>
          <p class="menu-facts">{{ S.account.lostAbout }}</p>
          <form class="pref-group subpanel-group" @submit.prevent="checkRecovery">
            <h4>{{ S.person.recoverHeading }}</h4>
            <div class="person-row">
              <input v-model="recoveryLine" :placeholder="S.person.recoverPlaceholder" spellcheck="false" autocapitalize="off" autocorrect="off" :aria-label="S.person.recoverLabel" data-testid="recover-line" @input="recovering = null">
              <button type="submit" :disabled="!recoveryLine.trim()" data-testid="recover-check">{{ S.person.recoverCheck }}</button>
            </div>
            <div v-if="recovering" data-testid="recover-confirm">
              <p class="menu-facts">{{ recovering.keys.length ? S.person.recoverWhose(recovering.name) : S.person.recoverNoKeys }}</p>
              <ul v-if="recovering.keys.length" class="person-keys">
                <li v-for="k in recovering.keys" :key="k">
                  <label><input v-model="keepKeys" type="checkbox" :value="k"> {{ keyName(k) ?? '' }} <code :title="k">{{ short(k) }}</code><span v-if="vouchedOn(k)" class="menu-facts"> · {{ S.person.vouchedOn(vouchedOn(k)!) }}</span></label>
                </li>
              </ul>
              <!-- Removed by the key this recovery replaces (0454): taken back where ticked. -->
              <template v-if="recovering.revoked?.length">
                <p class="menu-facts">{{ S.person.recoverRevoked }}</p>
                <ul class="person-keys" data-testid="recover-revoked">
                  <li v-for="r in recovering.revoked" :key="r.key">
                    <label><input v-model="undoKeys" type="checkbox" :value="r.key" :data-testid="`recover-undo:${r.key.slice(0, 8)}`"> {{ r.names.join(', ') }} <code :title="r.key">{{ short(r.key) }}</code></label>
                  </li>
                </ul>
              </template>
              <div class="menu-actions"><button type="button" class="danger" data-testid="recover" @click="recover">{{ S.person.recover }}</button></div>
            </div>
          </form>
        </details>
        <!-- Lost for good (0738, 0752): apart from recovering, as it is another road. A new identity, made here in its
             place, takes what is yours from it; it founds again what you owned and is invited back to the rest. -->
        <details data-testid="account-lost-for-good">
          <summary>{{ S.account.lostForGood }}</summary>
          <p class="menu-facts">{{ S.account.lostForGoodAbout }}</p>
          <div v-if="people && hub && me?.identity" class="menu-actions"><button type="button" class="danger" data-testid="make-new-in-place" @click="makeNewInPlace">{{ S.account.makeNewInPlace }}</button></div>
        </details>
        <!-- Being you from another device: the usual way is the welcome's (0386); here only where this device has no
             identity yet (0484): one that has is Add a device…'s other end, and moves its identity by Move your identity…. -->
        <details v-if="!me.identity" :open="signInOpen" data-testid="account-sign-in-here" @toggle="signInOpen = ($event.target as HTMLDetailsElement).open">
          <summary>{{ S.account.signInHere }}</summary>
          <div class="pref-group subpanel-group">
            <p class="menu-facts">{{ S.account.signInHereAbout }}</p>
            <SubpanelLink v-if="accountMode === 'sign-in'" :title="S.serverAccount.open" :about="S.serverAccount.openAbout" testid="open-account-sign-in" @open="sub = 'account'" />
            <button v-if="!words" type="button" data-testid="person-words" @click="words = true; message = null">{{ S.person.showWordsHere }}</button>
            <PairingCode v-else :source="person.pairing" :about="S.person.wordsAbout" @close="words = false" @paired="paired" />
          </div>
        </details>
        <details class="person-advanced" data-testid="person-advanced">
          <summary>{{ S.account.keys }}</summary>
          <p class="menu-facts">{{ S.person.signing }}<code :title="me.signing" data-testid="signing-key">{{ short(me.signing) }}</code>{{ S.person.signingAbout }}</p>
          <p v-if="me.identity" class="menu-facts" data-testid="identity">
            {{ S.person.identity }}<code :title="me.identity.id">{{ short(me.identity.id) }}</code>{{ S.person.identityAbout }}
          </p>
          <ul v-if="keyRows.length > 1" class="person-keys">
            <li v-for="d in keyRows" :key="d.key" :data-testid="`key:${d.key.slice(0, 8)}`">{{ d.name }} <code :title="d.key">{{ short(d.key) }}</code></li>
          </ul>
        </details>
      </section>
    </template>

    <p v-if="message" :class="['menu-facts', message.ok ? '' : 'person-error']" data-testid="person-status" role="status">{{ message.text }}</p>
    <LostCredentials v-if="recoveredNow && person && !sub" :person="person" />
    <RemoveDeviceDialog v-if="removing" :name="removing.name" :seen="removing.seen" :browsers="removing.browsers.map((b) => b.label)" :remove="removeIt" :device-key="removing.key" :person="person" :holds="holderKey ? removing.key === holderKey : null" @cancel="removing = null" @removed="removed" />
  </div>
</template>

<style scoped>
.account-head { margin-top: 0; }
.account-sign-out { margin-top: 0.75rem; }
.account-top { margin-bottom: var(--sp-8); }
.account-top .menu-facts { margin: 0 0 var(--sp-6); }
.add-kind { border: 0; padding: 0; margin: 0; display: grid; gap: var(--sp-8); }
.add-kind legend { padding: 0; margin-bottom: 4px; }
.add-kind .check { display: grid; grid-template-columns: auto 1fr; gap: var(--sp-8); align-items: baseline; }
.add-kind-about { display: block; margin: 2px 0 0; }
.account-devices { list-style: none; margin: 8px 0 12px; padding: 0; }
.account-devices li { padding: var(--sp-6) 0; border-bottom: 1px solid var(--border); }
.account-devices li:last-child { border-bottom: none; }
.account-device-line { display: flex; align-items: baseline; gap: var(--sp-8); flex-wrap: wrap; }
.account-device-name { font-weight: 600; }
.account-device-remove { margin-left: auto; }
.account-device-before { margin: var(--sp-2) 0 0; }
/* What is known of a device (a server's browser, when it was seen) takes the room left on its line and wraps within it,
   its Remove… beside it: as a box its own width, long facts went to a line of their own and took the button with them. */
.account-device-line > .menu-facts { flex: 1 1 12ch; min-width: 0; }
.account-browsers { list-style: none; margin: var(--sp-6) 0 0; padding: 0 0 0 var(--sp-16); }
.account-browsers li { border-bottom: none; padding: var(--sp-2) 0; }
.account-folded details { margin: 6px 0; }
.account-folded summary { cursor: pointer; }
.account-warning { border-left: 3px solid var(--warn); padding-left: 0.75rem; margin: 0.25rem 0 0.75rem; }
.person-recovery .link { border: 0; background: none; padding: 0; color: var(--accent, var(--text)); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
</style>
