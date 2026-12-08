// You on this computer, through the host: where it listens only on this
// computer, whoever has its access code is its owner (decision 0047), in a
// browser as in the desktop app. Null where it does not (a host open to the
// network: its key is its owner's).
import { ApiError, type HostApi } from './api.js';
import type { PersonShell } from './shell.js';
import { S } from './strings.js';

export async function hostPerson(api: HostApi): Promise<PersonShell | null> {
  try {
    if (!(await api.person())) return null;
  } catch (e) {
    // An older host said so with a 404.
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
  const copied = async (line: () => Promise<string>) => {
    try {
      await navigator.clipboard.writeText(await line());
      return true;
    } catch {
      return false;
    }
  };
  const attempt = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return null;
    } catch (e) {
      return (e as Error).message;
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
    import: (line) => attempt(() => api.importPerson(line)),
    addDevice: async (words) => {
      try {
        return await api.addDevice(words);
      } catch (e) {
        return (e as Error).message;
      }
    },
    move: async (words) => {
      try {
        return await api.moveIdentity(words);
      } catch (e) {
        return (e as Error).message;
      }
    },
    answer: async (asking, yes) => {
      try {
        const r = await api.answerAsking(asking, yes);
        return 'declined' in r ? null : r;
      } catch (e) {
        return (e as Error).message;
      }
    },
    keepHere: () => attempt(() => api.keepIdentityHere()),
    revoke: (key, elsewhere) => attempt(() => api.revokeKey(key, elsewhere)),
    again: (line) => attempt(() => api.personAgain(line)),
    copy: () => copied(() => api.exportPerson()),
    pairing: { start: () => api.offerPairing('device'), state: (id) => api.pairingState(id), cancel: (id) => api.cancelPairing(id) },
    moving: { start: () => api.offerPairing('move'), state: (id) => api.pairingState(id), cancel: (id) => api.cancelPairing(id) },
    copyRecovery: () => copied(() => api.recoveryLine()),
    recoveryLine: () => api.recoveryLine().catch(() => null),
    recoverySaved: () => attempt(() => api.recoverySaved()),
    previewRecovery: async (line) => {
      try {
        return await api.previewRecovery(line);
      } catch (e) {
        return (e as Error).message;
      }
    },
    recover: (line, drop, undo) => attempt(() => api.recover(line, drop, undo)),
    credentials: () => api.personCredentials().catch(() => []),
    askServer: async (address, code) => {
      try {
        return await api.askServer(address, code);
      } catch (e) {
        return (e as Error).message;
      }
    },
    approveServer: (address, code, key, name) => attempt(() => api.approveServer(address, code, key, name)),
    nameKey: async (key, name, seat) => {
      try {
        return (await api.nameKey(key, name, seat)).said;
      } catch (e) {
        return (e as Error).message;
      }
    },
  };
}

/**
 * Make your identity, from your name, if this computer has none yet (0038): the
 * first time the app runs with a name for you, or when you first set one in
 * Settings. What you save is then marked as yours, without your asking.
 */
export async function ensureIdentity(person: PersonShell, name: string): Promise<void> {
  if (!name.trim() || (await person.get()).identity) return;
  await person.create(name.trim());
}

/** You on this computer, through the host where it allows; null where it does not. */
export async function personShellFor(api: HostApi): Promise<PersonShell | null> {
  return hostPerson(api).catch(() => null);
}
