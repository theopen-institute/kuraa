// Whom this device is for, and the key it signs with (0035, 0066, 0170, 0174): this computer's person's identity, as
// it keeps it (read again when its file changes) or as another computer vouched for its key; the signing key; and
// what this device says of them in the workspace (which key it signs with, that the key is its person's, which of
// their keys they revoked), again whenever any of that changes. Part of a workspace's node (node.ts), which it
// reaches through SelfContext.
import { isThereFollowing } from '../base/files.js';
import { stat } from 'node:fs/promises';
import type { KeyPair } from '../base/keys.js';
import type { Repository } from '../repository.js';
import { boxKeys, xwingFile, xwingKeys } from '../boxKey.js';
import { keepXwingNamed, nameXwing, xwingNamedHere, xwingWord, type XwingStatement } from './xwingNamed.js';
import { backupXwingHere, keepBackupXwing, type BackupXwing } from './backupXwing.js';
import { backupNamed } from './backupKey.js';
import { backupHalvesHere, keepPersonKeyNamed, ownPersonKeyNamed, personKeyHere, personKeyLater, personKeyNamedHere, personKeyPlace, recoverPersonKey, sealPersonKey, takeOffered, takePersonKey, type PersonKeyStatement } from './personKey.js';
import { resolve } from './kel.js';
import type { Identity } from './identity.js';
import { adoptLog, movedWithout, newerLog } from './holder.js';
import { RecoveryKeyUsed } from './keyRecords.js';
import { createPerson, IdentityKeyNeeded, identityInHand, keepOwnVouch, vouchedHere, readPerson, signingFile, signingKey, type Person, type PersonKeys, type Vouched } from './person.js';
import { noteRevokedSeen, revokedFile, revokedKeys } from './revoked.js';
import type { Policy } from './policy.js';
import { revokeKeyMessage } from './records.js';
import type { TipsApart } from './tips.js';
import { signHex, type SigningKey } from '../signer.js';
import { XWING_PUBLIC } from '../signerCore.js';

/** A move of the identity from the key this device holds, which it never made (0702, M6): not followed. */
const MOVED_WITHOUT = 'peers: your identity was moved from this device’s key by a move this device never made: its key kept here, the move not followed; stop it, or recover your identity (Settings › You)';

/** What this device's person and signing reach of the node they are part of (node.ts builds it): each read when asked. */
export interface SelfContext {
  readonly identity: Identity;
  git(): Repository;
  log(m: string): void;
  /** What this device is called to its peers. */
  name(): string;
  /** NodeOptions: the person, a vouch from another computer, the signing key, where revoked keys are, held by a server. */
  person(): Person | null | undefined;
  /** An identity made here (ensurePerson), said to whoever waits on one (NodeOptions.personMade). */
  personMade(): void;
  vouched(): Vouched | undefined;
  signing(): KeyPair | undefined;
  revokedFile(): string | undefined;
  /** Whose device this is: their keys, beside their identity's file (NodeOptions.keys). */
  keys(): PersonKeys;
  /** The commits this device's branches and spaces are at, apart (tips.ts). */
  tipsApart(): Promise<TipsApart>;
  /** Whether this device holds the workspace yet: not while it joins or copies it (NodeOptions.joining, copying). */
  holdsWorkspace(): boolean;
  /** A workspace made here founded unsealed (NodeOptions.unsealed: its owner's choice, 0914, or a test's). */
  unsealed(): boolean;
  /** A workspace made here founded with its sealed work on refs of its own (NodeOptions.sealedRefs, 0868). */
  sealedRefs(): boolean;
}

export class Self {
  constructor(private readonly ctx: SelfContext) {}

  /** This device's person's identity file (each hub's, 0479). */
  private file(): string {
    return this.ctx.keys().file;
  }

  /** Said again in the workspace at the next sync (welcomed: nothing could be said before it had the secret). */
  sayAgain(): void {
    this.saidFor = '';
  }

  /** This device's box key (0454), its public half: named in its statement as a device (0702). Kept beside its person's file. */
  private async box(): Promise<string> {
    return (await boxKeys(this.file())).publicKey.toString('hex');
  }

