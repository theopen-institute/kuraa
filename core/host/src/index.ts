export { startHost, joinWorkspace, copyFromDevice, type KeptHost, type RunningHost } from './host-start.js';
import { loadInvite, loadMeeting, loadPairing, loadPerson, loadPersonKeys, loadRelay, loadVersions } from './peers/index.js';
import { loadServerTalk } from './serverAdmin.js';
export { componentSetOf } from './serverSets.js';
export { Host, DEFAULT_TIMINGS, type CloseOptions, type CloseStep, type HostOptions, type HostTimings, type TreeEntry } from './host.js';
export { HttpError } from './base/errors.js';
/** One way to answer a request (0831 R4): a table of routes, answered by dispatch; JSON sent, and read within a limit. */
export { BODY_MAX, bodyLimit, dispatch, readJson, send, SENT, serve, withStatus, type Asked, type RouteIn } from './http-core.js';
export { gitVersion, useGit } from './git.js';
export { gitInUse, gitProgramFlag, gitWarning, repositoryAt, useGitProgram } from './repositoryAt.js';
export { lastResort, type LastResortOptions } from './lastresort.js';
export { closest, findTopic, helpFor, helpWanted, parseOrExplain, startTip, type HelpTopic } from './cli-help.js';
export { hostTopics } from './cli-topics.js';
export { refuseDownloads } from './downloads.js';
export { gitIdentity, initWorkspace, inspectFolder, readWorkspaceName, type FolderInfo } from './workspace.js';
export { defaultDataDir, type RunOptions, type RunDescription, type HostAllows } from './run-environment.js';
export { runProviders, type RunProviders } from './run-providers.js';
export { componentsCommand } from './components-cli.js';
export { clientUrl, loadComponents, manifestProblem, serveComponentFile, withComponents, type ComponentClient, type ComponentManifest, type HostLanguage, type HostStyle, type HostTheme, type LoadedComponents } from './component-packages.js';
/** What this host serves of the core's points: the kits' newest versions, older majors and translations (0434 §2, §4). */
export { CORE_POINTS, manifestSchema, ofOptionType, scopeOf, scopeProblem, type OptionSchema, type OptionsSchema } from './manifest-schema.js';
/** A component's options (1001 §4, 1000 M1): checked, typed from a command line, given. */
export { givenOptions, keptOptions, optionAssignment, optionFlags, optionProblem, optionsFor, optionTyped, type OptionsMade, type OptionValue } from './component-options.js';
// What a server's parts are opened, kept and reached by (1001), as every part is: core/server's serverParts.ts.
export { featureProblem } from './feature-shape.js';
export { carryServer, type Carried } from './carries/index.js';
export { closePart, openPart, partLife, PartClosed, type PartLife } from './part-lifetime.js';
export { checkedFetch } from './network.js';
export { serveTyped } from './feature-routes.js';
export { sendFeatureFile } from './http-core.js';
export { loadHostHalf, setHostHalfLoader, type HostHalfLoader } from './host-halves.js';
/** The program as released, updating itself (0052), in either role (0099: @kuraa-writer/server's release.ts). */
export { compareVersions, isVersion } from './peers/index.js';
export { PROTOCOL } from './peers/index.js';
/** A key pair kept in a file, made the first time (keys.ts): a server's own signing key (@kuraa-writer/server, 0099). */
export { keptKey, writePrivate, type KeyPair, type SecretPair } from './base/keys.js';
export { homeAsTilde, makeReport, packReport, REPORT_MOST, reportsOrigin, sealReport, sendReport, unpackReport, type Report, type ReportWhy } from './reports.js';
export { openReport, xwingMake, xwingPublicOf } from './signerCore.js';
export { boxKeys, keepBoxKeys, keepXwingKeys, newBoxKeys, newXwingKeys, openSealedTo, sealToKey, xwingKeys, type BoxKeys } from './boxKey.js';
export { keepXwingNamed, nameXwing, readXwingStatement, xwingWord, xwingWordHolds, type XwingStatement } from './peers/index.js';
export { personKeyForAccount, readPersonKeyStatement, type PersonKeyOffered, type PersonKeyStatement } from './peers/index.js';
export { keptWord, keptWordHolds, keyToVouch, type KeptSaid } from './peers/index.js';
/** A folder's own key store (0709): a server device, its keys sealed by its person's passkeys. */
export { useFolderKeyStore } from './folderStores.js';
export { moveCredentialsToStore } from './credentials.js';
export { forgetHeld, forgetKeyFile, signingPair, SIGNING, storedPair } from './storedKeys.js';
export { SIGN_IN_WORDS, formatWords, parseWords, randomWords } from './peers/index.js';
/** The built web client, served from a folder (0170: a server's sign-in page and its assets). */
export { StaticFiles } from './static-files.js';
export { absent, isThere, isThereFollowing, readBytesIfThere, readIfThere, readIfThereSync, setAsideUnreadable, syncTree, writeAtomic } from './base/files.js';
export { PUBLISHED_CSP, type PublishedPage } from './publications.js';
export type { JoinOptions, JoinProgress, Joined } from './peers/index.js';
export { JOINING_MARK } from './hub-joins.js';
export { keptFolderOf, sweepKept } from './putAway.js';
export type { HubQueries } from './hub-nodes.js';
export { Hub, startHub, shared as sharedWorkspace, slugOf, defaultWorkspacesFolder, isLoopback, EMPTY_TOKEN, OWNER_OFF, SERVER_DEVICE_OWNER_OFF, type HubOptions, type HubCommonOptions, type AppHubOptions, type ServerHubOptions, type ServerDeviceHubOptions, type DeviceServer, type DeviceServers, type DeviceSource, type HubWorkspace, type HubList, type FolderListing, type RunningHub, type ServerHub, type ServerRole, type Entry as HubEntry } from './hub.js';
export { readSecretFile, seenOnCommandLine } from './base/secretGiven.js';
export { DeviceBudget, SAVING_BATTERY } from './budget.js';
export { DeviceMemory } from './memory.js';
export { appPlatform, hostReport, type AppCall, type AppPlatform } from './appPlatform.js';
export { SettingsStore, DEFAULT_SETTINGS, DATA_MARKER, settingsFrom, readSettings, writeSettings, checkDataDir, fromSettings, type Settings, type SettingsView } from './settings.js';
export type { PeerOptions, PeersStatus, DeviceInfo } from './peers/index.js';
export type { LinkInfo } from './peers/index.js';

