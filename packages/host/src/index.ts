import { randomBytes } from './crypto.js';
import { Host, type CloseOptions, type HostOptions } from './host.js';
import { withComponents } from './component-packages.js';
import { localUrl } from './http.js';
import { startLibgitThread } from './repositoryThreaded.js';
import { isNotesWorkspace } from './workspaceFormat.js';

export { Host, DEFAULT_TIMINGS, type CloseOptions, type CloseStep, type HostOptions, type HostTimings, type TreeEntry } from './host.js';
export { HttpError } from './errors.js';
export { gitVersion, useGit } from './git.js';
export { gitInUse, gitProgramFlag, gitWarning, repositoryAt, useGitProgram } from './repositoryAt.js';
export { lastResort, type LastResortOptions } from './lastresort.js';
export { closest, findTopic, helpFor, helpWanted, parseOrExplain, startTip, type HelpTopic } from './cli-help.js';
export { hostTopics } from './cli-topics.js';
export { refuseDownloads } from './downloads.js';
export { gitIdentity, initWorkspace, inspectFolder, readWorkspaceName, type FolderInfo } from './workspace.js';
export { defaultDataDir, type RunOptions, type RunDescription, type HostAllows } from './runner.js';
export { runProviders, type RunProviders } from './run-providers.js';
export { clientUrl, loadComponents, manifestProblem, serveComponentFile, withComponents, type ComponentClient, type ComponentManifest, type HostLanguage, type HostStyle, type HostTheme, type LoadedComponents } from './component-packages.js';
/** What this host serves of the core's points: the kits' newest versions, older majors and translations (0434 §2, §4). */
export { CORE_POINTS } from './manifest-schema.js';
export { loadHostHalf, setHostHalfLoader, type HostHalfLoader } from './host-halves.js';
/** The program as released, updating itself (0052), in either role (0099: @kuraa-writer/server's release.ts). */
export { compareVersions, isVersion } from './peers/versions.js';
export { PROTOCOL } from './peers/link.js';
/** A key pair kept in a file, made the first time (keys.ts): a server's own signing key (@kuraa-writer/server, 0099). */
export { keptKey, writePrivate, type KeyPair, type SecretPair } from './keys.js';
export { boxKeys, keepBoxKeys, keepXwingKeys, newBoxKeys, newXwingKeys, openSealedTo, sealTo, sealToKey, xwingKeys, type BoxKeys } from './boxKey.js';
export { keepXwingNamed, nameXwing, readXwingStatement, xwingWord, xwingWordHolds, type XwingStatement } from './peers/xwingNamed.js';
/** A folder's own key store (0709): a server device, its keys sealed by its person's passkeys. */
export { useFolderKeyStore } from './folderStores.js';
export { moveCredentialsToStore } from './credentials.js';
export { forgetHeld, signingPair, SIGNING, storedPair } from './storedKeys.js';
export { SIGN_IN_WORDS, formatWords, parseWords, randomWords } from './peers/words.js';
/** The built web client, served from a folder (0170: a server's sign-in page and its assets). */
export { serveStaticFrom } from './http.js';
export { PUBLISHED_CSP, type PublishedPage } from './publications.js';
export type { JoinOptions, JoinProgress, Joined } from './peers/join.js';
export { Hub, startHub, shared as sharedWorkspace, slugOf, defaultWorkspacesFolder, isLoopback, EMPTY_TOKEN, OWNER_OFF, SERVER_DEVICE_OWNER_OFF, type HubOptions, type DeviceServer, type DeviceServers, type DeviceSource, type HubWorkspace, type HubList, type FolderListing, type RunningHub, type ServerHub, type ServerRole, type Entry as HubEntry } from './hub.js';
export { DeviceBudget, SAVING_BATTERY } from './budget.js';
export { DeviceMemory } from './memory.js';
export { appPlatform, hostReport, type AppCall, type AppPlatform } from './appPlatform.js';
export { SettingsStore, DEFAULT_SETTINGS, DATA_MARKER, settingsFrom, readSettings, writeSettings, checkDataDir, fromSettings, type Settings, type SettingsView } from './settings.js';
export type { PeerOptions, PeersStatus, DeviceInfo } from './peers/peers.js';
export type { LinkInfo } from './peers/members.js';