  /**
   * The backup key's X-Wing half as the backup key named it (0806, step 4), for the backup key the identity's log names
   * now: the statement kept beside its person's file, or found in this workspace (made on another device of theirs: kept
   * here then, for every workspace). Null where neither: it is named where the recovery key is next in hand.
   */
  private async backupXwing(person: Person): Promise<BackupXwing | null> {
    const backup = backupNamed(person.events);
    if (!backup) return null;
    const kept = await backupXwingHere(person.id, backup, this.file());
    if (kept) return kept;
    const found = await this.ctx.identity.backupXwingSaid(person.id, backup);
    if (found) await keepBackupXwing(found, this.file());
    return found;
  }

  /**
   * This device's X-Wing key as its identity named it (0755): the statement kept here, or a later one this workspace
   * has by the identity's key now (named on the device holding it: kept here, for every workspace); where neither and
   * the identity's key is in hand here, named now. Null where none is, yet (named on the holder at its next act).
   */
  private async xwingNamed(person: Person, key: KeyPair): Promise<XwingStatement | null> {
    const file = this.file();
    const k = key.publicKey.toString('hex');
    const xwing = (await xwingKeys(file)).publicKey.toString('hex');
    const pk = person.publicKey.toString('hex');
    let kept = await xwingNamedHere(k, xwing, file);
    const found = await this.ctx.identity.xwingSaid(k, xwing);
    if (found && found.person === person.id && found.personKey === pk && (!kept || kept.personKey !== pk || found.n > kept.n)) {
      await keepXwingNamed(found, file);
      kept = found;
    }
    if (kept?.person === person.id && kept.personKey === pk) return kept;
    if (!identityInHand(person)) return kept?.person === person.id ? kept : null;
    const named = nameXwing(person, k, xwing, xwingWord(key, xwing), kept?.n);
    await keepXwingNamed(named, file);
    return named;
  }

  /**
   * A device its identity's holder vouched for, with no person file of its own (0170: a server device): its X-Wing key
   * as the holder named it in the act that made it (0779), the statement kept beside its keys, or a later one this
   * workspace has by the identity's key then (0781). Null where none is: it is never named here, without the identity.
   */
  private async xwingVouched(v: Vouched, key: KeyPair): Promise<XwingStatement | null> {
    const file = this.file();
    // None made here for this: one made without its identity is named by no one.
    if (!isThereFollowing(xwingFile(file))) return null;
    const k = key.publicKey.toString('hex');
    const xwing = (await xwingKeys(file)).publicKey.toString('hex');
    let kept = await xwingNamedHere(k, xwing, file);
    const found = await this.ctx.identity.xwingSaid(k, xwing);
    if (found && found.person === v.id && found.personKey === v.personKey && (!kept || kept.personKey !== v.personKey || found.n > kept.n)) {
      await keepXwingNamed(found, file);
      kept = found;
    }
    return kept?.person === v.id && kept.personKey === v.personKey ? kept : null;
  }

  /**
   * This person's own sealing key as their identity named it (1039): the statement kept beside their file, or one this
   * workspace has that counts and is later (named on the device holding the identity: kept here, for every workspace);
   * named now where the identity's key is in hand here and none is named under it. Null where none is, yet (named on the
   * holder at its next act).
   */
  /** Whether a server keeps this device's person's identity (an account, 0611): no device does, and none is waited for. */
  private async atServer(): Promise<boolean> {
    const { readAccount } = await import('../serverAccount.js');
    return !!(await readAccount(this.file()).catch(() => null));
  }

  private async personKeyNamed(person: Person): Promise<PersonKeyStatement | null> {
    const file = this.file();
    const state = resolve(person.events, person.id);
    let kept = await personKeyNamedHere(person.id, file);
    const revoked = this.ctx.revokedFile() ?? revokedFile(file);
    // The keys of theirs this workspace knows revoked that the statement here leaves in: kept, for the key to be named
    // anew without them (personKey.ts: now where the identity's key is in hand, else in the holder's next act).
    await noteRevokedSeen(await this.ctx.identity.personKeyOwes(person.id), revoked);
    const found = await this.ctx.identity.personKeySaid(person.id);
    if (state && found && found.proof !== kept?.proof && personKeyPlace(state, found.personKey) >= 0 && (!kept || personKeyLater(state, found, kept))) {
      await keepPersonKeyNamed(found, file);
      kept = found;
    }
    if (identityInHand(person)) return ownPersonKeyNamed(person, state, kept, file, revoked);
    return kept && personKeyPlace(state, kept.personKey) >= 0 ? kept : null;
  }

