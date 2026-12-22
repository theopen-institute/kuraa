// A server's people (decisions 0451, 0456): its owner and admins, identities that hand it workspaces and configure it
// from the app, as a workspace's owner and admins do theirs (0070). Kept in people.json in its folder:
//
// - the owner (at most one) and the admins, each by identity: its id, its name, its log as last seen (so a key replaced
//   by a recovery is not taken back by an older log), and since when;
// - claims: the hash of each token pairing words carry, what it makes whoever honours it, and until when it is good.
//
// Pairing is the one way in (0456): `server pair` makes whoever takes its words the owner where there is none, else an
// admin; `--owner`, the owner. None of it is needed: a server no one has paired with is run from its shell alone, as
// it always was. The shell (`server pair`, `owner`, `unadmin`) may change anything; the owner, from the app, the
// admins; anyone may leave.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { isHexKey, readIfThere, sameSecret, writePrivate, type CheckedIdentity, type ServerPerson, type ServerPeopleRole } from '@kuraa-writer/host';

/** Someone with a role, as kept. */
export interface Kept extends ServerPerson {
  /** Their identity's log, as last seen (key events, as sent). */
  events: unknown[];
  /** Since when they have had a role here, in ms since 1970. */
  since: number;
}

/** What a claim makes whoever honours it: the owner, an admin, or (`server pair`, 0456) the owner where there is none, else an admin. */
export type ClaimRole = ServerPeopleRole | 'person';

interface Claim {
  hash: string;
  role: ClaimRole;
  until: number;
}

/** The owner and admins, as listed. */
export interface PeopleShown {
  owner: ServerPerson | null;
  admins: ServerPerson[];
}

/** How long a claim is good once offered: its words' ten minutes, and an hour for the app that took them to ask. */
export const CLAIM_MS = 70 * 60_000;

const hashOf = (token: string) => createHash('sha256').update('kuraa-server-claim\0').update(token).digest('hex');
const shownOf = (k: Kept): ServerPerson => ({ id: k.id, name: k.name });

function keptOf(v: unknown): Kept | null {
  const k = v as Partial<Kept> | null;
  if (!k || !isHexKey(k.id) || typeof k.name !== 'string' || !Array.isArray(k.events)) return null;
  return { id: k.id, name: k.name, events: k.events, since: typeof k.since === 'number' ? k.since : 0 };
}

export class ServerPeople {
  private readonly file: string;
  private owner: Kept | null = null;
  private admins: Kept[] = [];
  private claims: Claim[] = [];
  private writing: Promise<void> = Promise.resolve();
  /** Why its file could not be read as it started, if it could not: nothing is written over it then (0832). */
  private unreadable: Error | null = null;

  constructor(private readonly o: { data: string; log?: (m: string) => void }) {
    this.file = join(o.data, 'people.json');
  }

  /**
   * Its owner and admins read. None only where there is no file: one there that cannot be read, or not as them, is
   * thrown, and every change refused after, never taken for none and written over with whoever pairs next (0832).
   */
  async start(): Promise<void> {
    let v: Record<string, unknown> | null;
    try {
      const text = await readIfThere(this.file);
      if (text === null) return;
      v = JSON.parse(text) as Record<string, unknown>;
      if (!v || typeof v !== 'object') throw new Error('not an object');
    } catch (e) {
      this.unreadable = new Error(`The server's owner and admins (${this.file}) could not be read (${(e as Error).message}). Put it right and start the server again: nothing was changed.`, { cause: e });
      throw this.unreadable;
    }
    this.owner = keptOf(v.owner);
    this.admins = Array.isArray(v.admins) ? v.admins.map(keptOf).filter((k): k is Kept => !!k && k.id !== this.owner?.id) : [];
    this.claims = Array.isArray(v.claims) ? (v.claims as Claim[]).filter((c) => c && typeof c.hash === 'string' && (c.role === 'owner' || c.role === 'admin' || c.role === 'person') && typeof c.until === 'number') : [];
  }

  /**
   * Written as it is now, in turn; waited for by `close`. Refused to whoever awaits it where it could not be (0453, L5),
   * so a claim or a role not written is never said to be made (said in the log too).
   */
  save(): Promise<void> {
    if (this.unreadable) return Promise.reject(this.unreadable);
    const now = Date.now();
    this.claims = this.claims.filter((c) => c.until > now);
    const text = `${JSON.stringify({ owner: this.owner, admins: this.admins, claims: this.claims }, null, 1)}\n`;
    const written = this.writing.then(() => writePrivate(this.file, text));
    this.writing = written.catch((e: Error) => this.o.log?.(`people: could not write ${this.file}: ${e.message}`));
    return written;
  }

  /** A change kept, or undone where it could not be written: what is here stays what the file says. */
  private async changed(change: () => void): Promise<void> {
    const before = { owner: this.owner, admins: [...this.admins], claims: [...this.claims] };
    change();
    try {
      await this.save();
    } catch (e) {
      Object.assign(this, before);
      throw e;
    }
  }

  close(): Promise<void> {
    return this.writing;
  }

  /** The owner and admins. */
  list(): PeopleShown {
    return { owner: this.owner ? shownOf(this.owner) : null, admins: this.admins.map(shownOf) };
  }

  /** The role of an identity here, by id. */
  roleOf(id: string): ServerPeopleRole | null {
    return this.owner?.id === id ? 'owner' : this.admins.some((a) => a.id === id) ? 'admin' : null;
  }