/** Say which version of kuraa this process runs, as released (0099): devices on an older one learn a newer is out. */
export async function setKuraaVersion(version: string | null): Promise<void> {
  (await loadVersions()).setKuraaVersion(version);
}

/** Say that this process updates itself to each release (a server with --auto-update, 0284): told to devices (0293). */
export async function setUpdatesItself(on: boolean): Promise<void> {
  (await loadVersions()).setUpdatesItself(on);
}

/** A device runs a newer release of kuraa (0099): at most once an hour. */
export async function onNewerRelease(fn: (version: string) => void): Promise<() => void> {
  const { versionNews } = await loadVersions();
  versionNews.on('release', fn);
  return () => versionNews.off('release', fn);
}

/** Call `fn` when a device of a workspace runs a newer kuraa than this one (it will not sync until this one is updated). */
export async function onNewerVersion(fn: (protocol?: number, workspace?: string) => void): Promise<() => void> {
  const { versionNews } = await loadVersions();
  versionNews.on('newer', fn);
  return () => versionNews.off('newer', fn);
}

/** A server's side of your servers (0442): its line, the key it listens on, the listener, reading every request (loaded only when called). */
export function serverAdds() {
  return loadServerTalk();
}
export type { CheckedIdentity, IdentitySigner, RefusalCode, ServerLine, ServerPeopleRole } from './peers/index.js';
export type { AddAnswer, AddRequest, ComponentSet, ServerAbout, ServerAccountsShown, ServerForPeopleShown, ServerGivenShown, ServerInvitationShown, ServerPerson, ServerSettingKey, ServerSettingsChange, ServerSettingsChanged, ServerSettingsShown, ServerSmtpShown, ServerWorkspaceShown } from './serverAdmin.js';

/** The meeting point (0806, step 2): a server waiting there for its people, a device finding them (loaded only when called). */
export function meetingPoint() {
  return loadMeeting();
}
export type { Met, MetAt, MeetingAnswer, MeetingPoint } from './peers/index.js';