  /** The records the person's key was last passed on for (passPersonKey): nothing to do again until they change. */
  private passedFor: unknown = null;
  private taken = false;
  /** Whether this device waits for its person's own key (1039): named in this workspace, and sealed to this device by no other of theirs yet. Said in the app (syncTrouble.ts). */
  waits = false;
  /**
   * Whether this person's own key is still to be named here (1039): their identity has named none that counts in this
   * workspace (not yet since the update, or a device of theirs was removed and the key made without it has not come).
   * `here`: this device keeps their identity in its key store, and names it once they confirm it is them; `elsewhere`:
   * the device, or the server, that keeps it does. Meanwhile each device of theirs is sealed to by its own key.
   */
  owed: 'here' | 'elsewhere' | 'server' | null = null;

  /** Whether the person's key was taken here since this was last asked: what is sealed to it opens now. */
  keyTaken(): boolean {
    const taken = this.taken;
    this.taken = false;
    return taken;
  }

  /**
   * This person's own sealing key passed on in this workspace (1039): taken here, where this device has it not and the
   * workspace has it sealed to this device's X-Wing key; then sealed to each device of theirs here that has it sealed
   * to it not yet, and to their backup key's half. A device that has it not waits: for any other device of theirs to
   * have been on since, the two never needing to be on together. Whether any record was made.
   */
  async passPersonKey(): Promise<boolean> {
    if (this.ctx.vouched()) return false;
    const records = await this.ctx.identity.records();
    if (records === this.passedFor) return false;
    const person = await this.person();
    const file = this.file();
    // After a recovery here, the half of the backup key it was made with opens the keys of before this workspace has
    // sealed to it, whenever its records come (personKey.ts, keepBackupHalf).
    const halves = person ? await backupHalvesHere(file) : [];
    if (halves.length) await this.recoverPersonKey(halves);
    const named = person && (await this.ctx.identity.personKeySaid(person.id));
    // Said only of a device that is its person's here already, and not one sealed to by its own key for good.
    const mine = person && !named ? (await this.signingKeyNow()).publicKey.toString('hex') : null;
    this.owed = person && mine && (await this.ctx.identity.personIdOf(mine)) === person.id && !(await this.ctx.identity.sealedByOwn(mine)) && !identityInHand(person) ? (person.inStore ? 'here' : (await this.atServer()) ? 'server' : 'elsewhere') : null;
    if (!person || !named) {
      // No statement counts (any more): nothing is waited for from another device; a key owed is said by `owed`.
      this.waits = false;
      return false;
    }
    let here = await personKeyHere(file);
    if (here?.publicKey.toString('hex') !== named.xwing) {
      const me = (await this.signingKeyNow()).publicKey.toString('hex');
      // A key sealed to by its own (Identity.sealedByOwn) is sealed nothing of the person's: it waits for none.
      if (await this.ctx.identity.sealedByOwn(me)) {
        this.passedFor = records;
        this.waits = false;
        return false;
      }
      const xwing = await xwingKeys(file);
      // One this device made to be named, and named since (personKey.ts, takeOffered); else one sealed to this device,
      // by whichever device's seal opens to the key named.
      let took = await takeOffered(named.xwing, file);
      for (const sealed of took ? [] : await this.ctx.identity.personKeySealed(person.id, me, named.xwing, xwing.publicKey.toString('hex'))) {
        if ((took = await takePersonKey(sealed, xwing, named.xwing, file))) break;
      }
      if (!took) {
        this.passedFor = records;
        this.waits = true;
        return false;
      }
      // The statement with it, where none is kept yet: what this device says of the key from now on.
      if (!(await personKeyNamedHere(person.id, file))) await keepPersonKeyNamed(named, file);
      this.ctx.log('peers: your own key, which opens what is sealed for you, taken from another device of yours (1039)');
      this.taken = true;
      here = await personKeyHere(file);
      if (!here) return false;
    }
    this.waits = false;
    const pair = here;
    const sealed = await this.ctx.identity.passPersonKey(person.id, named.xwing, (to) => sealPersonKey(pair, to));
    if (sealed) this.ctx.log(`peers: your own key sealed to ${sealed} more of your devices here (1039)`);
    else this.passedFor = records;
    return sealed > 0;
  }