/** Say which version of kuraa this process runs, as released (0099): devices on an older one learn a newer is out. */
export async function setKuraaVersion(version: string | null): Promise<void> {
  (await import('./peers/versions.js')).setKuraaVersion(version);
}

/** Say that this process updates itself to each release (a server with --auto-update, 0284): told to devices (0293). */
export async function setUpdatesItself(on: boolean): Promise<void> {
  (await import('./peers/versions.js')).setUpdatesItself(on);
}

/** A device runs a newer release of kuraa (0099): at most once an hour. */
export async function onNewerRelease(fn: (version: string) => void): Promise<() => void> {
  const { versionNews } = await import('./peers/versions.js');
  versionNews.on('release', fn);
  return () => versionNews.off('release', fn);
}

/** Call `fn` when a device of a workspace runs a newer kuraa than this one (it will not sync until this one is updated). */
export async function onNewerVersion(fn: (protocol?: number, workspace?: string) => void): Promise<() => void> {
  const { versionNews } = await import('./peers/versions.js');
  versionNews.on('newer', fn);
  return () => versionNews.off('newer', fn);
}

/** A server's side of your servers (0442): its line, the key it listens on, the listener (loaded only when called). */
export function serverAdds() {
  return import('./peers/serverAdd.js');
}
export type { AddAnswer, AddRequest, CheckedIdentity, ComponentSet, IdentitySigner, ServerAbout, ServerForPeopleShown, ServerAccountsShown, ServerGivenShown, ServerInvitationShown, ServerLine, ServerPerson, ServerPeopleRole, ServerSettingKey, ServerSettingsChange, ServerSettingsChanged, ServerSettingsShown, ServerSmtpShown, ServerWorkspaceShown } from './peers/serverAdd.js';

/** The meeting point (0806, step 2): a server waiting there for its people, a device finding them (loaded only when called). */
export function meetingPoint() {
  return import('./peers/meeting.js');
}
export type { Met, MetAt, MeetingAnswer, MeetingPoint } from './peers/meeting.js';

/** Pairing words (0171): a line offered as four words, or fetched by them (loaded only when called). */
export function pairingWords() {
  return import('./peers/pairing.js');
}
export type { OfferEnd, PairOffer } from './peers/pairing.js';
export { sameSecret } from './crypto.js';

/** A person's key on this computer: make, read, export, import (peers/person.ts; loaded only when called). */
export function personKeys() {
  return import('./peers/person.js');
}
export type { Person, Vouched } from './peers/person.js';
export { keepRevoked, revokedByItself } from './peers/revoked.js';
export { checkVouched, logGoesOn, readVouched, resolveLog } from './peers/approvals.js';
export { homePersonFile, kuraaHome, personFile, statementNumber } from './peers/person.js';
export { verifyBy, verifyHex, isP256, lowS, p256Signer, edSigner, type Signer } from './peers/keyKinds.js';
export { isHexKey, isSignature } from './peers/shapes.js';
export { DevicePeople, FIRST, isPersonFolder, type PersonHere } from './devicePeople.js';
export { DeviceHub, folderLabel, type DeviceHubOptions, type PeopleOnHub, type PersonStart } from './deviceHub.js';
export { personTag } from './person-word.js';
export { deviceEntry, hubAddress, keepConsole, keepPort, newHubToken, portFree, startDeviceHub, type DeviceEntry, type DeviceEntryOptions, type DeviceHubFor, type DeviceShared, type HubAddress } from './deviceEntry.js';
export { forServerDevice, youDir, type YouSource } from './youStore.js';
export { lockForProcess, lockHolder, processAlive } from './processLock.js';
export { endChildGroups } from './programs.js';
// A server device's person's present key (0174, step 2): changes to the workspace signed in their browser.
// What a server keeping an identity signs with it for a device of its person's (0702), one type for both (0713).
export type { AccountAct } from '@kuraa-writer/kernel/account';
export { accountAskMessage, serverInfoMessage, accountGivenMessage, accountGoneMessage, accountYouMessage, keyNameMessage, revokeKeyMessage, statementMessage, vouchMessage } from './peers/records.js';
// An identity's log, made, read and followed (0611: a server keeping identities makes them, and takes them in by a move).
export { incept, moveBody, moveText, readEvent, resolve as resolveIdentity, rotate, vouchCounts, type KeyEvent, type UnsignedMove } from './peers/kel.js';
export { backupKeyOf, backupNamed, backupOf, type BackupKeys } from './peers/backupKey.js';
export { openSealed, sign, signer, signHex, SignRefused, useSigner, type Role } from './signer.js';
export { startSigner } from './signerProgram.js';