  /** Its owner and admins as kept: each with their log as last seen (0806: whom it waits for at the meeting point). */
  everyone(): Kept[] {
    return [...(this.owner ? [this.owner] : []), ...this.admins];
  }

  private kept(id: string): Kept | undefined {
    return this.owner?.id === id ? this.owner : this.admins.find((a) => a.id === id);
  }

  /**
   * An identity a request came from, checked against the log kept for it (0451): `known` merges the two (serverAdd's
   * withKnownLog). Its log and name kept as they now are. Throws where its key there is no longer its key.
   */
  async seen(who: CheckedIdentity, known: (who: CheckedIdentity, log: unknown[] | undefined) => CheckedIdentity | null): Promise<CheckedIdentity> {
    const k = this.kept(who.id);
    const now = known(who, k?.events);
    if (!now && who.device) throw new Error('this device is no longer one of yours here: add it again, or use one that is');
    if (!now) throw new Error('your identity key was replaced: use a device that has the new one');
    if (k && (k.events.length !== now.events.length || k.name !== now.name)) {
      Object.assign(k, { events: now.events, name: now.name });
      // Its log kept as it now is where it can be; not written, it is still checked against the one it was.
      await this.save().catch(() => undefined);
    }
    return now;
  }

  /** A claim's token offered (pairing words), good until `until`. */
  async offerClaim(token: string, role: ClaimRole, until: number): Promise<void> {
    await this.changed(() => this.claims.push({ hash: hashOf(token), role, until }));
  }

  /** A claim taken back (its words not taken). */
  async dropClaim(token: string): Promise<void> {
    const hash = hashOf(token);
    await this.changed(() => (this.claims = this.claims.filter((c) => c.hash !== hash)));
  }

  /**
   * A claim honoured, once: whoever asks given its role (`person`: the owner where there is none, else an admin; one who
   * has a role keeps it). Throws where there is no such claim, or it has ended.
   */
  async claim(token: string, who: CheckedIdentity): Promise<ServerPeopleRole> {
    const got = Buffer.from(hashOf(token), 'hex');
    const now = Date.now();
    const c = this.claims.find((x) => x.until > now && sameSecret(Buffer.from(x.hash, 'hex'), got));
    if (!c) throw new Error('those words have expired or were used: ask for new words');
    const k: Kept = { id: who.id, name: who.name, events: who.events, since: now };
    await this.changed(() => {
      this.claims = this.claims.filter((x) => x !== c);
      if (c.role === 'owner' || (c.role === 'person' && !this.owner)) {
        if (this.owner?.id !== who.id) {
          this.admins = this.admins.filter((a) => a.id !== who.id);
          if (this.owner) this.admins.push(this.owner);
          this.owner = k;
        }
      } else if (!this.roleOf(who.id)) this.admins.push(k);
    });
    this.o.log?.(`people: ${who.name} (${who.id.slice(0, 8)}) is ${this.roleOf(who.id) === 'owner' ? 'the owner' : 'an admin'}`);
    return this.roleOf(who.id)!;
  }

  /** An admin made the owner; the owner before stays an admin. Throws where `id` is not an admin. */
  async makeOwner(id: string): Promise<void> {
    if (this.owner?.id === id) return;
    const a = this.admins.find((x) => x.id === id);
    if (!a) throw new Error('only an admin can be made the owner: make them one first');
    await this.changed(() => {
      this.admins = this.admins.filter((x) => x !== a);
      if (this.owner) this.admins.push(this.owner);
      this.owner = a;
    });
    this.o.log?.(`people: ${a.name} (${id.slice(0, 8)}) made the owner`);
  }

  /**
   * Someone with a role here retired into another identity (1010): their role is the other's, and they have none. The
   * higher of the two, where the other had one. Throws where whoever asks has none.
   */
  async succeed(id: string, to: { id: string; name: string; events: unknown[] }): Promise<ServerPeopleRole> {
    const role = this.roleOf(id);
    if (!role) throw new Error('only its owner and admins have a role here to pass on');
    if (id === to.id) return role;
    const k: Kept = this.kept(to.id) ?? { ...to, since: Date.now() };
    await this.changed(() => {
      this.admins = this.admins.filter((a) => a.id !== id && a.id !== to.id);
      if (role === 'owner') this.owner = k;
      else if (this.owner?.id !== to.id) this.admins.push(k);
    });
    this.o.log?.(`people: ${id.slice(0, 8)} retired into ${k.name} (${to.id.slice(0, 8)}), who is ${this.roleOf(to.id) === 'owner' ? 'the owner' : 'an admin'} now`);
    return this.roleOf(to.id)!;
  }

  /** Someone taken off: an admin, or the owner (by the shell, or leaving: the server then has none). False where they had no role. */
  async remove(id: string): Promise<boolean> {
    if (!this.roleOf(id)) return false;
    await this.changed(() => {
      if (this.owner?.id === id) this.owner = null;
      else this.admins = this.admins.filter((a) => a.id !== id);
    });
    this.o.log?.(`people: ${id.slice(0, 8)} no longer has a role here`);
    return true;
  }

  /** An id said in full, or a part of one at least 8 long that names one person here alone. */
  idOf(given: string): string | null {
    const g = given.trim().toLowerCase();
    if (!/^[0-9a-f]{8,64}$/.test(g)) return null;
    const all = [...(this.owner ? [this.owner] : []), ...this.admins].filter((k) => k.id.startsWith(g));
    return all.length === 1 ? all[0]!.id : null;
  }
}