/**
 * A server's relay keeps its key (0850): read from `file` (made there the first time), and kept by the process's relay
 * from then on, so that members name it in invite links and their answers. Its key, hex.
 */
export async function keepServerRelayKey(file: string): Promise<string> {
  const { keepRelayKey, keptRelayKey } = await loadRelay();
  const pair = await keptRelayKey(file);
  keepRelayKey(pair);
  return pair.publicKey.toString('hex');
}

/** Pairing words (0171): a line offered as four words, or fetched by them (loaded only when called). */
export function pairingWords() {
  return loadPairing();
}
export type { OfferEnd, PairOffer } from './peers/index.js';
export { sameSecret } from './base/crypto.js';

/** A person's key on this computer: make, read, export, import (peers/person.ts; loaded only when called). */
export async function personKeys() {
  const [person, keys] = await Promise.all([loadPerson(), loadPersonKeys()]);
  return { ...person, ...keys };
}
export type { Person, Vouched } from './peers/index.js';
export { keepRevoked, revokedByItself } from './peers/index.js';
export { checkVouched, logGoesOn, readVouched, resolveLog } from './peers/index.js';
export { homePersonFile, kuraaHome, personFile, statementNumber } from './peers/index.js';
export { verifyBy, verifyHex, isP256, lowS, p256Signer, edSigner, type Signer } from './peers/index.js';
export { isHexKey, isSignature } from './peers/index.js';
export { DevicePeople, FIRST, isPersonFolder, type PersonHere } from './devicePeople.js';
export { DeviceHub, folderLabel, type DeviceHubOptions, type PeopleOnHub, type PersonStart } from './deviceHub.js';
export { personTag } from './person-word.js';
export { deviceEntry, hubAddress, keepPort, newHubToken, portFree, startDeviceHub, type DeviceEntry, type DeviceEntryOptions, type DeviceHubFor, type DeviceShared, type HubAddress } from './deviceEntry.js';
/** The start every device's host passes through (1000 S1): its log, errors borne, memory and network heard, its data folder held. */
export { deviceStart, keepConsole, type DeviceStart, type DeviceStartOptions } from './deviceStart.js';
export { forServerDevice, youDir, type YouSource } from './youStore.js';
export { joinedByLink, workspaceIdAt } from './base/workspaceFile.js';
export { lockForProcess, lockHolder, processAlive } from './processLock.js';
export { endChildGroups, runProgram, runProgramSync } from './programs.js';
// A server device's person's present key (0174, step 2): changes to the workspace signed in their browser.
// What a server keeping an identity signs with it for a device of its person's (0702), one type for both (0713).
export type { AccountAct } from '@kuraa-writer/kernel/account';
export { accountAskMessage, serverInfoMessage, accountGivenMessage, accountGoneMessage, accountYouMessage, keyNameMessage, revokeKeyMessage, statementMessage, vouchMessage } from './peers/index.js';
/** What an owner's identity signs to hand a workspace on (0979), which a server keeping the identity signs for it. */
export { handoverText } from '@kuraa-writer/kernel/signed';
// An identity's log, made, read and followed (0611: a server keeping identities makes them, and takes them in by a move).
export { incept, moveBody, moveText, readEvent, resolve as resolveIdentity, rotate, vouchCounts, type KeyEvent, type UnsignedMove } from './peers/index.js';
export { backupKeyOf, backupNamed, backupOf, type BackupKeys } from './peers/index.js';
export { openSealed, sign, signer, signHex, SignRefused, useSigner, type Role } from './signer.js';
export { startSigner } from './signerProgram.js';

/** An invite link bound to one signing key (0698): its key's secret half out, its word for that key in; null where it cannot be. */
export async function linkBoundTo(code: string, signer: string) {
  return (await loadInvite()).boundTo(code, signer);
}

/** An invite link, read (its workspace, expiry, grant), unchecked: refused if it is not one (0170: joining from a browser). */
export async function readInviteLink(code: string) {
  return (await loadInvite()).decodeLink(code);
}
export { appBegan, pageStartLine, sinceAppBegan, startLine } from './startTimeline.js';