/** Whose device joins, where a caller names no one: the keys of the one person this process keeps (PersonKeys, 0719). */
type KeysOrOne<T extends { keys: import('./peers/person.js').PersonKeys }> = Omit<T, 'keys'> & { keys?: T['keys'] };
const keysOrOne = async <T extends { keys?: import('./peers/person.js').PersonKeys }>(o: T) => {
  const { PersonKeys, personFile } = await import('./peers/person.js');
  return { ...o, keys: o.keys ?? new PersonKeys(personFile()) };
};

/** Join a workspace from an invite link (loads the peer layer, and Hyperswarm with it, only when called). */
export async function joinWorkspace(o: KeysOrOne<import('./peers/join.js').JoinOptions>) {
  return (await import('./peers/join.js')).joinWorkspace(await keysOrOne(o));
}

/** Copy a workspace for another computer of a person in it, from a device of it on this computer (0170: a server device). */
export async function copyFromDevice(o: KeysOrOne<import('./peers/join.js').CopyOptions>) {
  return (await import('./peers/join.js')).copyFromDevice(await keysOrOne(o));
}

/** An invite link bound to one signing key (0698): its key's secret half out, its word for that key in; null where it cannot be. */
export async function linkBoundTo(code: string, signer: string) {
  return (await import('./peers/invite.js')).boundTo(code, signer);
}

/** An invite link, read (its workspace, expiry, grant), unchecked: refused if it is not one (0170: joining from a browser). */
export async function readInviteLink(code: string) {
  return (await import('./peers/invite.js')).decodeLink(code);
}

/** A host a hub keeps (0497): in the hub's process, handed what is asked of it (`host.answer`, `host.take`), on no port. */
export interface KeptHost {
  host: Host;
  token: string;
  close(o?: CloseOptions): Promise<void>;
}

/** A host on a port of its own. */
export interface RunningHost extends KeptHost {
  url: string;
}

type StartOptions = Omit<HostOptions, 'token'> & { token?: string };

/** Start a host on a git working tree: listening, or (`listens: false`) kept by a hub, which hands it its requests. */
export async function startHost(given: StartOptions & { listens: false }): Promise<KeptHost>;
export async function startHost(given: StartOptions & { listens?: true }): Promise<RunningHost>;
export async function startHost(given: StartOptions): Promise<RunningHost | KeptHost> {
  startLibgitThread();
  // The components named by package (0196): their features, formats and data, before the host is made.
  const options = await withComponents(given);
  const token = options.token ?? randomBytes(18).toString('base64url');
  // A notes workspace (0601 §2): opened as one, with Markdown alone, whatever this host was given.
  const notes = options.notes ?? (await isNotesWorkspace(options.dir));
  const host = new Host({ ...options, token, notes });
  const address = await host.start();
  const close = (o?: CloseOptions) => host.close(o);
  return address ? { host, url: localUrl(address), token, close } : { host, token, close };
}
