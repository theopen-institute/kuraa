// The client's words for you (0044): this device's name, your keys and who uses this device, pairing words, your
// identity's recovery key and passkey, your identity in a server's control, the person signed in, and your servers. Each
// section made with `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings;
// strings.ts puts them together as `S`.
import { messages } from '@kuraa-writer/language-kit';
import { either, list, listOf, quote } from './wording.js';

export const identityStrings = {
  /** This device's name (0332): asked when Kuraa first starts here, and in Settings › You. */
  device: messages('core', {
    label: 'This device’s name',
    /** A suggestion: your first name and the device's kind. */
    suggestion: (first: string, kind: string) => `${first}’s ${kind}`,
    kinds: { iphone: 'iPhone', ipad: 'iPad', phone: 'phone', tablet: 'tablet', mac: 'Mac', pc: 'PC', computer: 'computer' },
    failed: (why: string) => `This device could not be named: ${why}`,
  }, 'device'),

  /** Your keys in Settings › You (0433): who you are, on which devices, and the acts that change that. */
  account: messages('core', {
    /**
     * Your identity's first line (0772): what it is called and where it is kept, in every case; not who is signed in,
     * which is the device's (0402). `device`: this device's name.
     */
    keptHere: (name: string, device: string | null) => `Your identity key, for ${name}, is kept on this device${device ? `, ${device},` : ''} in its key store.`,
    /** Where the host runs outside the app, or in development (0454): its key in a file. */
    keptInFile: (name: string, device: string | null) => `Your identity key, for ${name}, is kept on this device${device ? `, ${device},` : ''} in a file readable by your account.`,
    /** No key store (0454): the key kept only while Kuraa runs. */
    keptInMemory: (name: string, device: string | null) => `Your identity key, for ${name}, is kept on this device${device ? `, ${device},` : ''} only until Kuraa closes. Keep your recovery key safe: it brings your identity key back.`,
    keptElsewhere: (name: string, holder: string | null) => `Your identity key, for ${name}, is kept on ${holder ?? 'another device of yours'}. Adding or removing a device is done there.`,
    /** In a server account (0611). */
    keptByServer: (name: string, server: string, email: string) => `Your identity key, for ${name}, is kept by ${server}, under ${email}.`,
    /** Your settings say this device keeps it, but it has not the key (0748). */
    keptGone: (name: string) => `Your identity key, for ${name}, was kept on this device, which no longer has it: it was moved to another device of yours, or is gone from this device’s key store. If another device of yours keeps it, adding or removing a device is done there. If none does, recover your identity key with your recovery key, under Recovery options…`,
    noIdentity: 'Set your name in Settings › You, and what you save here is marked as yours.',
    /** Under Your identity in Settings › You while it is so (0577, 0760), and in the welcome. */
    recoveryHere: 'Your recovery key is on this device only. If this device is lost, your recovery key is lost with it, and with it the way to get your identity key back.',
    /** Once you said you saved it (0066, 0577): Kuraa has removed its copy, so it is wherever you put it. */
    recoverySaved: 'You keep your recovery key: Kuraa no longer has it.',
    recoverySavedHelp: 'It was given to you when you made your identity key, to keep somewhere safe. With it, you can take your identity key back if someone else may have it.',
    /** In Your identity's (?) (0767): its key's first digits, beside what it does. */
    identityKey: (start: string) => `Your identity key begins ${start}. It vouches for the signing key of each of your devices.`,
    /** A device with no key store: its own keys in files (0576). */
    keysInFiles: 'This device has no key store, so its keys are kept in files, readable by your account.',
    identityKeyElsewhere: (holder: string | null) => `Your identity key is kept on ${holder ?? 'another device of yours'}. Adding or removing a device is done there.`,
    /** Your settings say this device keeps your identity, but it has not the key (0748): moved, and not yet said, or gone from its key store. */
    identityKeyGone: 'This device kept your identity key, but no longer has it: it was moved to another device of yours, or is gone from this device’s key store. If another device of yours keeps it, adding or removing a device is done there. If none does, recover your identity key with your recovery key, under Recovery options…',
    /** The device keeping your identity, in its row (0454). */
    keeps: 'keeps your identity key',
    move: 'Move your identity key…',
    moveTitle: 'Move your identity key',
    /** Where it goes, chosen in Move your identity… where both are open (0767): as Add a device…'s choice. */
    moveKind: 'Where your identity key goes',
    moveToDevice: 'Another computer or phone of yours',
    moveToDeviceAbout: 'It shows four words; you type them here.',
    moveToServer: 'An account on a server',
    moveAbout: 'On the device that is to keep your identity key, open Settings › You and choose Keep your identity key on this device…, then type the four words it shows here. This device then goes on as one of your devices, vouched for.',
    moveLabel: 'The four words the other device shows',
    movePlaceholder: 'four words',
    moveGo: 'Move',
    movingAsks: (name: string) => `${quote(name)} asks to keep your identity key.`,
    movingYes: 'Move it there',
    notMoved: (name: string) => `Your identity key stays here: ${name} was not given it.`,
    moved: (name: string) => `Your identity key is kept on ${name} now.`,
    keepHereInstead: 'Keep your identity key on this device…',
    keepHereAbout: 'Type these four words on the device keeping your identity key now, in Settings › You › Move your identity key…. Your identity key then moves here, as a new key made on this device.',
    keptHereNow: 'Your identity key is kept on this device now.',
    movedWithout: 'Your identity key was moved from this device by a move it never made: someone may have a copy of it. This device kept it. Stop the move now, so that whoever made it cannot act as you, then recover your identity key with your recovery key.',
    stopMove: 'Stop the move',
    moveStopped: 'The move is stopped: neither it nor this device can change your identity key now. Recover your identity key with your recovery key to go on.',
    // 0578: renamed while the identity's key is in the system's key store, which Kuraa reads only when you confirm it is you.
    nameToSay: (name: string) => `Your workspaces still show your old name. Your identity key says ${quote(name)} to them once you confirm it is you.`,
    sayName: 'Confirm…',
    nameSaid: 'Your workspaces show your new name as they sync.',
    // TRANSITION(0702, until 0.31): the renew prompt's words
    // 0702 (3d, third part): an identity from before its log named a backup key, renewed once by recovering it.
    renew: 'Your identity key was made before this version of Kuraa. Renew it once with your recovery key: your devices stay signed in, you get a new recovery key to save, and any old copy of your identity key stops working.',
    renewStart: 'Renew…',
    // 0736: no recovery key to renew with; asked no more. `alone`: workspaces you own with no one else in them.
    renewNoKey: 'I don’t have it',
    renewDeclined: (alone: string[]) => `Kuraa won’t ask again. Your identity key works as before, but without your recovery key it can’t be taken back if this device is lost: your other devices would go on as you, and no new one could be added. A server keeping your identity key would let you sign in with your passkey on any device.${alone.length ? ` No one else is in ${listOf(alone.map(quote))}: if your identity key is lost, a new one of yours founds it again from its folder.` : ''}`,
    // 0806, step 4: an identity from before its backup key had an X-Wing half, asked for its recovery key once.
    backupXwing: 'Use your recovery key once more, so that with every device of yours lost, a new one opens your sealed spaces from what your servers keep.',
    backupXwingHere: 'Confirm…',
    backupXwingPaste: 'Your recovery key',
    backupXwingUse: 'Use it',
    backupXwingDone: 'Your recovery key now opens your sealed spaces from what your servers keep.',
    // 0453, M4: not on this device, and never said to be saved (from before Kuraa asked, or lost as it was written).
    recoveryMissing: 'Your recovery key is not on this device. Without it, a lost device cannot be recovered from.',
    recoveryHaveIt: 'I have it saved',
    saveRecovery: 'Save it…',
    devices: 'Your devices',
    thisDevice: 'this device',
    unnamed: (key: string) => `A device of yours (${key})`,
    seen: (ago: string) => `seen ${ago}`,
    serverDevice: 'browser on a server',
    remove: 'Remove…',
    /** A device's own view (0767), opened from its row: its signing key's first digits, in full when pointed at. */
    deviceKeyTitle: (key: string) => `Its signing key, vouched for by your identity key: ${key}`,
    hereKeyTitle: (key: string) => `This device’s signing key, made here; it never leaves: ${key}`,
    browsers: 'Browsers signing in there',
    removeTitle: (name: string) => `Stop ${name} syncing your workspaces`,
    add: 'Add a device…',
    /** What kind of device, chosen in Add a device…: the steps differ (0435). */
    addKind: 'Where you will use Kuraa',
    addDevice: 'Another computer or phone',
    addDeviceAbout: 'It shows four words; you type them here. Your identity key stays here.',
    /** Add a device… where your server keeps your identity (0702): as the host says when asked. */
    addDeviceServer: 'Your identity key is kept on your server: sign in on the new device with your account there, and it is added to your devices.',
    /** Adding a device (0454): the words it shows, typed on the device holding your identity. */
    addDeviceWords: 'On the new device, choose Sign in from another device, and type the four words it shows here while it stays open. No one from Kuraa will ever ask you for them.',
    addDeviceLabel: 'The words your new device shows',
    addDevicePlaceholder: 'four words',
    addDeviceGo: 'Add',
    added: (name: string) => `${name} is one of your devices now. Your identity key stays on this one.`,
    /** A device's request, shown before anything is signed for it (0473 W4). */
    asks: (name: string) => `${quote(name)} asks to be one of your devices.`,
    asksAbout: 'Say yes only if that is the device showing these words, and it is yours. Nothing is signed for it until you do.',
    asksYes: 'It’s mine',
    asksNo: 'Not mine',
    notAdded: (name: string) => `${name} was not added. Nothing was signed for it.`,
    addBrowser: 'A browser, on a server',
    addBrowserAbout: 'Type the four words the server’s sign-in page shows.',
    /** Settings › You: who you are here, your recovery key and the keys (0484). */
    identityHead: 'Your identity key',
    /** 0753, in a dialog since 0759: the button opening it. */
    lost: 'Recovery options…',
    worksHere: 'Your identity key works on this device. Make a new one only if someone else may have it and you can’t recover it.',
    lostAbout: 'With your recovery key, replace your identity key with a new one, shutting out any device someone else may have. Your other devices then sign in again, and you save a new recovery key.',
    /** 0752: lost for good (no recovery key, no device or server keeping it), succeeded by a new identity (0738). */
    lostForGoodAbout: 'Without your recovery key, and with no device or server of yours keeping your identity key, it can’t be taken back. Make a new identity key instead: it takes your settings, themes and credentials from this device. Then ask an admin of each workspace you were in to invite you back in your place. For a workspace you owned, claim ownership of it from its folder here; where no folder of it is left to you, ask someone in it to claim it for you and then invite you back as its owner.',
    makeNewInPlaceButton: 'Sign out and make a new one',
    /** The new identity, on the device where it took a lost one's place (0752). */
    succeeds: (name: string) => `In the place of ${name}`,
    carried: (settings: number, themes: number, credentials: number) => {
      const what = [settings ? `${settings} setting${settings === 1 ? '' : 's'}` : '', themes ? `${themes} theme${themes === 1 ? '' : 's'}` : '', credentials ? `${credentials} credential${credentials === 1 ? '' : 's'}` : ''].filter(Boolean);
      return `${what.length ? `Taken from it: ${list(what)}.` : 'Nothing of yours was left to take from it.'} Pair your servers again, and add your other devices.`;
    },
    carrying: 'Your settings, themes and credentials are taken from it as your settings open.',
    earlierOwner: 'You owned it: claim ownership of it, reclaiming it as its owner.',
    earlierIn: 'Ask an admin of it to invite you back in your place.',
    earlierInAsk: (admins: string[]) => `Ask ${either(admins)}, an admin of it, to invite you back in your place.`,
    earlierYours: 'You are in it again.',
    earlierOut: 'You were no longer in it.',
    earlierGone: 'Its folder is no longer here.',
    /** 0753: what does not come along to a new identity by itself. */
    earlierAgain: 'Your servers and your other devices knew the lost identity key: pair each server again (Your servers), and add each device again (Add a device…).',
    signInHere: 'Sign in here as you from another device',
    signInHereAbout: 'Show four words here and type them on the device holding your identity key (Settings › You › Add a device…).',
    replaceAsk: (name: string) => `This device stops working as ${name}. To let someone else use Kuraa here, sign out instead.`,
    replace: 'Replace it',
    /** A device whose key your identity revoked, from another device of yours: it comes back by signing in again. */
    removedHere: 'This device was removed from your workspaces on another of your devices. Sign in again to use them here.',
    again: 'Sign in again',
    againAbout: 'Type the four words shown here on the device holding your identity key (Settings › You › Add a device…), or recover your identity key with your recovery key.',
    /** 0753: the recovery key in the one recovery panel, not a field of its own. */
    againWithKey: 'I have my recovery key',
    againDone: 'Signed in again: your workspaces sync here again.',
    /** Out only as a device added before Kuraa 0.29 (0727): nothing removed it. */
    addedBeforeHere: 'This device was added before Kuraa 0.29, so your workspaces no longer count it as yours. Sign in again to use them here.',
    /** Your identity kept on this device (0727): it states this device again, once you confirm it is you. */
    againHereAbout: 'Your identity key is kept on this device: confirm it is you, and it counts this device as yours again.',
    /** Your identity kept on a server (0611): signed in again there, with your passkey. */
    againServerAbout: (server: string) => `Your identity key is kept on ${server}: sign in again there with your passkey.`,
    againServer: 'Sign in again with your passkey…',
    /** Signed in with your account before the server named this device's quantum-safe key (0871). */
    xwingUnnamed: 'New keys to sealed spaces, and to your settings, can’t reach this device: it signed in before your server could name its quantum-safe key. Sign in again to name it.',
    /** Removing one of your devices (0433): one dialog, from Account and from a workspace's People. */
    removeAsk: (name: string, seen: string | null) => (seen ? `Remove ${name} (seen ${seen})?` : `Remove ${name}?`),
    removeWhat: 'It stops syncing your workspaces and no longer counts as you. It keeps the copies it has, and can come back by signing in again.',
    recentlySeen: (ago: string) => `It was in use ${ago}. Is it really gone?`,
    /** A server's place removed with the browsers signing in through it (0533). */
    removeBrowsers: (browsers: string[]) => `${listOf(browsers)} ${browsers.length === 1 ? 'signs' : 'sign'} in there, and ${browsers.length === 1 ? 'is' : 'are'} signed out with it.`,
    elsewhere: 'It is lost or stolen: block it from my workspaces',
    elsewhereWarning: 'Warning: this alone does not shut it out for good.',
    elsewhereWhat: 'It still holds your identity key, so whoever has it can sign in as you again. Recover your identity key next (Settings › You › Lost a device…) to block it for good.',
    /** Lost or stolen, where your identity is on this device (0435): blocked, then your identity recovered at once. */
    recoverWhat: (name: string) => `Your identity key is also replaced with a new one, so the copy on ${name} counts for nothing. Whoever recovers your identity key first keeps it, so do it now.`,
    recoverKeyHere: 'Your recovery key is on this device, and is used.',
    recoverKeyAsk: 'Paste the recovery key you saved when you made your identity key.',
    recoverKeyLabel: 'Your recovery key',
    recoverNoKey: (name: string) => `Warning: without your recovery key, ${name} is blocked only until whoever has it signs in as you again.`,
    keepAsk: 'Your other devices keep syncing. Untick any you also doubt.',
    notSuggested: (names: string[]) => `${list(names)} ${names.length > 1 ? 'are' : 'is'} unticked: your identity key vouched for ${names.length > 1 ? 'them' : 'it'} by a key this device never knew as yours, so whoever has the lost device may have added ${names.length > 1 ? 'them' : 'it'}. Tick any that are yours, then confirm again.`,
    blockRecover: (name: string) => `Block ${name} and recover my identity key`,
    blockOnly: (name: string) => `Block ${name} only`,
    /** A lost device that never held your identity (0473, W2): removing it is enough. */
    keyOnlyWhat: (name: string) => `${name} never held your identity key, only a key of its own, so removing it is enough: it can no longer act as you, and each workspace it was in gets a new secret. No recovery is needed.`,
    recoveredNotRemoved: (name: string, why: string) => `Your identity key is recovered, and kept on this device now, but ${name} could not be removed yet: ${why}. Try again.`,
    recoverAgain: 'Recover my identity key',
    recovering: 'Recovering…',
    recoverNotYours: 'That recovery key is someone else’s.',
    blockedNotRecovered: (name: string, why: string) => `${name} is blocked, but your identity key was not recovered: ${why}`,
    recoveredTitle: (name: string) => `${name} is blocked, and your identity key recovered`,
    recoveredWhat: 'A new recovery key was made on this device. Save it somewhere safe, away from your devices.',
    recoveredOthers: (names: string[]) => `${list(names)} ${names.length > 1 ? 'keep' : 'keeps'} syncing, as ${names.length > 1 ? 'devices' : 'a device'} of yours: your identity key is kept on this one now.`,
    /** The list a recovery ends with (0454): the credentials the lost device had. */
    lostCredentials: 'The lost device had the credentials your devices share. Kuraa cannot revoke them: change each where it was made.',
    /**
     * What to do about one credential: the component that keeps it (by its name for people, else the name it is kept
     * by), on which site for one kept by site, whose account it reaches, and what the component says to do where it was
     * made (its `revoke`, 0474), else the core's sentence.
     */
    credentialAdvice: (c: { name: string; account: string | null; label?: string; site?: string; revoke?: string }): string =>
      `${c.label ?? c.name}${c.site ? ` on ${c.site}` : ''}${c.account ? ` (${c.account})` : ''}: ${c.revoke ?? 'change it where it was made, and enter the new one in Kuraa.'}`,
    removedRecovered: (name: string) => `${name} is blocked, and your identity key recovered.`,
    removeButton: (name: string) => `Remove ${name}`,
    removing: 'Removing…',
    removed: (name: string) => `${name} is removed. It can come back by signing in again on it.`,
    // 0727: a device vouched for before statements (0702), in none of your workspaces since 0712: removed and added again.
    addedBefore: 'Added before Kuraa 0.29: remove it, then add it again.',
    addedBeforeTag: 'added before 0.29',
    /** What this device signed (0743, step 5): its signer's log, in this device's own view (0767). */
    signedTitle: 'What this device signed',
    signedAbout: 'Kuraa does not ask before each: see what it signed, and what it refused.',
    signedLoading: 'Reading what this device signed…',
    signedSince: (when: string) => `Signed with this device’s key and your identity key since Kuraa started, ${when}:`,
    signedNothing: 'Nothing yet.',
    signedNotKept: 'This version of the app does not keep a list of what it signs: update it to see one.',
    signedByIdentity: 'By your identity key',
    signedByDevice: 'By this device',
    signedCount: (signed: number, refused: number) => `${signed}${refused ? ` · ${refused} refused` : ''}`,
    signedRefusedHead: 'Refused lately',
    signedKinds: {
      versions: 'Versions kept in a workspace’s history',
      records: 'A workspace’s records',
      policy: 'Who may do what in a workspace',
      spaces: 'Keys and logs of sealed parts',
      devices: 'Your devices, vouched for',
      names: 'Devices’ names',
      removed: 'Devices and accounts removed',
      settings: 'Your settings',
      sealed: 'Sealed for a device',
      servers: 'Your servers and accounts',
      invitations: 'Invitations and links',
      rooms: 'Rooms',
      other: (kind: string) => `Other (${kind})`,
    },
    removedElsewhere: (name: string) => `${name} is removed, and your workspaces have new secrets. Recover your identity key next to block it for good.`,
    /** How long ago: just now, minutes, hours, days, else the date. */
    ago: { now: 'just now', minute: 'a minute ago', minutes: (n: number) => `${n} minutes ago`, hour: 'an hour ago', hours: (n: number) => `${n} hours ago`, day: 'yesterday', days: (n: number) => `${n} days ago`, on: (date: string) => `on ${date}` },
  }, 'account'),

  /** Several people on one device (0402): signing out of it, and who is using it. */
  /** Recovery options (0753, 0759), asked in a dialog: what happened, then what to do. */
  trouble: messages('core', {
    title: 'Recovery options',
    whatAsk: 'What happened?',
    device: 'A device of mine is lost or stolen',
    deviceAbout: 'Remove it, so it can no longer act as you.',
    key: 'Someone else may have my identity key',
    keyAbout: 'With your recovery key, replace your identity key with a new one, shutting out any device they have.',
    lost: 'My identity key is lost for good',
    lostAbout: 'No device or server of mine keeps it, and I don’t have my recovery key.',
    deviceTitle: 'Remove a lost device',
    deviceWhat: 'Removing a device stops it syncing your workspaces. Where it kept your identity key, Remove… also blocks it and recovers your identity key, in one go.',
    noDevices: 'No other device of yours is listed, so there is none to remove.',
    lostTitle: 'Make a new identity key in its place',
    stays: (name: string) => `You are signed out of ${name}, which stays on this device with its workspaces. Your settings, themes and credentials are taken over by the new identity key once it is made.`,
  }),
  onDevice: messages('core', {
    /** The welcome's last offer, where others are kept on this device. */
    whoIs: 'Continue as someone already on this computer',
    whoIsAbout: 'Kuraa on this computer already knows these people. Choose your name to carry on as you left it.',
    switching: (name: string) => `Signing in as ${name}…`,
    /** Settings › You. */
    signOut: 'Sign out…',
    signOutTitle: 'Sign out of Kuraa on this device, so someone else can use it',
    signOutAsk: 'Sign out of this device?',
    signOutAbout: 'Your workspaces stop syncing here until you sign in again. Anyone using this device can sign back in as you by choosing your name.',
    signOutComputer: 'Your workspaces stay where they are, and anyone using this computer can open their folders.',
    signOutPhone: 'Your workspaces stay on this device, out of the Files app’s sight until you sign in again.',
    remove: 'Remove my workspaces from this device',
    removeAbout: 'Their folders are deleted here, once their newest work is on another of your devices or a server.',
    onlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device of yours has yet. Removing ${names.length === 1 ? 'it' : 'them'} now loses that work.`,
    keepAndSignOut: 'Keep them and sign out',
    removeAnyway: 'Remove them anyway',
    signOutButton: 'Sign out',
    signingOut: 'Signing out…',
    /** Signing out from the desktop app's Accounts menu: the page covered meanwhile. */
    signingOutAbout: 'Saving your work and syncing it before you go.',
    failed: (why: string) => `Could not sign out: ${why}`,
    /** Deleting your keys as you sign out (step 3): warned of, never refused. */
    deleteKeys: 'Delete my keys from this device',
    deleteKeysWarning: 'To sign in here again you will need another device of yours, or your recovery key.',
    noOtherDevice: 'No other device of yours is known to this one: to sign in again, here or anywhere, you will need your recovery key.',
    recoveryOnlyHere: 'Your recovery key is on this device only, and is deleted with the rest: save it somewhere safe first.',
    lastCopy: 'This is the only device with your identity key, and your recovery key is not saved elsewhere. If you delete your keys, no one can sign in as you again.',
    credentialsLost: (names: string[]) => `Lost with your keys, as only this device has them: ${list(names)}.`,
    showRecovery: 'Show my recovery key',
    recoveryLabel: 'Your recovery key',
    recoverySaved: 'I have saved it',
    deleteAnywayAsk: 'Delete your keys anyway?',
    deleteAnywayAbout: 'Your work stays in your workspaces, but no one can sign in as you again.',
    deleteAnyway: 'Delete them anyway',
    /** Signing in again where your keys were deleted. */
    signInAs: (name: string) => `Sign in as ${name}`,
    signInAsAbout: (name: string) => `${name}’s keys were deleted when they signed out. Paste their recovery key: it signs them in again here.`,
    signInAsLabel: 'Recovery key',
    signInAsButton: 'Sign in',
    signingInAs: 'Signing in…',
    notThem: (name: string) => `Not ${name}?`,
    /** An identity already on this computer: someone whose keys were deleted, and forgetting them. */
    keysGone: 'signs in again',
    forget: 'Forget',
    forgetTitle: (name: string) => `Take ${name} off this device, with the workspaces kept for them`,
    forgetAsk: (name: string) => `Forget ${name}? Their name, their settings and the workspaces kept for them are deleted from this device.`,
    forgetOnlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device has yet: forgetting loses it.`,
    forgetAnyway: 'Forget anyway',
  }, 'onDevice'),

  // Pairing words (0171): a line shown as four words for another computer to type, while both are online.
  pairing: messages('core', {
    getting: 'Making a code…',
    waiting: (minutes: number) => `Waiting for the other computer… The code lasts ${minutes} minutes, and works once.`,
    paired: 'Done: the other computer has it.',
    expired: 'The code expired before it was used.',
    refused: 'Wrong words were typed too often, so this code no longer works. Make a new one.',
    cancelled: 'This code no longer works.',
    again: 'New code',
    stop: 'Stop',
  }, 'pairing'),

  /** An act needing your identity's key, where a server keeps it (0611, 0702: no line is pasted any more). */
  identityLine: messages('core', {
    /** Where a server keeps your identity (0611): its key lent for this act, by your passkey used on its page (0643). */
    accountTitle: 'Confirm with your passkey',
    accountAbout: (server: string, email: string) => `${server} keeps your identity key, and this needs it. Confirm it is you with your passkey on ${server}’s page (${email}): it lends the key to this device for this alone, and it is kept nowhere.`,
  }, 'identityLine'),

  /** Your identity in a server's control (0611): an account, signed in to with a passkey on the server's page (0643), and Move… both ways. */
  serverAccount: messages('core', {
    open: 'Sign in with a server account…',
    openAbout: 'On a server that keeps your identity key for you',
    title: 'Sign in with a server account',
    about: 'A server that offers accounts keeps your identity key for you: you sign in on any device with a passkey, on the server’s page in your browser, and make your account there if you have none. You can move your identity key to a device of your own at any time.',
    server: 'Server',
    serverPlaceholder: 'kuraa.example.org',
    serverGo: 'Continue',
    domains: (domains: string[]) => `This server keeps accounts only for addresses at ${domains.join(', ')}.`,
    byInvitation: 'Its accounts are made only by people its owner invites: an invitation is mailed to you.',
    email: 'Email address',
    sendPasscode: 'Send a passcode',
    passcodeSent: (email: string) => `A passcode was sent to ${email}. Type it here; it works for ten minutes.`,
    passcode: 'Passcode',
    passcodePlaceholder: '6 digits',
    confirm: 'Continue',
    /** Where the server keeps it, said as it is chosen (0611). */
    byServerAbout: 'A lost passkey is replaced by a passcode mailed to you.',
    signedIn: (server: string) => `Signed in. ${server} keeps your identity key.`,
    /** Signing in again on this device (0433, 0727), at the server keeping your identity. */
    againExplain: (server: string) => `Sign in with your passkey on ${server}’s page, and this device is yours again, with a new key. Sign in to your own account: another is refused.`,
    /** Your passkey used on the server's page (0643): what for, then waiting for the page to send you back, or its code typed. */
    approveAbout: (server: string, what: string) => `This goes on at ${server}, in your browser: ${what}. Kuraa goes on once the page sends you back here.`,
    approveWhat: (kind: string) =>
      ({
        'sign-in': 'sign in with your passkey, or make your account there with your email address',
        act: 'confirm it is you with your passkey',
        'move-in': 'prove your email address, and make a passkey to sign in with',
        'move-out': 'confirm it is you with your passkey',
        email: 'confirm it is you with your passkey',
      } as Record<string, string>)[kind] ?? kind,
    approveOpen: 'Continue in your browser',
    approveWaiting: (server: string) => `Waiting for ${server}… Use your passkey on its page, which sends you back here.`,
    approveAgain: 'Open the page again',
    approveTyped: 'Or type the code the page shows',
    approveCode: 'Code',
    approveGo: 'Continue',
    approveNotCode: 'The code is the eight digits the page shows.',
    moveInAbout: 'Sign in on any device with a passkey',
    moveInTitle: 'Move your identity key to a server account',
    moveInExplain: 'The server keeps your identity key from then on, and you sign in on any device with a passkey made on its page. Your recovery key stays yours: with it, you can always take your identity key back.',
    movedIn: (server: string) => `Your identity key is kept by ${server} now. Sign in on your other devices with your passkey.`,
    moveOut: 'Keep your identity key on this device instead…',
    moveOutAbout: 'Take it back from the server, which then deletes your account',
    moveOutTitle: 'Keep your identity key on this device',
    moveOutExplain: (server: string) => `${server} hands your identity key to this device, which makes a new one in its place; then it deletes your account. Nothing it kept can act as you after. Your other devices go on as they are.`,
    movedOut: 'Your identity key is kept on this device now.',
    movedOutRecovery: 'Your identity key is kept on this device now, with a new recovery key: save it somewhere safe (Your identity key, below).',
    changeEmail: 'Change its address…',
    passkeys: 'Passkeys',
    passkeyMade: (made: string, used: string) => `made ${made}, last used ${used}`,
    passkeyNeverUsed: 'never',
    passkeyByEmail: 'added by email',
    passkeyWaits: (when: string) => `opens your identity key on ${when}: if you did not add it, remove it before then`,
    passkeyRemove: 'Remove…',
    passkeyRemoveAsk: (label: string) => `Remove the passkey “${label}” from your account? It no longer signs in. You confirm with a passkey on your server’s page.`,
    passkeyRemoved: (label: string) => `“${label}” removed: it no longer signs in to your account.`,
    passkeyAdd: 'Add a passkey…',
    passkeyLinkOpened: 'Make the passkey on the page your browser opened: its link works once, for a few minutes.',
    passkeysByMail: (email: string) => `A code mailed to ${email} can add a passkey`,
    passkeysByMailAbout: 'On: whoever reads that mail can add a passkey, and so act as you. Off: a passkey is added only from a device of yours. On at first where your server can restore your account by mail. You confirm with a passkey on your server’s page.',
    passkeysByMailServer: (email: string) => `A code mailed to ${email} can add a passkey: your server’s admins chose that for everyone there.`,
    changeEmailTitle: 'Change your account’s address',
    changeEmailExplain: (server: string) => `The new address is proved by a passcode mailed to it; then your passkey, on ${server}’s page. ${server} mails both addresses, and your other devices learn the new one as they next ask it for something.`,
    emailChanged: (email: string) => `Your account’s address is ${email} now.`,
    newEmail: 'New email address',
    leftOnServer: (server: string, why: string) => `${server} did not delete your account (${why}). Nothing it kept can act as you, but ask whoever runs it to delete it.`,
  }, 'serverAccount'),

  person: messages('core', {
    notManagedHere: 'Your identity key is managed only on the computer running this host, while it is not open to the network',
    markedHelp: 'What you save on this computer is marked as yours.',
    serverIntro: 'Make a server one of your devices, to use Kuraa there from any browser, signed in with a passkey. Its address, as its sign-in page shows it:',
    serverAddress: 'The server’s address',
    serverAddressPlaceholder: 'https://kuraa.example.org',
    serverContinue: 'Continue',
    serverDeviceMade: (server: string) => `${server} is one of your devices now.`,
    serverDeviceLink: 'Its link for a passkey',
    serverCancel: 'Cancel',
    signedInTo: (server: string, name: string) => `Signed in to ${server} as ${name}, from this browser.`,
    signedInAbout: 'Your workspaces here live on the server, which keeps a key that signs as you. Your passkeys sign you in.',
    signedInShared: 'Signed in as on a shared computer: nothing is kept in this browser, and you are signed out after 30 minutes unused. Unsent edits are lost if the page is closed.',
    yourSignIn: 'Your sign-in…',
    signOut: 'Sign out',
    back: (to: string) => `‹ ${to}`,
    recoverHeading: 'Recover with your recovery key',
    showWords: 'Show as words',
    wordsAbout: 'Type these words on the device holding your identity key (Settings › You › Add a device…), while this one stays open. No one from Kuraa will ever ask you for them.',
    showWordsHere: 'Show words',
    imported: (after: string) => `Your identity key is here now. ${after}`,
    nothing: 'Nothing to copy.',
    afterChangeHost: 'What you save from now on is marked as yours.',
    recoveryHere: 'Save your recovery key somewhere safe (a password manager, or printed). If this computer is lost or stolen, it gets your identity key back.',
    copyRecovery: 'Copy recovery key',
    recoverySaved: 'I’ve saved it',
    recoveryCopied: 'Copied. Keep it somewhere safe, then choose I’ve saved it to remove it from this computer.',
    recoveryRemoved: 'Your recovery key is removed from this computer. Keep the copy you saved: it is the only one.',
    recoverPlaceholder: 'kuraa-recovery:…',
    recoverLabel: 'Your recovery key',
    recoverCheck: 'Next',
    recoverWhose: (name: string) => `This recovers ${name}’s identity key. Keys still yours: tick each you recognise. Those vouched for since your identity key may have been taken are not ticked.`,
    vouchedOn: (date: string) => `vouched for ${date}`,
    recoverNoKeys: 'None of your other computers’ keys are known here: only this computer’s will be yours. Add your other devices again afterwards (Settings › You › Add a device…).',
    /** Keys the identity's key revoked, offered back (0454): whoever had that key may have done it. */
    recoverRevoked: 'Removed by your identity key before. If you did not remove one, whoever had the key may have: tick it to keep it yours.',
    recover: 'Recover',
    recovered: 'Your identity key is recovered, and kept on this device. A new recovery key was made: save it.',
  }, 'person'),

  /** Your servers (0442, 0456): paired once, as their owner or an admin, they take your new workspaces with nothing typed on them. */
  yourServers: messages('core', {
    legend: 'Your servers',
    about: 'Servers you own or administer. They can hold your workspaces, and read everything in them.',
    none: 'No servers yet.',
    newWorkspaces: 'New workspaces',
    newWorkspacesAbout: (name: string) => `Tick “Add ${name}” when you make a workspace`,
    /** Its workspaces, in its own view (0718): ticked to add it to several at once. */
    workspacesHeading: 'Workspaces',
    workspacesAbout: (name: string) => `Tick the workspaces to add ${name} to. It holds a copy of each, and reads everything in it.`,
    workspacesLoading: 'Looking at your workspaces…',
    workspacesNone: 'No workspaces on this device.',
    workspaceHolds: 'Holds it',
    workspaceAdded: 'Added: it joins once it is reached',
    workspaceClosed: 'Not open on this device',
    workspaceNotOwner: (owner?: string) => (owner ? `Only its owner, ${owner}, can add a server` : 'Only its owner can add a server'),
    workspacesTakeOut: 'To take it out of a workspace: Workspace settings › People.',
    addTicked: (n: number) => (n === 0 ? 'Add to the ticked workspaces' : n === 1 ? 'Add to 1 workspace' : `Add to ${n} workspaces`),
    addingTo: (workspace: string) => `Adding to ${workspace}…`,
    addedTo: (name: string, n: number) => `${name} added to ${n === 1 ? '1 workspace' : `${n} workspaces`}.`,
    notAddedTo: (workspace: string, why: string) => `Not added to ${workspace}: ${why}`,
    remove: 'Remove…',
    /** Under Remove… in its own view (0647). */
    removeAbout: 'Your devices stop handing it workspaces. Those it holds stay on it until you take it out of each under Workspace settings › People.',
    removeAsk: (name: string, role: 'owner' | 'admin' | null) =>
      `Remove ${name} from your servers? Your devices can no longer hand it workspaces${role === 'owner' ? ', and it is left with no owner' : ''}. Workspaces it holds stay there until you take it out of each under Workspace settings › People.`,
    removed: (name: string, r: { left: boolean }) =>
      r.left ? `${name} is off your list.` : `${name} is off your list, but could not be reached to take you off it there.`,
    pair: 'Pair a server…',
    pairAbout: 'Run kuraa server pair on the server, or ask its owner for words, and type the four words. The first to pair becomes its owner.',
    words: 'Four words',
    wordsPlaceholder: 'maple guitar sunset ocean',
    pairing: 'Pairing…',
    pairButton: 'Pair',
    paired: (name: string, role: 'owner' | 'admin') => (role === 'owner' ? `You are now the owner of ${name}.` : `You are now an admin of ${name}.`),
    /** Your role on a server (0451), beside its name; none (it said so, or it was paired before 0456): pair it again. */
    role: (role: 'owner' | 'admin' | null) => (role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'not paired'),
    noRoleAbout: 'This server no longer counts you as its owner or an admin: pair it again to hand it workspaces.',
    /** Beside your role (its tooltip): what it lets you do there. */
    roleAbout: (role: 'owner' | 'admin') => (role === 'owner'
      ? 'You hand it workspaces, change its settings, and say who is an admin.'
      : 'You hand it workspaces, and see its settings and accounts. Its owner changes them.'),
    /** The server keeping your identity, where it keeps the workspaces you own too (0697): in place of a role. */
    account: 'keeps your identity key',
    accountAbout: 'This server keeps your identity key, and the workspaces you own: your devices hand it each one, once.',
    newWorkspacesAccount: 'Hand it each workspace you own. A workspace you take it out of is not handed again',
    accountRemoveAbout: 'It stays on your list while it keeps your identity key. Untick New workspaces to hand it no more.',
    releaseTitle: (version: string) => `It runs Kuraa ${version}`,
    /** Beside a server another of yours shares its name with (0645): the start of its key, which tells them apart. */
    keyStartTitle: (start: string) => `Another of your servers has this name. This one’s key begins ${start} (kuraa server key, on the server, says it).`,
    /** Since your identity was recovered (0473 M9), until you look at its people. */
    recovered: 'look at its people',
    recoveredAbout: 'Your identity key was recovered: whoever had it before may have changed who runs this server. Under Owner and admins, take off anyone you do not know.',
    recoveredNoRole: 'Your identity key was recovered, and this server no longer counts you: whoever had it before may have taken you off. Whoever runs it can make you its owner again from its command line (kuraa server people, then server owner).',
    /** Its own view (0647), its parts each a card under a heading (0722): your role there and whether it is reached… */
    statusHeading: 'Status',
    /** …and, last, taking it off your list. */
    removeHeading: 'Remove from your servers',
    /** Its own view (0647): who runs it, asked of it as the view opens. */
    ownerAndAdmins: 'Owner and admins',
    /** And its settings and how it stands (0638), beneath. */
    settingsHeading: 'Settings',
    /** What each role may do (0451, 0638, 0642), said as the tester took an admin to have no more than anyone. */
    peopleAbout: 'Admins hand it workspaces from any device of theirs, and see its settings, the workspaces it holds and its accounts. Only the owner changes its settings and who is an admin. Anyone else uses it only through a workspace it holds, or an account on it.',
    peopleLoading: 'Asking the server…',
    /** Its owner and admins, or its settings, not shown as it was not reached: its dot says so, with Check again. */
    shownOnceReached: 'Shown once the server is reached.',
    owner: 'Owner',
    admin: 'Admin',
    noOwner: 'No owner.',
    you: '(you)',
    addAdmin: 'Add an admin…',
    /** The server made one of your devices (0702), for your browsers to sign in to. */
    deviceHeading: 'From a browser',
    deviceAbout: (server: string) => `Make ${server} one of your devices to use Kuraa there from any browser, signed in with a passkey. It is trusted as your phone is.`,
    makeDevice: 'Make it one of your devices…',
    makeDeviceAsk: (server: string) => `Make ${server} one of your devices? Whoever runs it can then read your settings and credentials, and act as you in your workspaces, as with any device of yours. Your identity key stays on this device, and you can remove ${server} from your devices at any time.`,
    makeDeviceYes: 'Make it one',
    deviceLinkAbout: 'Open this link in the browser you will use, within an hour, and make a passkey there. It works once.',
    deviceLinkOpen: 'Open',
    deviceLinkCopy: 'Copy link',
    deviceLinkCopied: 'Copied.',
    adminWords: (code: string) => `Give them these words, to type under Settings › You › Your servers › Pair a server… within ten minutes: ${code}`,
    makeOwner: 'Make owner…',
    makeOwnerAsk: (name: string, server: string) => `Make ${name} the owner of ${server}? You stay an admin, and only they can then change who is an admin.`,
    madeOwner: (name: string) => `${name} is now the owner.`,
    removeAdmin: 'Remove…',
    removeAdminAsk: (name: string, server: string) => `Take ${name} off the admins of ${server}? They can no longer hand it workspaces as an admin.`,
    removedAdmin: (name: string) => `${name} is no longer an admin.`,
    /** Whether it is reached (0520): the dot beside its name, and its words. */
    checking: 'Checking whether it is reached…',
    reached: 'Reached just now',
    reachedRefused: (why: string) => `Reached just now. ${why}`,
    notReached: 'not reached',
    /** In its own view, beside a server not reached (0647): asked again; the button saying so meanwhile, in its place. */
    checkAgain: 'Check again',
    checkingAgain: 'Checking…',
    /** Handed a workspace from its People, not in the list yet. */
    joining: (name: string) => `${name} is joining. It shows here once it has.`,
    /** In a browser signed in to a server (0539): the server it is on, beside its name. */
    thisServer: 'this server',
    /** How many other servers you paired (0539), their names sealed for your computers. */
    serverDeviceOthers: (n: number, here: boolean) =>
      n === 0 ? (here ? 'No other servers paired with you.' : 'No servers paired with you.')
      : n === 1 ? `${here ? 'One more server' : 'One server'} paired with you: its name is in the Kuraa app on your computers.`
      : `${here ? `${n} more servers` : `${n} servers`} paired with you: their names are in the Kuraa app on your computers.`,
    serverDeviceNotHere: 'Not available while signed in to a server: pairing, removing and handing servers your workspaces is done in the Kuraa app on one of your computers. Your servers are kept sealed in your settings, for your computers alone, so this server cannot read them.',
  }, 'yourServers'),

  /** A server's settings and how it stands (0638), in its own view under Your servers (0647). */
  yourServerSettings: messages('core', {
    aboutOwner: 'Changes take effect when the server restarts. Anything set on its command line stays as it is set there.',
    aboutAdmin: 'Only the owner changes these.',
    keys: {
      name: 'name',
      accounts: 'accounts',
      accountDomains: 'account addresses',
      accountsByInvitation: 'accounts by invitation',
      accountsKeepWorkspaces: 'accounts’ workspaces',
      accountsEmailPasskeys: 'passkeys by email',
      mailFrom: 'mail sender',
      smtp: 'mail server',
      deviceBackups: 'server device backups',
      deviceCredentials: 'server device credentials',
      deviceMemory: 'server device memory',
      keepRemovedDays: 'days kept',
      autoUpdate: 'updates',
    },
    pending: (which: string[]) => `Saved, not yet in effect: ${which.join(', ')}.`,
    restart: 'Restart…',
    restartAsk: (name: string) => `Restart ${name}? People using it are cut off for a moment, and it waits for a workspace it is copying.`,
    restarting: 'Usually back within a minute.',
    restartingButton: 'Restarting…',
    restarted: (name: string) => `${name} is back, with the settings saved in effect.`,
    restartLate: (name: string) => `${name} has not come back within two minutes. If it does not, start it again where it runs.`,
    restartByHand: 'Restart it where it runs.',
    name: 'Name',
    namePlaceholder: 'Its domain or computer name',
    nameAbout: 'What it is called in Your servers on all your computers, and in its pairing words. A new name shows once the server restarts.',
    keepRemovedDays: 'Days to keep a workspace it was taken out of',
    autoUpdate: 'Update itself',
    autoUpdateAbout: 'Install each new release of the server as it comes out',
    autoUpdateNotOffered: 'Its service was installed without --auto-update. Install it again with it to offer this here.',
    fromRepository: 'It runs from the repository, not a release: update it with git pull.',
    fixed: 'Set on the server’s command line, so changed only there',
    fixedList: (which: string[]) => `Set on the server’s command line, so changed only there: ${which.join(', ')}.`,
    serverDevices: 'Server devices',
    deviceBackups: 'Keep people’s personal backups',
    deviceBackupsAbout: 'A person signed in from a browser may have their server device keep a personal backup',
    deviceCredentials: 'Keep people’s credentials',
    deviceCredentialsAbout: 'A person signed in from a browser may have their server device keep their devices’ pairings and the keys features use',
    deviceMemory: 'Memory for each person’s server device (MB)',
    deviceMemoryAbout: 'Each person signed in from a browser has their server device in a process of its own, which may take this much memory for its work: one person’s never takes all the server’s',
    noWeb: 'This server has no web side (--web-domain), so no one signs in to it from a browser.',
    accounts: 'Accounts',
    accountsOn: 'People may keep their identity key here, signing in by a passkey on its page',
    accountsAbout: 'Accounts send each new person a code by mail: set the mail server below first',
    accountsFixed: 'Accounts are set on the server’s command line (--accounts), mail and all, so changed only there.',
    byInvitation: 'Only people the owner invites',
    byInvitationAbout: 'Off: anyone with an address allowed may make an account. On: only those invited under People here',
    keepWorkspaces: 'Keep the workspaces of people with accounts',
    emailPasskeys: 'A code mailed to an account’s address adds a passkey',
    emailPasskeysAbout: 'On: for every account here, whoever reads its mail can add a passkey, and so act as its person. Off: as each person chooses, on at first where the server keeps a recovery key',
    noRecoveryKey: 'This server has no recovery key for its accounts, so a passkey added by a code mailed only signs in, and every passkey must be one that can protect keys. To let a mailed code restore an account, start the server with a recovery key kept outside its data folder and its backups (see Servers in the wiki)',
    keepWorkspacesAbout: 'On: each person with an account here has every workspace they own kept here too, as yours are. Off: only those its owner and admins hand it',
    accountDomains: 'Only addresses at',
    /** The mail its accounts are sent by, a card of its own beneath Accounts (0722). */
    mail: 'Mail',
    accountDomainsPlaceholder: 'Any (or example.org, example.com)',
    mailFrom: 'Send mail from',
    mailFromPlaceholder: 'Kuraa <kuraa@example.org>',
    smtpHost: 'Mail server',
    smtpHostPlaceholder: 'smtp.example.org',
    smtpPort: 'Port',
    smtpUser: 'User',
    smtpPassword: 'Password',
    smtpPasswordKept: 'Kept',
    smtpPasswordAbout: 'Left empty, the password kept is kept',
    smtpSecure: 'TLS from the start (port 465)',
    smtpSecureAbout: 'Off: the connection is made secure once open (STARTTLS, port 587)',
    testTo: 'Send a test mail to',
    testToPlaceholder: 'you@example.org',
    testMail: 'Send a test mail',
    saveFirst: 'Save first: the test uses the saved mail server',
    testSent: (to: string) => `Sent to ${to}. If it does not come, look in its spam folder.`,
    save: 'Save',
    revert: 'Revert',
    saved: 'Saved. It takes effect when the server restarts.',
    changes: 'Changes',
    changed: (who: string, when: string, which: string[]) => `${when}: ${who} changed ${which.join(', ')}`,
    standing: 'How it stands',
    running: (release: string | null, since: string, service: boolean) =>
      `${release ? `Kuraa ${release}` : 'From the repository'}, started ${since}${service ? '' : ' by hand'}`,
    disk: (free: string, total: string) => `${free} free of ${total}`,
    noWorkspaces: 'It holds no workspaces.',
    /** What its size counts (0858): more than the files, by design (0073). */
    sizeAbout: 'All this server keeps of the workspace: every version of its files, and the sealed copies it passes on to its members’ devices, which hold the work whole as well as its changes. Several times the size of the files themselves is usual.',
    workspaceLine: (online: number, devices: number, last: string | null, size: string | null) =>
      [`${online} of ${devices} device${devices === 1 ? '' : 's'} connected`, last ? `last work ${last}` : null, size].filter(Boolean).join(' · '),
    /** A workspace it holds and is not in (0783): taken out, opening, not opening (why), or waiting to be let in. */
    notIn: (w: { out?: string; opening?: boolean; error?: string }) =>
      w.out ? 'Taken out: its copy goes within the minute' : w.opening ? 'Opening…' : w.error ? `Could not open: ${w.error}` : 'Waiting for a member’s device to let it in',
    /** Its accounts (0642): those made, those invited, and Add a person…. */
    people: 'People with accounts',
    accountsOff: 'Accounts are not on as it runs. Turn them on above, and restart it.',
    noAccounts: 'No accounts yet.',
    accountLine: (devices: number, passkeys: number, since: string) => `${devices} device${devices === 1 ? '' : 's'} · ${passkeys ? `${passkeys} passkey${passkeys === 1 ? '' : 's'}` : 'no passkey yet'} · since ${since}`,
    invitedLine: (by: string, when: string) => `invited by ${by} ${when}`,
    invitationOver: 'invitation run out',
    inviteAgain: 'Send again',
    inviteCancel: 'Call off',
    addPerson: 'Add a person…',
    addAbout: 'They are mailed an invitation. Its link lets them make their identity key on this server with a passkey, before they have Kuraa, and tells them how to get it. It works for two weeks.',
    addBrings: 'Workspaces they are given',
    addEmail: 'Email address',
    addName: 'Their name',
    addSend: 'Send the invitation',
    invited: (email: string) => `An invitation was sent to ${email}.`,
    inviteCancelled: (email: string) => `The invitation to ${email} was called off.`,
    /** The workspaces it gives its accounts' people (0698). */
    given: 'Workspaces given',
    givenAbout: 'People whose identity key this server keeps are given these workspaces when their address matches: their Kuraa joins them as members.',
    givenLine: (kept: boolean, left: number, waiting: number, by: string) =>
      [kept ? 'they may not leave it' : null, `${left} link${left === 1 ? '' : 's'} left`, waiting ? `${waiting} joining` : null, `by ${by}`].filter(Boolean).join(' · '),
    give: 'Give a workspace…',
    giveWhat: 'Workspace',
    giveChoose: 'Choose one you are an admin of',
    giveDomains: 'To addresses at',
    giveDomainsExample: 'example.org',
    giveEmails: 'And to these addresses',
    giveWhomAbout: 'Domains and addresses by commas or spaces. Left empty, it is given only to people you invite with it, under Add a person….',
    givenInvitedOnly: 'those invited with it',
    giveKept: 'They may not leave it',
    giveKeptAbout: 'While this server keeps their identity key, their Kuraa does not let them leave it. An admin of the workspace can still take them out.',
    giveSend: 'Give it',
    givenSaid: (workspace: string) => `${workspace} is given. People already with accounts are told by mail, and their Kuraa joins it once it is open.`,
    ungive: 'Stop giving…',
    ungiveAsk: (workspace: string, server: string) => `Have ${server} stop giving ${workspace}? Those already in stay in; nobody new is given it.`,
    ungivenSaid: (workspace: string) => `${workspace} is no longer given.`,
    /** What it sets for its people (0699). */
    forPeople: 'For people with accounts',
    forPeopleAbout: 'Components for the people whose identity key this server keeps, as their Kuraa starts them, or always (they cannot change it while it keeps their identity key), and how much of theirs it keeps.',
    /** The line the components' list is folded under (0722). */
    componentsSet: (set: number, all: number) => `Components: ${set === 0 ? 'none set' : `${set} set`}, ${all - set} as they choose`,
    setModeFor: (component: string) => `${component}, for people with accounts`,
    setModes: {
      chosen: (onByDefault: boolean) => `As they choose (${onByDefault ? 'on' : 'off'} at first)`,
      on: 'On at first',
      off: 'Off at first',
      alwaysOn: 'Always on',
      alwaysOff: 'Always off',
    },
    limitWorkspaces: 'Workspaces kept for each person',
    limitRoom: 'Room for each person, in GB',
    noLimit: 'No limit',
    limitsAbout: 'Counted over the workspaces each person hands this server as theirs. Past a limit, it takes no more of theirs; those it has stay, and go on syncing.',
    limitNotNumber: 'A limit is a whole number of workspaces, or a number of GB.',
    forPeopleSaved: 'Saved. Their Kuraa follows it within seconds where it is open.',
    forPeopleChanged: (by: string, when: string) => `Last changed by ${by} ${when}.`,
    leave: 'Let go…',
    leaveAsk: (workspace: string, server: string) => `Have ${server} let go of its copy of ${workspace}? It stays one of the workspace’s members until the workspace’s owner takes it out, under Workspace settings › People.`,
    left: (workspace: string) => `It let go of ${workspace}.`,
  }, 'yourServerSettings'),
};