  /**
   * After a recovery with no device left (1039): the key this person had, opened with their backup key's X-Wing half
   * (`backups`) from what this workspace has sealed to it, and kept as one of before. Whether any opened.
   */
  async recoverPersonKey(backups: SigningKey[]): Promise<boolean> {
    const person = await this.person();
    if (!person) return false;
    let any = false;
    for (const r of await this.ctx.identity.records()) {
      if (r.kind !== 'person-key-for' || r.person !== person.id || r.subject !== person.id) continue;
      for (const b of backups) any = (b.publicKey.length === XWING_PUBLIC && (await recoverPersonKey(r.sealed!, r.of!, b, this.file()))) || any;
    }
    if (any) this.taken = true;
    return any;
  }

  /** This computer's person's key as last read (from its file, unless given). */
  private personRead: { stamp: string; person: Person | null } | null = null;
  /** What this device last said in this workspace about its signing key and its person (syncPerson). */
  private saidFor: string | null = null;

  /**
   * This computer's person's key, if it keeps one (person.ts): read again when
   * its file changes, so a key made or imported while the host runs is used from
   * its next commit. Tests give theirs (NodeOptions.person).
   */
  async person(): Promise<Person | null> {
    if (this.ctx.person() !== undefined) return this.ctx.person()!;
    // Approved from another computer (0170): its person's identity is not here, nor is this computer's own read.
    if (this.ctx.vouched()) return null;
    const file = this.file();
    let stamp = '';
    try {
      const st = await stat(file);
      stamp = `${st.mtimeMs}:${st.size}`;
      // eslint-disable-next-line kuraa/read-not-absent -- no identity this round: none made over it (createOnly)
    } catch { /* none */ }
    if (this.personRead?.stamp !== stamp) this.personRead = { stamp, person: stamp ? await readPerson(file) : null };
    return this.personRead.person;
  }

  /**
   * A computer that syncs and has no identity is given one (0066: groups, and
   * who may invite and remove, are people's), named as git names whoever runs
   * it, else after the device. Tests that give none (null) have none.
   */
  async ensurePerson(): Promise<void> {
    if (this.ctx.person() !== undefined || this.ctx.vouched() || (await this.person())) return;
    const name = (await this.ctx.git().setting('user.name')) || this.ctx.name();
    let made = false;
    try {
      await createPerson(name, this.file());
      made = true;
      this.ctx.log(`peers: made an identity for whoever runs this, as ${name} (${this.file()})`);
    } catch { /* made meanwhile, by another workspace's host */ }
    this.personRead = null;
    // Said only by the one that made it: nothing else learns of it (the hub's settings store waited on it, 0205).
    if (made) this.ctx.personMade();
  }

  /** Write the workspace's policy down if it has none (Identity.ensureGenesis). */
  async ensureGenesis(fresh: boolean): Promise<void> {
    const me = await this.me();
    if (!me) return;
    try {
      await this.ctx.identity.ensureGenesis(me.id, await this.signingKeyNow(), fresh, { unsealed: this.ctx.unsealed(), sealedRefs: this.ctx.sealedRefs() });
    } catch (e) {
      this.ctx.log(`peers: could not write the workspace's policy down: ${(e as Error).message}`);
    }
  }

  /**
   * The workspace's policy (policy.ts), and who this device is to it: its
   * person; or, on a server (0099: no person), the server's key, where the
   * policy has it as one.
   */
  async policy(): Promise<{ policy: Policy; me: string | null }> {
    const policy = await this.ctx.identity.policy();
    const me = await this.me();
    if (me) return { policy, me: me.id };
    const key = (await this.signingKeyNow()).publicKey.toString('hex');
    return { policy, me: policy.isServer(key) ? key : null };
  }

  /**
   * Whom this computer is for, by their identity: the one it keeps (person), or
   * one on another computer that vouched for its key (0170); null for a server,
   * or a computer with no identity.
   */
  async me(): Promise<{ id: string; name: string } | null> {
    const person = await this.person();
    if (person) return { id: person.id, name: person.name };
    return this.ctx.vouched() ? { id: this.ctx.vouched()!.id, name: this.ctx.vouched()!.name } : null;
  }

  /** This computer's signing key, for its person (person.ts: made on first use, never copied; read each time, as importing an identity replaces it). Tests give theirs. */
  signingKeyNow(): Promise<SigningKey> {
    return this.ctx.signing() ? Promise.resolve(this.ctx.signing()!) : signingKey(signingFile(this.file()));
  }

