// The client's words for you (0044): this device's name, your keys and who uses this device, pairing words, your
// identity's recovery key and passkey, your identity in a server's control, the person signed in, and your servers. Each
// section made with `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings;
// strings.ts puts them together as `S`. Said in few words (0930): a state is its fact, a choice its name, and what more
// there is to say is a (?)'s or said when it happens.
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
     * Your identity's first line (0772): what it is called and where it is, in every case; not who is signed in,
     * which is the device's (0402). The fact alone (0930): which store, and what is done where, is said when it matters.
     */
    keptHere: (name: string) => `Your identity key, for ${name}, is on this device.`,
    /** Where the host runs outside the app, or in development (0454): its key in a file. */
    keptInFile: (name: string) => `Your identity key, for ${name}, is on this device, in a file.`,
    /** No key store (0454): the key kept only while Kuraa runs. */
    keptInMemory: (name: string) => `Your identity key, for ${name}, is on this device only until Kuraa closes. Keep your recovery key safe.`,
    keptElsewhere: (name: string, holder: string | null) => `Your identity key, for ${name}, is on ${holder ?? 'another device of yours'}.`,
    /** In a server account (0611). */
    keptByServer: (name: string, server: string, email: string) => `Your identity key, for ${name}, is on ${server}, under ${email}.`,
    /** Your settings say this device keeps it, but it has not the key (0748). */
    keptGone: (name: string) => `Your identity key, for ${name}, is no longer on this device. Recover it if no other device of yours has it.`,
    noIdentity: 'Set your name, and what you save here is marked as yours.',
    /** Under Your identity in Settings › You while it is so (0577, 0760), and in the welcome. */
    recoveryHere: 'Your recovery key is only on this device. Lose the device and you lose both.',
    /** In Your identity's (?), once you said you saved it (0066, 0577): Kuraa has removed its copy. */
    recoverySaved: 'You have your recovery key. Kuraa has no copy.',
    /** In Your identity's (?) (0767): its key's first digits, beside what it does. */
    identityKey: (start: string) => `Your identity key begins ${start}. It confirms each device is yours.`,
    /** A device with no key store: its own keys in files (0576). */
    keysInFiles: 'This device has no key store, so its keys are in files.',
    /** Add a device…, where another device of yours has your identity (0748). */
    identityKeyElsewhere: (holder: string | null) => `Add devices from ${holder ?? 'the device that has your identity key'}.`,
    /** Your settings say this device keeps your identity, but it has not the key (0748): moved, and not yet said, or gone from its key store. */
    identityKeyGone: 'Your identity key is no longer on this device. Add devices from the one that has it, or recover it under Recovery options….',
    /** The device keeping your identity, in its row (0454). */
    keeps: 'has your identity key',
    move: 'Move your identity key…',
    moveTitle: 'Move your identity key',
    /** Where it goes, chosen in Move your identity… where both are open (0767): as Add a device…'s choice. */
    moveKind: 'Where your identity key goes',
    moveToDevice: 'Another computer or phone of yours',
    moveToServer: 'An account on a server',
    /** One line (0876): where the other device shows its words. */
    moveAbout: 'The other device shows the words under Keep your identity key on this device….',
    moveLabel: 'The four words the other device shows',
    movePlaceholder: 'four words',
    moveGo: 'Move',
    movingAsks: (name: string) => `${quote(name)} asks for your identity key.`,
    movingYes: 'Move it there',
    notMoved: 'Not moved. Your identity key stays here.',
    moved: (name: string) => `Your identity key is on ${name} now.`,
    keepHereInstead: 'Keep your identity key on this device…',
    keepHereAbout: 'Type these words on the device that has your identity key, under Move your identity key….',
    keptHereNow: 'Your identity key is on this device now.',
    movedWithout: 'Someone else may have moved your identity key. Stop the move, then recover it with your recovery key.',
    stopMove: 'Stop the move',
    moveStopped: 'The move is stopped. Now recover your identity key with your recovery key.',
    // 0578: renamed while the identity's key is in the system's key store, which Kuraa reads only when you confirm it is you.
    nameToSay: (name: string) => `Confirm it is you, and your workspaces show ${quote(name)}.`,
    sayName: 'Confirm…',
    nameSaid: 'Your new name shows as your workspaces sync.',
    // 0806, step 4: an identity from before its backup key had an X-Wing half, asked for its recovery key once.
    backupXwing: 'Use your recovery key once more, so a new device can open your encrypted spaces if all yours are lost.',
    backupXwingHere: 'Confirm…',
    /** Shows the field to paste it in (0900): folded until asked for. */
    backupXwingOpen: 'Use your recovery key…',
    backupXwingPaste: 'Your recovery key',
    backupXwingUse: 'Use it',
    backupXwingDone: 'Done. Your recovery key now opens your encrypted spaces on a new device.',
    // 0453, M4: not on this device, and never said to be saved (from before Kuraa asked, or lost as it was written).
    recoveryMissing: 'Your recovery key is not on this device. Without it, a lost identity key can’t be recovered.',
    recoveryHaveIt: 'I have it saved',
    saveRecovery: 'Save it…',
    devices: 'Your devices',
    thisDevice: 'this device',
    unnamed: (key: string) => `A device of yours (${key})`,
    seen: (ago: string) => `seen ${ago}`,
    serverDevice: 'browser on a server',
    remove: 'Remove…',
    /** A device's own view (0767), opened from its row: its signing key's first digits, in full when pointed at. */
    deviceKeyTitle: (key: string) => `Its signing key: ${key}`,
    hereKeyTitle: (key: string) => `This device’s signing key: ${key}`,
    browsers: 'Browsers signing in there',
    removeTitle: (name: string) => `Stop ${name} syncing your workspaces`,
    add: 'Add a device…',
    /** What kind of device, chosen in Add a device…: the steps differ (0435). */
    addKind: 'Where you will use Kuraa',
    addDevice: 'Another computer or phone',
    /** Add a device… where your server keeps your identity (0702): as the host says when asked. */
    addDeviceServer: 'Your identity key is on your server. Sign in with your account on the new device.',
    /** Adding a device (0454): the words it shows, typed on the device holding your identity. One line (0876). */
    addDeviceWords: 'The new device shows the words under Sign in from another device.',
    addDeviceLabel: 'The words your new device shows',
    addDevicePlaceholder: 'four words',
    addDeviceGo: 'Add',
    added: (name: string) => `${name} is one of your devices now.`,
    /** A device's request, shown before anything is signed for it (0473 W4). */
    asks: (name: string) => `${quote(name)} asks to be one of your devices.`,
    asksAbout: 'Say yes only if it is yours and shows these words.',
    asksYes: 'It’s mine',
    asksNo: 'Not mine',
    notAdded: (name: string) => `${name} was not added.`,
    addBrowser: 'A browser, on a server',
    /** A server device's view (0912): a new link, for another browser to sign in there. */
    anotherBrowser: 'Another browser…',
    /** Settings › You: who you are here, your recovery key and the keys (0484). */
    identityHead: 'Your identity key',
    /** 0753, in a dialog since 0759: the button opening it. */
    lost: 'Recovery options…',
    worksHere: 'Your identity key works on this device. Make a new one only if you can’t recover it.',
    lostAbout: 'Your identity key is replaced with a new one. Your other devices then sign in again.',
    /** 0752: lost for good (no recovery key, no device or server keeping it), succeeded by a new identity (0738). What to do for each workspace is said beside it, once the new one is made. */
    lostForGoodAbout: 'A new identity key takes this device’s settings, themes and credentials. You then rejoin or reclaim each workspace.',
    makeNewInPlaceButton: 'Sign out and make a new one',
    /** The new identity, on the device where it took a lost one's place (0752). */
    succeeds: (name: string) => `In the place of ${name}`,
    carried: (settings: number, themes: number, credentials: number) => {
      const what = [settings ? `${settings} setting${settings === 1 ? '' : 's'}` : '', themes ? `${themes} theme${themes === 1 ? '' : 's'}` : '', credentials ? `${credentials} credential${credentials === 1 ? '' : 's'}` : ''].filter(Boolean);
      return what.length ? `Taken from it: ${list(what)}.` : 'Nothing of yours was left to take from it.';
    },
    carrying: 'Taking your settings, themes and credentials from it…',
    earlierOwner: 'You owned it. Claim ownership to get it back.',
    earlierIn: 'Ask an admin to invite you back.',
    earlierInAsk: (admins: string[]) => `Ask ${either(admins)} to invite you back.`,
    earlierYours: 'You are in it again.',
    earlierOut: 'You were no longer in it.',
    earlierGone: 'Its folder is no longer here.',
    /** 0753: what does not come along to a new identity by itself. */
    earlierAgain: 'Pair your servers and add your other devices again.',
    signInHere: 'Sign in here from another device',
    /** A device whose key your identity revoked, from another device of yours: it comes back by signing in again. */
    removedHere: 'This device was removed from your devices. Sign in again to use your workspaces here.',
    again: 'Sign in again',
    /** 0753: the recovery key in the one recovery panel, not a field of its own. */
    againWithKey: 'I have my recovery key',
    againDone: 'Signed in again.',
    /** Your identity kept on a server (0611): signed in again there, on its page. */
    againServer: 'Sign in again…',
    /** Signed in with your account before the server named this device's quantum-safe key (0871). */
    xwingUnnamed: 'New keys to encrypted spaces and to your settings can’t reach this device until you sign in again.',
    /** Removing one of your devices (0433): one dialog, from Account and from a workspace's People. */
    removeAsk: (name: string, seen: string | null) => (seen ? `Remove ${name} (seen ${seen})?` : `Remove ${name}?`),
    removeWhat: 'It stops syncing your workspaces. It can come back by signing in again.',
    recentlySeen: (ago: string) => `It was in use ${ago}. Is it really gone?`,
    /** A server's place removed with the browsers signing in through it (0533). */
    removeBrowsers: (browsers: string[]) => `${listOf(browsers)} ${browsers.length === 1 ? 'signs' : 'sign'} in there, and ${browsers.length === 1 ? 'is' : 'are'} signed out too.`,
    elsewhere: 'It is lost or stolen',
    elsewhereWarning: 'This alone does not block it for good.',
    elsewhereWhat: 'It still has your identity key. Recover your identity key next, under Recovery options….',
    /** Lost or stolen, where your identity is on this device (0435): blocked, then your identity recovered at once. */
    recoverWhat: (name: string) => `Your identity key is replaced too, so the copy on ${name} stops working. Do it now, before whoever has it does.`,
    recoverKeyHere: 'Your recovery key on this device is used.',
    recoverKeyAsk: 'Paste your recovery key.',
    recoverKeyLabel: 'Your recovery key',
    recoverNoKey: (name: string) => `Without your recovery key, ${name} is blocked only until whoever has it signs in as you again.`,
    keepAsk: 'Untick any other device you doubt.',
    notSuggested: (names: string[]) => `${list(names)} ${names.length > 1 ? 'are' : 'is'} unticked, as whoever has the lost device may have added ${names.length > 1 ? 'them' : 'it'}. Tick any that are yours.`,
    blockRecover: (name: string) => `Block ${name} and recover my identity key`,
    blockOnly: (name: string) => `Block ${name} only`,
    /** A lost device that never held your identity (0473, W2): removing it is enough. */
    keyOnlyWhat: (name: string) => `${name} never had your identity key, so removing it is enough.`,
    recoveredNotRemoved: (name: string, why: string) => `Your identity key is recovered, but ${name} could not be removed: ${why}. Try again.`,
    recoverAgain: 'Recover my identity key',
    recovering: 'Recovering…',
    recoverNotYours: 'That recovery key is someone else’s.',
    blockedNotRecovered: (name: string, why: string) => `${name} is blocked, but your identity key was not recovered: ${why}`,
    recoveredTitle: (name: string) => `${name} is blocked, and your identity key recovered`,
    recoveredWhat: 'Save your new recovery key somewhere safe, away from your devices.',
    recoveredOthers: (names: string[]) => `${list(names)} ${names.length > 1 ? 'keep' : 'keeps'} syncing.`,
    /** The list a recovery ends with (0454): the credentials the lost device had. */
    lostCredentials: 'The lost device had these credentials. Change each where it was made.',
    /**
     * What to do about one credential: the component that keeps it (by its name for people, else the name it is kept
     * by), on which site for one kept by site, whose account it reaches, and what the component says to do where it was
     * made (its `revoke`, 0474), else the core's sentence.
     */
    credentialAdvice: (c: { name: string; account: string | null; label?: string; site?: string; revoke?: string }): string =>
      `${c.label ?? c.name}${c.site ? ` on ${c.site}` : ''}${c.account ? ` (${c.account})` : ''}: ${c.revoke ?? 'change it where it was made, then enter the new one here.'}`,
    removedRecovered: (name: string) => `${name} is blocked, and your identity key recovered.`,
    removeButton: (name: string) => `Remove ${name}`,
    removing: 'Removing…',
    removed: (name: string) => `${name} is removed.`,
    /** What this device signed (0743, step 5): its signer's log, in this device's own view (0767). */
    signedTitle: 'What this device signed',
    signedAbout: 'What Kuraa signed for you without asking, and what it refused.',
    signedLoading: 'Loading…',
    signedSince: (when: string) => `Since Kuraa started, ${when}:`,
    signedNothing: 'Nothing yet.',
    signedNotKept: 'Update the app to see this list.',
    signedByIdentity: 'By your identity key',
    signedByDevice: 'By this device',
    signedCount: (signed: number, refused: number) => `${signed}${refused ? ` · ${refused} refused` : ''}`,
    signedRefusedHead: 'Refused lately',
    signedKinds: {
      versions: 'Versions in a workspace’s history',
      records: 'A workspace’s records',
      policy: 'Permissions in a workspace',
      spaces: 'Keys of encrypted spaces',
      devices: 'Your devices',
      names: 'Devices’ names',
      removed: 'Devices and accounts removed',
      settings: 'Your settings',
      sealed: 'Encrypted for a device',
      servers: 'Your servers and accounts',
      invitations: 'Invitations and links',
      rooms: 'Rooms',
      other: (kind: string) => `Other (${kind})`,
    },
    removedElsewhere: (name: string) => `${name} is removed. Recover your identity key next to block it for good.`,
    /** How long ago: just now, minutes, hours, days, else the date. */
    ago: { now: 'just now', minute: 'a minute ago', minutes: (n: number) => `${n} minutes ago`, hour: 'an hour ago', hours: (n: number) => `${n} hours ago`, day: 'yesterday', days: (n: number) => `${n} days ago`, on: (date: string) => `on ${date}` },
  }, 'account'),

  /** Recovery options (0753, 0759), asked in a dialog: what happened, by name alone (0930), then what to do. */
  trouble: messages('core', {
    title: 'Recovery options',
    whatAsk: 'What happened?',
    device: 'A device of mine is lost or stolen',
    key: 'Someone else may have my identity key',
    lost: 'I lost my identity key and my recovery key',
    deviceTitle: 'Remove a lost device',
    noDevices: 'You have no other device to remove.',
    lostTitle: 'Make a new identity key in its place',
    stays: (name: string) => `You are signed out of ${name}, which stays on this device with its workspaces.`,
  }),
  /** Several people on one device (0402): signing out of it, and who is using it. */
  onDevice: messages('core', {
    /** The welcome's last offer, where others are kept on this device. */
    whoIs: 'Continue as someone already on this computer',
    whoIsAbout: 'Choose your name to carry on.',
    switching: (name: string) => `Signing in as ${name}…`,
    /** Settings › You. */
    signOut: 'Sign out…',
    signOutAsk: 'Sign out of this device?',
    signOutAbout: 'Your workspaces stop syncing here. Anyone on this device can still sign in as you, unless you delete your keys.',
    signOutComputer: 'Your workspaces stay on this computer, where anyone using it can open them.',
    signOutPhone: 'Your workspaces stay on this device, hidden until you sign in again.',
    remove: 'Remove my workspaces from this device',
    removeAbout: 'Deleted here once their newest work is on another device or a server.',
    onlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device of yours has yet. Removing ${names.length === 1 ? 'it' : 'them'} now loses that work.`,
    keepAndSignOut: 'Keep them and sign out',
    removeAnyway: 'Remove them anyway',
    signOutButton: 'Sign out',
    signingOut: 'Signing out…',
    /** Signing out from the desktop app's Accounts menu: the page covered meanwhile. */
    signingOutAbout: 'Saving and syncing your work…',
    failed: (why: string) => `Could not sign out: ${why}`,
    /** Deleting your keys as you sign out (step 3): warned of, never refused. */
    deleteKeys: 'Delete my keys from this device',
    deleteKeysWarning: 'To sign in here again you will need another device of yours, or your recovery key.',
    noOtherDevice: 'You have no other device, so you will need your recovery key.',
    recoveryOnlyHere: 'Your recovery key is only on this device, and is deleted too. Save it first.',
    lastCopy: 'Only this device has your identity key and your recovery key. Delete them, and no one can sign in as you again.',
    credentialsLost: (names: string[]) => `Also lost, as only this device has them: ${list(names)}.`,
    showRecovery: 'Show my recovery key',
    recoveryLabel: 'Your recovery key',
    recoverySaved: 'I have saved it',
    deleteAnywayAsk: 'Delete your keys anyway?',
    deleteAnywayAbout: 'Your work stays in your workspaces.',
    deleteAnyway: 'Delete them anyway',
    /** Signing in again where your keys were deleted. */
    signInAs: (name: string) => `Sign in as ${name}`,
    signInAsAbout: (name: string) => `Paste ${name}’s recovery key to sign in here again.`,
    signInAsLabel: 'Recovery key',
    signInAsButton: 'Sign in',
    signingInAs: 'Signing in…',
    notThem: (name: string) => `Not ${name}?`,
    /** An identity already on this computer: someone whose keys were deleted, and forgetting them. */
    keysGone: 'signs in again',
    forget: 'Forget',
    forgetAsk: (name: string) => `Forget ${name}? Their settings and workspaces are deleted from this device.`,
    forgetOnlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device has yet. Forgetting loses it.`,
    forgetAnyway: 'Forget anyway',
  }, 'onDevice'),

  /** An identity retired into another of yours (1010): the dialog, and what Settings › You says of it meanwhile. */
  retire: messages('core', {
    open: 'Retire this identity…',
    title: 'Retire this identity',
    about: 'For when you have two identities and want one. The other takes this one’s place in your workspaces.',
    help: 'Work you made as this identity stays, and shows who made it. If you lost this identity’s key, or someone else may have it, use Recovery options… instead.',
    into: 'Which one stays',
    intoHere: (name: string) => `${name}, on this device`,
    intoElsewhere: 'One on another device',
    fromElsewhere: 'This one: retire another into it',
    next: 'Continue',
    words: 'On the other device, open Retire this identity… too, and choose “This one”. Type the words it shows here.',
    wordsLabel: 'The words the other device shows',
    showAbout: 'Type these words on the other device, under Retire this identity….',
    received: 'The other identity is being retired into this one. Its workspaces are on their way here, some once an admin agrees.',
    planTitle: (name: string) => `Retire into ${quote(name)}?`,
    asksAbout: 'Go on only if it is yours and shows these words. You have two minutes.',
    passes: (name: string) => `Passes to ${name}`,
    passesOwner: (name: string) => `${name} becomes the owner`,
    comesIn: (name: string) => `${name} joins in your place`,
    comesInOwner: (name: string) => `${name} joins as the owner`,
    serverPasses: (name: string, role: 'owner' | 'admin') => (role === 'owner' ? `${name} becomes its owner` : `${name} becomes an admin`),
    carried: 'Your settings, themes and saved accounts go with it.',
    devices: (n: number) => (n === 1 ? 'Your other device stops syncing as this identity. Let it sync first.' : `Your ${n} other devices stop syncing as this identity. Let them sync first.`),
    final: 'Once everything has passed on, this device signs out and deletes this identity’s key.',
    asks: (name: string) => `For these, an admin is asked to give ${name} your place. You stay in them until then.`,
    leaveInstead: 'Just leave it, without asking',
    left: 'These can’t pass on. Tick each one to leave it behind.',
    whyClosed: 'not open on this device',
    whyOnlyHere: 'only on this device',
    whyOut: 'you are no longer in it',
    whyElsewhere: (devices: string[]) => `only on ${list(devices)}: open it here to pass it on`,
    whyUnreached: 'server not reached now',
    go: 'Retire this identity',
    going: 'Retiring…',
    passing: (name: string) => `Your place is passing to ${name}. This device signs out by itself once everything has.`,
    waitAdmin: (names: string[]) => `Waiting for an admin of ${list(names)}.`,
    waitWay: (names: string[]) => `Still on the way: ${list(names)}.`,
    waitClosed: (names: string[]) => `Not open on this device: ${list(names)}.`,
    waitAgain: (names: string[]) => `Not passed on: ${list(names)}. Retire again to pass ${names.length === 1 ? 'it' : 'them'} on.`,
    stop: 'Stop…',
    stopAsk: (name: string) => `Stop retiring this identity? You stay in the workspaces still waiting. What has passed to ${name} stays theirs.`,
    keepOpen: 'Keep Kuraa open on both devices.',
    taken: (name: string) => `${name} is retired into this identity`,
  }, 'retire'),

  // Pairing words (0171): a line shown as four words for another computer to type, while both are online.
  pairing: messages('core', {
    getting: 'Making a code…',
    waiting: (minutes: number) => `Waiting for the other computer… The code lasts ${minutes} minutes.`,
    paired: 'Done.',
    expired: 'The code expired.',
    refused: 'Wrong words were typed too often. Make a new code.',
    cancelled: 'This code no longer works.',
    again: 'New code',
    stop: 'Stop',
  }, 'pairing'),

  /** An act needing your identity's key, where a server keeps it (0611, 0702: no line is pasted any more). */
  identityLine: messages('core', {
    /** Where a server keeps your identity (0611): its key lent for this act, by your passkey used on its page (0643). */
    accountTitle: 'Confirm it’s you',
    accountAbout: (server: string, email: string) => `Confirm it’s you on ${server}’s page (${email}).`,
  }, 'identityLine'),

  /** Your identity in a server's control (0611): an account, signed in to with a passkey on the server's page (0643), and Move… both ways. */
  serverAccount: messages('core', {
    open: 'Sign in with a server account…',
    openAbout: 'On a server that has your identity key',
    title: 'Sign in with a server account',
    about: 'A server with accounts keeps your identity key. You sign in on its page.',
    server: 'Server',
    serverPlaceholder: 'kuraa.example.org',
    serverGo: 'Continue',
    domains: (domains: string[]) => `Only for addresses at ${domains.join(', ')}.`,
    byInvitation: 'Accounts here are by invitation, sent by mail.',
    email: 'Email address',
    sendPasscode: 'Send a passcode',
    passcodeSent: (email: string) => `A passcode was sent to ${email}. It works for ten minutes.`,
    passcode: 'Passcode',
    passcodePlaceholder: '6 digits',
    confirm: 'Continue',
    /** Where the server keeps it, said as it is chosen (0611). */
    byServerAbout: 'On a new computer, you sign in with a code mailed to you.',
    signedIn: (server: string) => `Signed in. Your identity key is on ${server}.`,
    /** Signing in again on this device (0433), at the server keeping your identity. */
    againExplain: (server: string) => `Sign in on ${server}’s page, to your own account.`,
    /** Your passkey used on the server's page (0643): what for, then waiting for the page to send you back, or its code typed. */
    approveAbout: (server: string, what: string) => `Continue at ${server}, in your browser, to ${what}.`,
    approveWhat: (kind: string) =>
      ({
        'sign-in': 'sign in or make an account',
        act: 'confirm it’s you',
        'move-in': 'confirm your email address',
        'move-out': 'confirm it’s you',
        email: 'confirm it’s you',
      } as Record<string, string>)[kind] ?? kind,
    approveOpen: 'Continue in your browser',
    approveWaiting: (server: string) => `Waiting for ${server}… Continue on its page.`,
    approveAgain: 'Open the page again',
    approveTyped: 'Or type the code the page shows',
    approveCode: 'Code',
    approveGo: 'Continue',
    approveNotCode: 'The code is the eight digits the page shows.',
    moveInTitle: 'Move your identity key to a server account',
    movedIn: (server: string) => `Your identity key is on ${server} now. Sign in to it on your other devices.`,
    moveOut: 'Keep your identity key on this device instead…',
    moveOutTitle: 'Keep your identity key on this device',
    moveOutExplain: (server: string) => `${server} hands your identity key to this device, then deletes your account. Your other devices stay signed in.`,
    movedOut: 'Your identity key is on this device now.',
    movedOutRecovery: 'Your identity key is on this device now. Save its new recovery key, below.',
    changeEmail: 'Change its address…',
    /** Its passkeys (0948): said as the computers and phones that remember you, the word passkey left to the browser. */
    passkeys: 'Remembered on',
    passkeyMade: (made: string, used: string) => `added ${made}, last used ${used}`,
    passkeyNeverUsed: 'never',
    passkeyByEmail: 'added by email',
    passkeyWaits: (when: string) => `works from ${when}: forget it before then if you did not add it`,
    passkeyRemove: 'Forget…',
    passkeyRemoveAsk: (label: string) => `Forget “${label}”? It will no longer sign you in.`,
    passkeyRemoved: (label: string) => `“${label}” forgotten.`,
    passkeyAdd: 'Remember another computer…',
    passkeyLinkOpened: 'Continue on the page your browser opened.',
    changeEmailTitle: 'Change your account’s address',
    changeEmailExplain: (server: string) => `A code is mailed to the new address. Then confirm it’s you on ${server}’s page.`,
    emailChanged: (email: string) => `Your account’s address is ${email} now.`,
    newEmail: 'New email address',
    leftOnServer: (server: string, why: string) => `${server} did not delete your account (${why}). Ask whoever runs it to.`,
  }, 'serverAccount'),

  person: messages('core', {
    notManagedHere: 'Your identity key can be managed only on the computer running this host.',
    /** In Your identity's (?). */
    markedHelp: 'What you save on this device is marked as yours.',
    serverIntro: 'Use Kuraa on a server from any browser.',
    /** Which server (0912): yours with a role, by name, then another by its address. */
    serverWhich: 'The server',
    serverOther: 'Another server, by its address',
    serverAddress: 'The server’s address',
    serverAddressPlaceholder: 'https://kuraa.example.org',
    serverContinue: 'Continue',
    serverDeviceMade: (server: string) => `${server} is one of your devices now.`,
    serverDeviceLink: 'Its sign-in link',
    serverCancel: 'Cancel',
    signedInTo: (server: string, name: string) => `Signed in to ${server} as ${name}, from this browser.`,
    /** In its (?) (0930). */
    signedInAbout: 'Your workspaces here are on the server, which has a key that signs as you.',
    signedInShared: 'Shared computer: nothing is kept in this browser, and you are signed out after 30 minutes unused. Edits not yet sent are lost if you close the page.',
    yourSignIn: 'Your sign-in…',
    signOut: 'Sign out',
    back: (to: string) => `‹ ${to}`,
    recoverHeading: 'Recover with your recovery key',
    showWords: 'Show as words',
    wordsAbout: 'Type these words on the device that has your identity key, under Add a device…. Give them to no one else.',
    showWordsHere: 'Show words',
    imported: (after: string) => `Your identity key is here now. ${after}`,
    nothing: 'Nothing to copy.',
    afterChangeHost: 'What you save from now on is marked as yours.',
    recoveryHere: 'Save it in a password manager or on paper. It gets your identity key back if this device is lost.',
    copyRecovery: 'Copy recovery key',
    recoverySaved: 'I’ve saved it',
    recoveryCopied: 'Copied. Once it is safe, choose I’ve saved it.',
    recoveryRemoved: 'Removed from this device. The copy you saved is the only one.',
    recoverPlaceholder: 'kuraa-recovery:…',
    recoverLabel: 'Your recovery key',
    recoverCheck: 'Next',
    recoverWhose: (name: string) => `This recovers ${name}’s identity key. Tick the devices that are still yours. Recent ones start unticked.`,
    vouchedOn: (date: string) => `added ${date}`,
    recoverNoKeys: 'Only this device will be yours. Add your other devices again afterwards.',
    /** Keys the identity's key revoked, offered back (0454): whoever had that key may have done it. */
    recoverRevoked: 'Removed before. Tick any you did not remove yourself.',
    recover: 'Recover',
    recovered: 'Your identity key is recovered, and on this device. Save its new recovery key.',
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
    workspacesAbout: (name: string) => `Tick the workspaces to add ${name} to. It can read everything in them.`,
    workspacesLoading: 'Loading…',
    workspacesNone: 'No workspaces on this device.',
    /** Those it holds already, in a line above the boxes (1002): not boxes ticked and greyed, each saying Has it. */
    workspacesHeld: (names: string[]) => `On it already: ${list(names)}.`,
    workspaceAdded: 'Added. It joins once reached',
    workspaceClosed: 'Not open on this device',
    workspaceNotOwner: (owner?: string) => (owner ? `Only its owner, ${owner}, can add a server` : 'Only its owner can add a server'),
    workspacesTakeOut: 'To take it out of a workspace: Workspace settings › People.',
    addTicked: (n: number) => (n === 0 ? 'Add to the ticked workspaces' : n === 1 ? 'Add to 1 workspace' : `Add to ${n} workspaces`),
    addingTo: (workspace: string) => `Adding to ${workspace}…`,
    addedTo: (name: string, n: number) => `${name} added to ${n === 1 ? '1 workspace' : `${n} workspaces`}.`,
    notAddedTo: (workspace: string, why: string) => `Not added to ${workspace}: ${why}`,
    remove: 'Remove…',
    /** Under Remove… in its own view (0647). */
    removeAbout: 'Workspaces it has stay on it until you take it out of each.',
    removeAsk: (name: string, role: 'owner' | 'admin' | null) =>
      `Remove ${name} from your servers?${role === 'owner' ? ' It is left with no owner.' : ''} Workspaces it has stay on it until you take it out of each.`,
    removed: (name: string, r: { left: boolean }) =>
      r.left ? `${name} is off your list.` : `${name} is off your list, but could not be reached to take you off it there.`,
    /** Under the list (0963): servers off it that still keep your settings, sealed, each to take out. */
    carryingAbout: 'No longer your servers, but still keeping your settings, sealed:',
    stopCarrying: 'Stop keeping your settings there…',
    stopCarryingAsk: (name: string) => `Stop keeping your settings on ${name}? It deletes its copy.`,
    stopCarryingConfirm: 'Stop keeping them',
    stoppedCarrying: (name: string) => `${name} no longer keeps your settings.`,
    pair: 'Pair a server…',
    pairAbout: 'Type the four words from kuraa server pair, or from its owner. The first to pair becomes its owner.',
    words: 'Four words',
    wordsPlaceholder: 'maple guitar sunset ocean',
    pairing: 'Pairing…',
    pairButton: 'Pair',
    paired: (name: string, role: 'owner' | 'admin') => (role === 'owner' ? `You are now the owner of ${name}.` : `You are now an admin of ${name}.`),
    /** Your role on a server (0451), beside its name; none (it said so, or it was paired before 0456): pair it again. */
    role: (role: 'owner' | 'admin' | null) => (role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'not paired'),
    noRoleAbout: 'You are no longer its owner or an admin. Pair it again to add it to workspaces.',
    /** Beside your role (its tooltip): what it lets you do there. */
    roleAbout: (role: 'owner' | 'admin') => (role === 'owner'
      ? 'You add it to workspaces, change its settings and choose its admins.'
      : 'You add it to workspaces and see its settings. Only its owner changes them.'),
    /** The server keeping your identity, where it keeps the workspaces you own too (0697): in place of a role. */
    account: 'has your identity key',
    accountAbout: 'This server has your identity key, and the workspaces you own.',
    newWorkspacesAccount: 'It is added to each workspace you own',
    accountRemoveAbout: 'It stays on your list while it has your identity key.',
    releaseTitle: (version: string) => `It runs Kuraa ${version}`,
    /** Beside its release, where a newer one is out (0951). */
    newer: 'update available',
    newerTitle: (version: string) => `Kuraa ${version} is available`,
    /** Beside a server another of yours shares its name with (0645): the start of its key, which tells them apart. */
    keyStartTitle: (start: string) => `Another of your servers has this name. This one’s key begins ${start}.`,
    /** Since your identity was recovered (0473 M9), until you look at its people. */
    recovered: 'look at its people',
    recoveredAbout: 'Your identity key was recovered. Under Owner and admins, remove anyone you do not know.',
    recoveredNoRole: 'Your identity key was recovered, and you are no longer an owner or admin here. Whoever runs the server can make you its owner again.',
    /** Its own view (0647), its parts each a card under a heading (0722): your role there and whether it is reached… */
    statusHeading: 'Status',
    /** …and, last, taking it off your list. */
    removeHeading: 'Remove from your servers',
    /** Its own view (0647): who runs it, asked of it as the view opens. */
    ownerAndAdmins: 'Owner and admins',
    /** And its settings and how it stands (0638), beneath. */
    settingsHeading: 'Settings',
    /** What each role may do (0451, 0638, 0642), in the heading's (?) (0930). */
    peopleAbout: 'Admins add it to workspaces, and see its settings, workspaces and accounts. Only the owner changes its settings and its admins.',
    peopleLoading: 'Asking the server…',
    /** Its owner and admins, or its settings, not shown as it was not reached: its dot says so, with Check again. */
    shownOnceReached: 'Shown once the server is reached.',
    owner: 'Owner',
    admin: 'Admin',
    noOwner: 'No owner.',
    you: '(you)',
    addAdmin: 'Add an admin…',
    /** Made one of your devices (0702), from Settings › You › Add a device… (0912): asked, then its link. */
    makeDeviceAsk: (server: string) => `Make ${server} one of your devices? Whoever runs it can then read your settings and credentials, and act as you in your workspaces.`,
    makeDeviceYes: 'Make it one',
    deviceLinkAbout: 'Open this link within an hour, in the browser you will use. It works once.',
    deviceLinkOpen: 'Open',
    deviceLinkCopy: 'Copy link',
    deviceLinkCopied: 'Copied.',
    adminWords: (code: string) => `Give them these words to type under Your servers › Pair a server…, within ten minutes: ${code}`,
    makeOwner: 'Make owner…',
    makeOwnerAsk: (name: string, server: string) => `Make ${name} the owner of ${server}? You stay an admin. Only they can then change its admins.`,
    madeOwner: (name: string) => `${name} is now the owner.`,
    removeAdmin: 'Remove…',
    removeAdminAsk: (name: string, server: string) => `Remove ${name} as an admin of ${server}?`,
    removedAdmin: (name: string) => `${name} is no longer an admin.`,
    /** Whether it is reached (0520): the dot beside its name, and its words. */
    checking: 'Checking…',
    reached: 'Reached just now',
    reachedRefused: (why: string) => `Reached just now. ${why}`,
    notReached: 'not reached',
    /** In its own view, beside a server not reached (0647): asked again; the button saying so meanwhile, in its place. */
    checkAgain: 'Check again',
    checkingAgain: 'Checking…',
    /** Handed a workspace from its People, not in the list yet. */
    joining: (name: string) => `${name} is joining.`,
    /** In a browser signed in to a server (0539): the server it is on, beside its name. */
    thisServer: 'this server',
    /** How many other servers you paired (0539), their names sealed for your computers. */
    serverDeviceOthers: (n: number, here: boolean) =>
      n === 0 ? (here ? 'No other servers.' : 'No servers.')
      : n === 1 ? `${here ? 'One more server' : 'One server'}, named in the Kuraa app on your computers.`
      : `${here ? `${n} more servers` : `${n} servers`}, named in the Kuraa app on your computers.`,
    serverDeviceNotHere: 'Pair, remove and manage your servers in the Kuraa app on one of your computers.',
  }, 'yourServers'),

  /** A server's settings and how it stands (0638), in its own view under Your servers (0647). */
  yourServerSettings: messages('core', {
    aboutOwner: 'Changes take effect when the server restarts.',
    aboutAdmin: 'Only the owner changes these.',
    keys: {
      name: 'name',
      accounts: 'who can make an account',
      accountDomains: 'account addresses',
      accountsByInvitation: 'who can make an account',
      accountsKeepWorkspaces: 'accounts’ workspaces',
      mailFrom: 'mail sender',
      smtp: 'mail server',
      devicesFor: 'who can use it from a browser',
      deviceMemory: 'server device memory',
      keepRemovedDays: 'days kept',
      autoUpdate: 'updates',
      reports: 'reports',
    },
    pending: (which: string[]) => `Saved, not yet in effect: ${which.join(', ')}.`,
    restart: 'Restart…',
    restartAsk: (name: string) => `Restart ${name}? People using it are cut off for a moment.`,
    restarting: 'Usually back within a minute.',
    restartingButton: 'Restarting…',
    restarted: (name: string) => `${name} is back.`,
    restartLate: (name: string) => `${name} is not back after two minutes. It may need starting where it runs.`,
    restartByHand: 'Restart it where it runs.',
    /** A newer release (0951), under How it stands: for its owner, Update… beside it. */
    newer: (version: string) => `Kuraa ${version} is available.`,
    update: 'Update…',
    updateAsk: (name: string, version: string, restarts: boolean) => restarts
      ? `Update ${name} to Kuraa ${version}? It restarts, and people using it are cut off for a moment.`
      : `Update ${name} to Kuraa ${version}? It takes effect when you restart it where it runs.`,
    updateButton: 'Update',
    updatingButton: 'Updating…',
    updating: (version: string) => `Downloading Kuraa ${version}…`,
    updated: (name: string, version: string) => `${name} runs Kuraa ${version}.`,
    updateLatest: 'It already runs the latest.',
    /** Put in place and not yet run (0951): by hand, or where nothing restarts it. */
    placed: (version: string) => `Kuraa ${version} is ready. It takes effect when the server restarts.`,
    updateByHand: 'Update it where it runs: kuraa update.',
    name: 'Name',
    namePlaceholder: 'Its domain or computer name',
    nameAbout: 'Its name in Your servers, and in its pairing words',
    keepRemovedDays: 'Days to keep a workspace it was taken out of',
    autoUpdate: 'Update automatically',
    autoUpdateAbout: 'Install each new release as it comes out',
    reports: 'Collect error logs and crash reports from users',
    reportsAbout: 'People’s devices can send it reports of what went wrong. Read them with kuraa server reports.',
    forPeopleReports: 'Send their error logs and crash reports here',
    autoUpdateNotOffered: 'Install its service again with --auto-update to offer this.',
    fromRepository: 'It runs from the repository. Update it with git pull.',
    fixed: 'Set on the server’s command line',
    fixedList: (which: string[]) => `Set on the server’s command line: ${which.join(', ')}.`,
    serverDevices: 'User Login',
    /** Who may use it as one of their devices (0950), from a browser; people with accounts are Accounts'. */
    devicesFor: 'Who can use it from a browser',
    devicesForChoices: { anyone: 'Anyone using Kuraa', members: 'Anyone in its workspaces', admins: 'Its owner and admins', none: 'No one' },
    /** Where accounts are on, people with them always can (0950): No one is then only they, and the others say so. */
    devicesForAccountsOnly: 'Only people with accounts',
    devicesForAccountsToo: 'People with accounts always can.',
    deviceMemory: 'Memory for each person (MB)',
    deviceMemoryAbout: 'The most memory each signed-in person’s work can take',
    noWeb: 'This server has no web side (--web-domain), so no one signs in from a browser.',
    accounts: 'Accounts',
    /** Who can make an account (0952), as User Login's who can use it from a browser. */
    accountsWho: 'Who can make an account',
    accountsWhoChoices: { none: 'No one', invited: 'People the owner invites', addresses: 'Anyone at an allowed address', anyone: 'Anyone' },
    accountsNeedMail: 'Set up Mail below first.',
    accountsFixed: 'Accounts are set on the server’s command line (--accounts).',
    keepWorkspaces: 'Keep their workspaces on this server',
    noRecoveryKey: 'No recovery key: someone who loses every computer can’t get their account back by email.',
    noRecoveryKeyAbout: 'An emailed code still signs in a new computer, but their account opens only once a computer that remembers them does. Whoever runs the server can give it a recovery key: see Servers in the wiki.',
    keepWorkspacesAbout: 'On: every workspace they own is kept here too. Off: only those its owner and admins add',
    accountDomains: 'Allowed addresses',
    /** The mail its accounts are sent by, a card of its own beneath Accounts (0722). */
    mail: 'Mail',
    accountDomainsPlaceholder: 'example.org, example.com',
    mailFrom: 'Send mail from',
    mailFromPlaceholder: 'Kuraa <kuraa@example.org>',
    smtpHost: 'Mail server',
    smtpHostPlaceholder: 'smtp.example.org',
    smtpPort: 'Port',
    smtpUser: 'User',
    smtpPassword: 'Password',
    smtpPasswordKept: 'Saved',
    smtpPasswordAbout: 'Leave empty to keep the saved password',
    smtpSecure: 'TLS from the start (port 465)',
    smtpSecureAbout: 'Off: STARTTLS (port 587)',
    testTo: 'Send a test mail to',
    testToPlaceholder: 'you@example.org',
    testMail: 'Send a test mail',
    testSent: (to: string) => `Sent to ${to}. Check spam if it does not arrive.`,
    saved: 'Saved. It takes effect when the server restarts.',
    savedNow: 'Saved.',
    changes: 'Changes',
    changed: (who: string, when: string, which: string[]) => `${when}: ${who} changed ${which.join(', ')}`,
    standing: 'How it stands',
    /** How it stands, as facts with names (2026-12-21: one run-on line was hard to read). */
    version: 'Version',
    release: (release: string | null) => (release ? `Kuraa ${release}` : 'From the repository'),
    started: 'Started',
    startedWhen: (since: string, service: boolean) => `${since}${service ? '' : ', by hand'}`,
    diskLabel: 'Disk',
    disk: (free: string, total: string) => `${free} free of ${total}`,
    noWorkspaces: 'It has no workspaces.',
    /** Its workspaces, under their own heading: how many, and the room they take in all. */
    heldWorkspaces: (n: number, size: string | null) => `${n} workspace${n === 1 ? '' : 's'}${size ? ` · ${size} in all` : ''}`,
    /** What its size counts (0858): more than the files, by design (0073). */
    sizeAbout: 'All the server keeps of it: every version, and encrypted copies for its members’ devices. Often several times the files’ size.',
    /** Its size said as what it is (0900): the server cannot read the files (sealed), so all it keeps, history and all. */
    workspaceLine: (online: number, devices: number, last: string | null) =>
      [devices ? `${online} of ${devices} device${devices === 1 ? '' : 's'} connected` : 'No devices yet', last ? `last work ${last}` : null].filter(Boolean).join(' · '),
    /** A workspace it holds and is not in (0783): taken out, opening, not opening (why), or waiting to be let in. */
    notIn: (w: { out?: string; opening?: boolean; error?: string }) =>
      w.out ? 'Taken out: its copy goes within the minute' : w.opening ? 'Opening…' : w.error ? `Could not open: ${w.error}` : 'Waiting for a member’s device to let it in',
    /** Its accounts (0642): those made, those invited, and Add a person…. */
    people: 'People with accounts',
    accountsOff: 'Accounts are off. Turn them on above, and restart.',
    noAccounts: 'No accounts yet.',
    accountLine: (devices: number, passkeys: number, since: string) => `${devices} device${devices === 1 ? '' : 's'} · ${passkeys ? `${passkeys} passkey${passkeys === 1 ? '' : 's'}` : 'no passkey yet'} · since ${since}`,
    invitedLine: (by: string, when: string) => `invited by ${by} ${when}`,
    invitationOver: 'invitation expired',
    inviteAgain: 'Send again',
    inviteCancel: 'Cancel it',
    addPerson: 'Add a person…',
    addAbout: 'They are mailed a link to make their identity key here, with a passkey. It works for two weeks.',
    addBrings: 'Workspaces they are given',
    addEmail: 'Email address',
    addName: 'Their name',
    addSend: 'Send the invitation',
    invited: (email: string) => `An invitation was sent to ${email}.`,
    inviteCancelled: (email: string) => `The invitation to ${email} was cancelled.`,
    /** The workspaces it gives its accounts' people (0698). */
    given: 'Workspaces given',
    givenAbout: 'People with accounts here join these workspaces when their address matches.',
    givenLine: (kept: boolean, left: number, waiting: number, by: string) =>
      [kept ? 'they cannot leave it' : null, `${left} link${left === 1 ? '' : 's'} left`, waiting ? `${waiting} joining` : null, `by ${by}`].filter(Boolean).join(' · '),
    give: 'Give a workspace…',
    giveWhat: 'Workspace',
    giveChoose: 'Choose one you are an admin of',
    giveDomains: 'To addresses at',
    giveDomainsExample: 'example.org',
    giveEmails: 'And to these addresses',
    giveWhomAbout: 'Separate with commas or spaces. Left empty, only people you invite with it are given it.',
    givenInvitedOnly: 'those invited with it',
    giveKept: 'They cannot leave it',
    giveKeptAbout: 'While this server has their identity key. An admin of the workspace can still remove them.',
    giveSend: 'Give it',
    givenSaid: (workspace: string) => `${workspace} is given. People with accounts are told by mail.`,
    ungive: 'Stop giving…',
    ungiveAsk: (workspace: string, server: string) => `Have ${server} stop giving ${workspace}? People already in it stay.`,
    ungivenSaid: (workspace: string) => `${workspace} is no longer given.`,
    /** What it sets for its people (0699). */
    /** Where accounts are off: the components set for those using it from a browser (0950). */
    forPeople: 'For people using it from a browser',
    /** What each account starts with (0952). */
    newAccounts: 'New accounts',
    componentsAlsoBrowser: 'Components also apply to anyone using it from a browser.',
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
    limitsAbout: 'Past a limit, the server takes no more of a person’s workspaces. Those it has keep syncing.',
    limitNotNumber: 'A limit is a whole number of workspaces, or a number of GB.',
    forPeopleChanged: (by: string, when: string) => `Last changed by ${by} ${when}.`,
    leave: 'Let go…',
    leaveAsk: (workspace: string, server: string) => `Have ${server} delete its copy of ${workspace}? It stays a member until the workspace’s owner removes it.`,
  }, 'yourServerSettings'),
};
