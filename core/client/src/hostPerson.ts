// You on this computer, through the host: where it listens only on this
// computer, whoever has its access code is its owner (decision 0047), in a
// browser as in the desktop app. Null where it does not (a host open to the
// network: its key is its owner's).
import { ApiError, type HostApi } from './api.js';
import type { PersonShell } from './shell.js';
import { notConfirmed } from './errors.js';
import { S } from './strings.js';

/** What failed, as the page says it: not confirmed (0578) in its own words, else as the host said. */
const said = (e: unknown): string => (notConfirmed(e) ? S.errors.notConfirmed : (e as Error).message);

/** Text still to come put on the clipboard, the write begun now; where the browser takes no promise, once it is here. */
async function writeText(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return navigator.clipboard.writeText(await text);
  const blob = text.then((t) => new Blob([t], { type: 'text/plain' }));
  // A write refused at once never looks at it: its failing is the caller's to say.
  blob.catch(() => undefined);
  await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
}

export async function hostPerson(api: HostApi): Promise<PersonShell | null> {
  try {
    if (!(await api.person())) return null;
  } catch (e) {
    // An older host said so with a 404.
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
  /** Your recovery key as the host gave it, where the browser did not let it be copied: for the next press, a minute. */
  let uncopied: { line: string; until: number } | null = null;
  const copyRecovery = async (): Promise<string | null> => {
    const line = uncopied && Date.now() < uncopied.until ? Promise.resolve(uncopied.line) : api.recoveryLine();
    uncopied = null;
    // Begun within the press, the key given as it comes: the system asks that it is you first (0578), and a browser
    // refuses a write begun some seconds after the press.
    const written = writeText(line).then(() => true, () => false);
    try {
      const given = await line;
      if (await written) return null;
      uncopied = { line: given, until: Date.now() + 60_000 };
      return S.person.copyAgain;
    } catch (e) {
      return said(e);
    }
  };
  const attempt = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return null;
    } catch (e) {
      return said(e);
    }
  };
  /** What an act answered, or what failed, as the page says it. */
  const answered = async <T>(fn: () => Promise<T>): Promise<T | string> => {
    try {
      return await fn();
    } catch (e) {
      return said(e);
    }
  };
  return {
    afterChange: S.person.afterChangeHost,
    get: async () => {
      const p = await api.person();
      if (!p) throw new Error(S.person.notManagedHere);
      return p;
    },
    create: (name) => attempt(() => api.createPerson(name)),
    addDevice: async (words) => {
      try {
        return await api.addDevice(words);
      } catch (e) {
        return said(e);
      }
    },
    move: async (words) => {
      try {
        return await api.moveIdentity(words);
      } catch (e) {
        return said(e);
      }
    },
    answer: async (asking, yes) => {
      try {
        const r = await api.answerAsking(asking, yes);
        return 'declined' in r ? null : r;
      } catch (e) {
        return said(e);
      }
    },
    revoke: (key, elsewhere) => attempt(() => api.revokeKey(key, elsewhere)),
    account: {
      get: () => api.serverAccount().catch(() => null),
      server: (address) => answered(() => api.accountServer(address)),
      ask: (o) => answered(() => api.accountAsk(o)),
      passcode: (email) => answered(() => api.accountPasscode(email)),
      confirm: (id, code) => answered(() => api.accountConfirm(id, code)),
      signIn: (o) => attempt(() => api.accountSignIn(o)),
      moveIn: (o) => attempt(() => api.accountMoveIn(o)),
      changeEmail: (o) => attempt(() => api.accountChangeEmail(o)),
      moveOut: (grant) => answered(() => api.accountMoveOut(grant)),
      passkeys: () => answered(() => api.accountPasskeys()),
      passkeyLink: () => answered(() => api.accountPasskeyLink()),
      removePasskey: (id, label) => answered(() => api.accountRemovePasskey(id, label)),
    },
    pairing: { ahead: () => api.pairAhead(), start: () => api.offerPairing('device'), state: (id) => api.pairingState(id), cancel: (id) => api.cancelPairing(id) },
    moving: { start: () => api.offerPairing('move'), state: (id) => api.pairingState(id), cancel: (id) => api.cancelPairing(id) },
    copyRecovery,
    recoveryLine: () => api.recoveryLine().catch(() => null),
    recoverySaved: () => {
      uncopied = null;
      return attempt(() => api.recoverySaved());
    },
    nameBackupXwing: (line) => attempt(() => api.nameBackupXwing(line)),
    previewRecovery: async (line) => {
      try {
        return await api.previewRecovery(line);
      } catch (e) {
        return said(e);
      }
    },
    recover: (line, keep, undo) => {
      uncopied = null;
      return attempt(() => api.recover(line, keep, undo));
    },
    credentials: () => api.personCredentials().catch(() => []),
    makeServerDevice: async (address) => {
      try {
        return await api.makeServerDevice(address);
      } catch (e) {
        return said(e);
      }
    },
    nameKey: async (key, name, server) => {
      try {
        return (await api.nameKey(key, name, server)).said;
      } catch (e) {
        return said(e);
      }
    },
    sayName: () => attempt(() => api.sayName()),
    confirmKey: () => attempt(() => api.confirmKey()),
  };
}

/**
 * Make your identity, from your name, if this computer has none yet (0038): the
 * first time the app runs with a name for you, or when you first set one in
 * Settings. What you save is then marked as yours, without your asking.
 */
export async function ensureIdentity(person: PersonShell, name: string): Promise<void> {
  if (!name.trim() || name.trim() === unconfirmed || (await person.get()).identity) return;
  await person.create(name.trim());
}

/**
 * A name the page's browser kept alone (0637), not yet known to be its host's person's: no identity is made from it,
 * wherever asked (whoYouAre.ts, Settings › You), until the page has asked its host. Null once it has.
 */
let unconfirmed: string | null = null;
export function nameUnconfirmed(name: string | null): void {
  unconfirmed = name?.trim() || null;
}

/** You on this computer, through the host where it allows; null where it does not. */
export async function personShellFor(api: HostApi): Promise<PersonShell | null> {
  return hostPerson(api).catch(() => null);
}