  /**
   * Your identity's log as this workspace knows it, where it goes on from the one kept here (0454): moved to another
   * device of yours, or recovered on one. Taken in, and whatever this device had of the identity's key let go of
   * (person.ts, adoptLog): it goes on as a device vouched for, its signing key kept by the move or the recovery.
   * Then said again here. Whether it was taken in. Not where a test gives its person.
   */
  async followLog(): Promise<boolean> {
    if (this.ctx.person() !== undefined) return false;
    const person = await this.person();
    if (!person) return false;
    const there = await this.ctx.identity.identityState(person.id);
    // Judged with the log here as one (0702, M4), never by length: one a recovery made beside a move taken here counts.
    if (!there || there.disputed || !newerLog(person.events, there.events, person.id)) return false;
    const adopted = await adoptLog(there.events, this.file());
    if (!adopted) {
      if (await movedWithout(this.file())) this.ctx.log(MOVED_WITHOUT);
      return false;
    }
    this.personRead = null;
    this.ctx.log(adopted.publicKey.equals(person.publicKey)
      ? 'peers: your identity’s log, as another device of yours said it, taken in here'
      : 'peers: your identity is kept on another device of yours now (moved or recovered there): this device let go of its key, and goes on vouched for');
    this.sayAgain();
    await this.syncPerson();
    return true;
  }

  /**
   * This device's vouch by its identity's key now, as this workspace has it (0578: said before this device kept its own,
   * where the key store keeps the identity), kept as its own for every workspace; null where none, or not that case.
   */
  private async ownVouchFound(person: Person, key: KeyPair): Promise<Vouched | null> {
    if (!person.inStore || this.ctx.person() !== undefined) return null;
    const v = await this.ctx.identity.vouchSaid(person.id, person.publicKey.toString('hex'), key.publicKey.toString('hex'), person.name, await this.box());
    if (!v) return null;
    const found: Vouched = { ...v, id: person.id, personKey: person.publicKey.toString('hex'), events: person.events };
    return (await keepOwnVouch(found, this.file())) ? found : null;
  }

