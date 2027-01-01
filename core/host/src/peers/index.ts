// The way into the peer layer (1000 S2): what the rest of the host takes of it, named here and taken from here, so that
// what is in this folder besides is the layer's own to move (eslint.config.js, PEERS_PAST_THE_FACE, says who goes past
// it: what the layer itself is built on, which this would bring back round). The modules of the layer import each other,
// never this.
//
// What is given by name is loaded with it, and is no more than the host and the hub load as they start in any case. The
// rest, Hyperswarm's peers, live editing, a server's talk, pairing, is loaded as it is first asked for (`loadPeers` and the
// others below).
export { checkVouched, logGoesOn, readVouched, resolveLog } from './approvals.js';
export { backupKeyOf, backupNamed, backupOf, type BackupKeys } from './backupKey.js';
export { backupXwingHere } from './backupXwing.js';
export { DEVICE_NAME_MAX, deviceLabel, unnamedDevice } from './config.js';
export { opCounts } from './cuts.js';
export { DATA, dataRefs, fetchedFrom, type DataChannel, type PeerData } from './data.js';
export { POLICY_TRAILER, REFUSING, WORKSPACE_TRAILER, refusalsIn, trailers, type GateResult } from './gate.js';
export type { AskedKey, MoveInPending } from './holder.js';
export { portableFrom, portableOf, withoutKeyRecords, type PortableWorkspace, type YouSource } from './portable.js';
export { Identity } from './identity.js';
export { decodeLink, type InviteLink } from './invite.js';
export { Unreached, copyFromBackup, copyFromDevice, joinWorkspace, type CopyOptions, type JoinOptions, type JoinProgress, type Joined, type ServersToCopyFrom } from './join.js';
export { failedJoins } from './joinReport.js';
export { eventHash, incept, moveBody, moveText, readEvent, resolve, rotate, vouchCounts, type KeyEvent, type UnsignedMove } from './kel.js';
export { edSigner, isP256, lowS, p256Signer, verifyBy, verifyHex, type Signer } from './keyKinds.js';
export type { KeyNaming } from './keyRecords.js';
export { PastVersionsFacts, PastVersionsSetting, letGoListFor, madeWhole, openedListFor, pastVersionsHealth, unaccountedFor, type LetGoItem, type PastVersionsHealth, type WholeCopies } from './letGo.js';
export { PROTOCOL } from './link.js';
export { askMeetingAt, askMeetingPoint, meetKeyAt, together, type MeetingAnswer, type MeetingPoint, type Met, type MetAt } from './meeting.js';
export { sameName, type ClaimShown, type LinkInfo } from './members.js';
export type { PeerNode } from './node.js';
export { checkReached, unreadableOf } from './objectCheck.js';
export { offeredFor, offeredList, offeredWord, offeredWords, offersForMe, type Offer, type OfferedFor } from './offers.js';
export { onlyHereAt } from './onlyHere.js';
export type { OfferEnd, OpaqueRunner, PairKind, PairOffer, PairOptions } from './pairing.js';
export type { ApartDevice, DeviceInfo, PeerOptions, Peers, PeersStatus } from './peers.js';
export { LINE_RETIRED, backupXwingNameable, backupsOfLine, createPerson, deleteKeys, homePersonFile, identityAct, identityUnderApp, keysOut, keysTogether, kuraaHome, nameBackupXwingHere, personFile, personHere, readPerson, readRecoveryLine, recoveryKeyOf, severalPeople, signingFile, signingKey, statementNumber, vouchedHere, whileIdentityHeld, type KeysKnown, type Person, type Vouched } from './person.js';
export { PersonKeys, deviceFor, personOf } from './personKeys.js';
export { LINK_ENDED_HERE } from './policyMaking.js';
export type { GoingOnAt } from './going-on.js';
export type { Founding } from './founding.js';
export type { ForkKnown } from './forksKnown.js';
export { originHere } from './origin.js';
export { WORKSPACE, everyoneSpace, hashedPath, type Publication } from './policy.js';
export type { SignedEntry } from './policyOps.js';
export type { SettledRecords } from './policyOrder.js';
export type { Reread } from './reading.js';
export { accountAskMessage, accountGivenMessage, accountGoneMessage, accountYouMessage, keyNameMessage, readRecord, revokeKeyMessage, serverInfoMessage, signedEntry, statementMessage, vouchMessage, type MemberRecord, type RecordKind } from './records.js';
export { keepRevoked, revokedByItself, revokedFile, revokedKeys, type Revoked } from './revoked.js';
export type { RoomsAcross, RoomView, RoomsHost } from './rooms.js';
export type { AskOptions, AsIdentity, CheckedIdentity, IdentitySigner, JoinAnswer, JoinRequest, ListenOptions, Named, RefusalCode, Refused, ServerPeopleRole } from './serverAdd.js';
export { SEALED_REFS } from './sealedDamage.js';
export { readOn, type ReadOn } from './readOn.js';
export { checkLine, checkName, readServerLine, type ServerLine } from './serverLine.js';
export { hexKey, isHexKey, isSignature } from './shapes.js';
export type { BoxPair } from './spaceKeys.js';
export type { DismissedLines, SyncHost } from './sync-host.js';
export { compareVersions, heardNewerData, isVersion, kuraaVersion } from './versions.js';
export { identitiesOf, personOfKey, whoOf } from './who.js';
export { SIGN_IN_WORDS, formatWords, isPairCode, parseWords, randomWords } from './words.js';
export { MOST_PATH, type Asker, type MessageWork, type StreamWork, type WorkAnswer, type WorkKind, type WorkMade } from './work.js';
export type { OfferingDevice, WorkElsewhere, WorkGiven } from './workElsewhere.js';
export { keptWord, keptWordHolds, keyToVouch, type KeptSaid } from './keptKey.js';
export { keepXwingNamed, nameXwing, readXwingStatement, xwingWord, xwingWordHolds, type XwingStatement } from './xwingNamed.js';
export { keepBackupHalf, personKeyForAccount, readPersonKeyStatement, type PersonKeyOffered, type PersonKeyStatement } from './personKey.js';
export { NOT_A_COMPUTER, yoursAskMessage, yoursNonce, type YoursAsk } from './yoursAsk.js';

// Modules of the layer loaded where first asked for, each whole: the peers and what brings the network with them, and those
// handed on as they are. A function each, so that a bundle holds only those it asks for (the notes host's: no live editing).
export const loadApprovals = () => import('./approvals.js');
export const loadBackupKey = () => import('./backupKey.js');
export const loadHolder = () => import('./holder.js');
export const loadGoingOn = () => import('./going-on.js');
export const loadInvite = () => import('./invite.js');
export const loadJoin = () => import('./join.js');
export const loadMeeting = () => import('./meeting.js');
export const loadPairing = () => import('./pairing.js');
export const loadPeers = () => import('./peers.js');
export const loadPerson = () => import('./person.js');
export const loadPersonKey = () => import('./personKey.js');
export const loadPersonKeys = () => import('./personKeys.js');
export const loadRelay = () => import('./relay.js');
export const loadRooms = () => import('./rooms.js');
export const loadServerAdd = () => import('./serverAdd.js');
export const loadVersions = () => import('./versions.js');
export const loadXwingNamed = () => import('./xwingNamed.js');