  /**
   * Say in this workspace which key this device's commits are signed with (with
   * that key's signature) and, if this computer keeps its person's identity,
   * that the key is theirs and which of their keys they revoked (with their
   * signature), with this device's name: again when any of that changes. Whether anything was said.
   */
  async syncPerson(): Promise<boolean> {
    const key = await this.signingKeyNow();
    const person = await this.person();
    const vouched = person ? undefined : this.ctx.vouched();
    const revoked = this.ctx.revokedFile() ?? revokedFile(this.file());
    let revokedStamp = '';
    try {
      const st = await stat(revoked);
      revokedStamp = `${st.mtimeMs}:${st.size}`;
      // eslint-disable-next-line kuraa/read-not-absent -- only a stamp for saying again
    } catch { /* none */ }
    // The vouch kept beside its person's file, where this device has not their key: given again (0702: its statement,
    // as their identity's holder made it from your settings), it is said again.
    const kept = person && !identityInHand(person) ? await vouchedHere(this.file()) : null;
    // Its X-Wing key as its identity named it (0755): said again where that changes. A device vouched for (a server
    // device, 0781) says the statement it was made with.
    const unnamed = (e: Error) => (this.ctx.log(`peers: this device’s X-Wing key not named: ${e.message}`), null);
    const xwing = person ? await this.xwingNamed(person, key).catch(unnamed) : vouched ? await this.xwingVouched(vouched, key).catch(unnamed) : null;
    // Its person's backup key's X-Wing half (0806), said where it changes.
    const backupXwing = person ? await this.backupXwing(person).catch((e: Error) => (this.ctx.log(`peers: your backup key’s X-Wing half not read: ${e.message}`), null)) : null;
    // Their own sealing key as their identity named it (1039), said where it changes.
    const personKey = person ? await this.personKeyNamed(person).catch((e: Error) => (this.ctx.log(`peers: your own key not named: ${e.message}`), null)) : null;
    // Its name too (0332): renamed, it is said again, so the others call it by the new one.
    // Revocations, each with what this device has seen, are passed on only once it holds the workspace (0806): from a
    // device still joining or copying it, which has seen none of it, their cutoff would void all the key ever did (0708),
    // a recovered identity's old devices' founding and the servers they let in among it. Said again once it does.
    const holds = this.ctx.holdsWorkspace();
    const said = `${holds ? '' : 'arriving\0'}${await this.ctx.identity.deviceName()}\0${key.publicKey.toString('hex')}:${person ? `${person.publicKey.toString('hex')}:${person.name}:${kept?.proof ?? ''}` : vouched ? `${vouched.personKey}:${vouched.name}:${vouched.proof}` : ''}:${xwing?.proof ?? ''}:${backupXwing?.proof ?? ''}:${personKey?.proof ?? ''}:${revokedStamp}`;
    if (said === this.saidFor) return false;
    await this.ctx.identity.signsWith(key);
    // Approved from another computer (0170): its person's word, as that computer signed it, with this key's own.
    if (vouched) {
      await this.ctx.identity.vouchFrom(vouched, key);
      if (xwing) await this.ctx.identity.xwingNamed(xwing);
      // A browser signed out (0454): its present key revoked by its own word, kept by the server device, said here.
      const own = (await revokedKeys(revoked)).filter((r) => r.by === r.key);
      if (own.length && holds) {
        const had = await this.ctx.tipsApart();
        for (const r of own) await this.ctx.identity.revokeKey(vouched.id, r.key, r.key, r.proof, had);
      }
    }
    // An identity recovered on another computer since it was copied here (0066): its key here no
    // longer counts, and vouches for nothing until it is copied here again.
    const there = person && (await this.ctx.identity.identityState(person.id));
    if (person && there && newerLog(person.events, there.events, person.id)) {
      // Moved or recovered on another device of yours (0454): followed (followLog), unless it does not go on from this one.
      if (this.ctx.person() === undefined && !there.disputed && (await adoptLog(there.events, this.file()))) {
        this.personRead = null;
        this.saidFor = null;
        return this.syncPerson();
      }
      this.ctx.log((await movedWithout(this.file())) ? MOVED_WITHOUT : `peers: your identity’s log in this workspace does not go on from the one kept here: sign in on this device again`);
    } else if (person) {
      // Vouched for once, by the identity's key: where this device has not its secret half in hand (0454: beside `pnpm
      // dev`; or pasted when needed), one vouched before stands, and one not yet waits for the device that has it. Where
      // the app's key store keeps it (0578), never read for this: this device's own vouch (person.ts, vouchOwn), made
      // as the identity last signed, or found in this workspace as it signed before. A device your identity's holder
      // vouched for (0454): its word, as the holder signed it.
      const inHand = identityInHand(person);
      const given = inHand ? null : kept ?? (await this.ownVouchFound(person, key));
      if (given) await this.ctx.identity.vouchFrom(given, key);
      else await this.ctx.identity.vouch(person, key, { box: await this.box() }).catch((e: unknown) => {
        if (e instanceof RecoveryKeyUsed) return this.ctx.log(`peers: ${e.message} (0702)`);
        if (!(e instanceof IdentityKeyNeeded)) throw e;
        this.ctx.log('peers: this device’s key is not yet vouched for by your identity, whose key is not kept here');
      });
      if (xwing) await this.ctx.identity.xwingNamed(xwing);
      if (backupXwing) await this.ctx.identity.backupXwingNamed(backupXwing);
      if (personKey) await this.ctx.identity.personKeyNamed(personKey);
      // Each with the commits this device has: what the key signed among them still counts (its cutoff, 0066).
      const had = holds ? await this.ctx.tipsApart() : [];
      // Revocations kept before identities had logs were signed by the identity's first key.
      for (const r of holds ? await revokedKeys(revoked) : []) await this.ctx.identity.revokeKey(person.id, r.by ?? person.events[0]!.key, r.key, r.proof, had, { lost: r.lost === true });
      // Keys no longer theirs since their identity was recovered: revoked here too, for their cutoff. Only with the key in
      // hand: where the key store keeps it (0578), in the recovery itself, never read for this alone.
      for (const k of inHand && holds ? await this.ctx.identity.droppedKeys(person.id) : []) {
        await this.ctx.identity.revokeKey(person.id, person.publicKey.toString('hex'), k, signHex('identity', inHand!, revokeKeyMessage(k)), had);
      }
    }
    this.saidFor = said;
    return true;
  }
}
