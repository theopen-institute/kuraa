// The records of people's keys made here (0066, 0072, 0170, 0174, 0454, 0504, 0550, 0578): the key this device's
// commits are signed with (with its name, and its log in the base), a key held by a server marked, an identity's events
// put on record, a person's vouch for a key (made here, from another computer, or by
// a server device's person's present key), what a key is among their devices, and a key's revocation passed on. What each
// record says, and who takes it, is records.ts's; who is who from them, who.ts's. Part of Identity (identity.ts), which
// it reaches through KeyRecordsContext.
import type { TipsApart } from './tips.js';
import { latestBy, saidLater } from './recordIndex.js';
import { aboutOf, sign, bindingDeviceMessage, bindingMessage, statementMessage, vouchMessage, type MemberRecord, type RecordKind } from './records.js';
import type { Policy } from './policy.js';
import type { SealedSecret } from './policyOps.js';
import { eventHash, type KeyEvent } from './kel.js';
import { identityKeyOf, statementNumber, type Person, type Vouched } from './person.js';
import type { KeyPair } from '../base/keys.js';
import type { WorkspaceIdentity } from './config.js';
import { ownWrapped, person0, sealedByOwn, type Who } from './who.js';
import type { SigningKey } from '../signer.js';
import { readXwingStatement, type XwingStatement } from './xwingNamed.js';
import { readBackupXwing, type BackupXwing } from './backupXwing.js';
import { personKeyFor, type PersonKeyStatement } from './personKey.js';

/** What a record of a key made here carries besides its kind and subject (Identity.decide). */
type Said = { deviceProof?: string; without?: string[]; of?: string; sealed?: string; xwing?: string; held?: true; box?: string; keyName?: string; server?: string; keyNameProof?: string; n?: number; name?: string; proof?: string; keyProof?: string; person?: string; personKey?: string; event?: KeyEvent; signer?: string; heads?: string[]; inSpaces?: string[]; policyHeads?: string[]; lost?: true; writer?: string; device?: string };

/**
 * How a key is named (nameKey, 0550 and 0713) by the identity in hand: a statement anew for a key whose latest names its
 * box key (vouchFor's, numbered past `after`), with the key name and server device inside; the key name's own proof
 * (keyNameMessage) for one from before that names none.
 */
export interface KeyNaming {
  statement(name: string, box: string, after: number): { proof: string; n: number };
  keyNameProof(): string;
}

/** What making the records of people's keys reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface KeyRecordsContext {
  workspace(): Promise<WorkspaceIdentity | null>;
  deviceKey(): Promise<KeyPair>;
  deviceName(): Promise<string>;
  /** Whether this folder is under its device's one key (1040), the same in every workspace of the device's. */
  oneKey(): boolean;
  pin(): Promise<string | null>;
  records(): Promise<MemberRecord[]>;
  policy(): Promise<Policy>;
  decide(kind: RecordKind, subject: string, extra?: Said): Promise<MemberRecord>;
  who(list: MemberRecord[]): Promise<Who>;
  /** The workspace's secret anew, sealed to every device in but `outgoing` (0916: workspaceSecret.ts); null where none goes out. */
  sealedSecret(outgoing: ReadonlySet<string>): Promise<SealedSecret | null>;
  /** A person's backup key's X-Wing half, as the backup key their log names now named it (0806); null where none. */
  backupXwingOf(person: string): Promise<string | null>;
}

/**
 * The identity's log here has a rotation the workspace has another beside, at the same place (0702, H2): a recovery
 * key used again, after it was used once already. Not said; recover with the recovery key saved after that.
 */
export class RecoveryKeyUsed extends Error {
  constructor() {
    super('This recovery key was already used. Use the one you saved after that.');
    this.name = 'RecoveryKeyUsed';
  }
}

export class KeyRecords {
  constructor(private readonly ctx: KeyRecordsContext) {}

  /**
   * Say, in this workspace, that this device's commits are signed with this key: its binding (0713), signed by the key.
   * Again where the key, the device's name or its log changes. Under the device's one key (1040) it names the device, the
   * same in every workspace: what another of its person's devices carries into a workspace it has no copy of (carry).
   */
  async signsWith(key: SigningKey): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const name = await this.ctx.deviceName();
    const latest = latestBy('signs', self, await this.ctx.records());
    if (latest?.subject === key.publicKey.toString('hex') && latest.name === name && (latest.device !== undefined || !this.ctx.oneKey())) return;
    // With this device's name (0072): what the others call it; and its log in the base, as it said (0504).
    await this.bind(self, key, name, latest);
  }

  /**
   * This device bound to `key` (0713): with its name and its log (`writer`; else the one it said), numbered one past the
   * highest of its own held here (`latest`, the highest), and no less than the time now, so a device that lost its records
   * is not outnumbered by its own older bindings; signed by the key for this binding alone.
   */
  private async bind(self: string, key: KeyPair, name: string | undefined, latest: MemberRecord | undefined, writer = latest?.writer): Promise<void> {
    const n = Math.max((latest?.n ?? 0) + 1, Date.now());
    await this.ctx.decide('signs', key.publicKey.toString('hex'), { proof: sign(bindingMessage(self, writer, name, n), key, 'device'), n, ...(name !== undefined ? { name } : {}), ...(writer ? { writer } : {}), ...(this.ctx.oneKey() ? { device: self, deviceProof: sign(bindingDeviceMessage(self, key.publicKey.toString('hex'), n), await this.ctx.deviceKey(), 'device') } : {}) });
  }

  /**
   * Say, in this workspace, what the person's other workspaces on this device have of their devices (1041, step 4): each
   * device's binding to its signing key, as that key signed it (carried as it is, naming the device), the key's
   * statement by their identity, and its X-Wing key as named; their identity's log first. So a device of theirs is in
   * here by its person's statement, before it has a copy of the workspace. And each of their keys revoked there, revoked
   * here (with the commits this device has here: `had`), so a device removed is out of every workspace any device of
   * theirs holds; nothing of a key revoked is carried. Not what is here already, or a later one is. How many were said.
   * `had` null where this device does not hold the workspace yet: no revocation is said then (its cutoff would void all
   * the key ever did here, 0708), and carried once it does.
   */
  async carry(person: string, theirs: MemberRecord[], had: (() => Promise<TipsApart>) | null): Promise<number> {
    if (!(await this.ctx.workspace()) || !theirs.length) return 0;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const list = await this.ctx.records();
    let said = 0;
    const cut = new Set<string>();
    for (const r of theirs) {
      if (r.kind !== 'revoke-key' || r.person !== person) continue;
      cut.add(r.subject);
      if (!had || list.some((x) => x.kind === 'revoke-key' && x.subject === r.subject && x.personKey === r.personKey)) continue;
      await this.revokeKey(person, r.personKey!, r.subject, r.proof!, await had(), { lost: r.lost === true });
      said++;
    }
    // Those revoked here, as they count (who.ts): one that does not, which an admin's device may say, stops nothing.
    for (const [key, c] of (await this.ctx.who(list)).cut) if (c.person === person) cut.add(key);
    await this.publishIdentity(theirs.filter((r) => r.kind === 'key-event' && r.subject === person).map((r) => r.event!));
    for (const r of theirs) {
      if (cut.has(r.subject)) continue;
      if (r.kind === 'signs') {
        // Numbered (0713), and of no log in a base (0504's, which was a workspace's own).
        const device = aboutOf(r);
        if (device === self || r.n === undefined || r.deviceProof === undefined || r.writer !== undefined || (latestBy('signs', device, list)?.n ?? 0) >= r.n) continue;
        await this.ctx.decide('signs', r.subject, { proof: r.proof!, n: r.n, device, deviceProof: r.deviceProof, ...(r.name !== undefined ? { name: r.name } : {}) });
      } else if ((r.kind === 'vouch' || r.kind === 'xwing') && r.person === person && r.n !== undefined) {
        const here = list.filter((x) => x.kind === r.kind && x.person === person && x.personKey === r.personKey && x.subject === r.subject);
        if (here.some((x) => x.proof === r.proof || (x.n ?? 0) >= r.n!)) continue;
        if (r.kind === 'xwing') await this.ctx.decide('xwing', r.subject, { person, personKey: r.personKey!, proof: r.proof!, keyProof: r.keyProof!, xwing: r.xwing!, n: r.n });
        else await this.ctx.decide('vouch', r.subject, { person, personKey: r.personKey!, name: r.name!, proof: r.proof!, keyProof: r.keyProof!, box: r.box, n: r.n, ...(r.keyName !== undefined ? { keyName: r.keyName } : {}), ...(r.server !== undefined ? { server: r.server } : {}) });
      } else continue;
      said++;
    }
    return said;
  }

  /**
   * Put an identity's events on record in this workspace (those not yet), so every device can follow its keys. Never a
   * rotation beside another the workspace has at the same place (0702, H2): two rotations there are a dispute nothing
   * settles, as a recovery key already used and pasted again would make. That rotation, and what follows it, are kept
   * back, and whether any was is said (false: all said, or nothing to say).
   */
  async publishIdentity(events: KeyEvent[]): Promise<boolean> {
    if (!(await this.ctx.workspace())) return false;
    const onRecord = (await this.ctx.records()).filter((r) => r.kind === 'key-event').map((r) => r.event!);
    const have = new Set(onRecord.map(eventHash));
    const rotatedFrom = new Map(onRecord.filter((e) => e.t === 'rot').map((e) => [`${e.id}\0${e.prior}`, eventHash(e)]));
    for (const e of events) {
      const h = eventHash(e);
      if (have.has(h)) continue;
      if (e.t === 'rot' && (rotatedFrom.get(`${e.id}\0${e.prior}`) ?? h) !== h) return true;
      await this.ctx.decide('key-event', e.t === 'icp' ? person0(events) : e.id, { event: e });
    }
    return false;
  }

  /**
   * Say, in this workspace, that a signing key is a person's: with their identity's signature (its key now) and the
   * key's own; its log first. With `box`, the device's box key (0702: its statement as a device, which alone counts from
   * rules 17 on), numbered (0713), past any this workspace has of the identity's for the key, with what the latest of
   * those said the key is among its person's devices.
   */
  async vouch(person: Person, key: KeyPair, o: { held?: boolean; box?: string } = {}): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    if (await this.publishIdentity(person.events)) throw new RecoveryKeyUsed();
    const pk = person.publicKey.toString('hex');
    const k = key.publicKey.toString('hex');
    const box = o.box;
    const held = o.held === true && box === undefined;
    const theirs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.person === person.id && r.personKey === pk && r.subject === k);
    if (theirs.some((r) => r.name === person.name && (r.held === true) === held && r.box === box && (box === undefined || r.n !== undefined))) return;
    // A key held by a server (0174: a server device keeping its person's identity), so marked in what the identity signs.
    const m = vouchMessage(k, person.id, person.name, held, box);
    if (box === undefined) {
      await this.ctx.decide('vouch', k, { person: person.id, personKey: pk, name: person.name, proof: sign(m, identityKeyOf(person), 'identity'), keyProof: sign(m, key, 'device'), ...(held ? { held: true as const } : {}) });
      return;
    }
    const latest = theirs.reduce<MemberRecord | undefined>((a, b) => (!a || saidLater(b, a) ? b : a), undefined);
    const n = statementNumber(Math.max(0, ...theirs.map((r) => r.n ?? 0)));
    const keyName = latest?.keyName;
    const server = keyName !== undefined ? latest?.server : undefined;
    const proof = sign(statementMessage(k, person.id, person.name, box, keyName, server, n), identityKeyOf(person), 'identity');
    await this.ctx.decide('vouch', k, { person: person.id, personKey: pk, name: person.name, proof, keyProof: sign(m, key, 'device'), box, n, ...(keyName !== undefined ? { keyName } : {}), ...(server !== undefined ? { server } : {}) });
  }

  /**
   * A vouch for `key` by a person's identity's key `personKey`, as this workspace has it (not held by a server): its
   * name and signature, the one with `name` first; null where none (0578: a device's own vouch found).
   */
  async vouchSaid(person: string, personKey: string, key: string, name: string, box?: string): Promise<Pick<Vouched, 'name' | 'proof' | 'box' | 'n' | 'keyName' | 'server'> | null> {
    if (!(await this.ctx.workspace())) return null;
    const vs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.person === person && r.personKey === personKey && r.subject === key && !r.held && typeof r.name === 'string' && typeof r.proof === 'string');
    // As a device (0702), naming this device's box key, first.
    const v = vs.find((r) => r.name === name && r.box === box) ?? vs.find((r) => r.box === box) ?? vs.find((r) => r.name === name) ?? vs.at(-1);
    // Numbered (0713): with its number and what it says the key is, which its proof covers.
    return v ? { name: v.name!, proof: v.proof!, ...(v.box !== undefined ? { box: v.box } : {}), ...(v.n !== undefined ? { n: v.n, ...(v.keyName !== undefined ? { keyName: v.keyName } : {}), ...(v.server !== undefined ? { server: v.server } : {}) } : {}) } : null;
  }

  /**
   * Say, in this workspace, that a signing key is a person's whose identity is on
   * another computer, which signed it there (0170: person.ts, vouchFor); with the
   * key's own signature, and the identity's log first.
   */
  async vouchFrom(v: Vouched, key: KeyPair): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    await this.publishIdentity(v.events);
    const k = key.publicKey.toString('hex');
    const held = v.held === true;
    const stated = v.n !== undefined && v.box !== undefined ? { n: v.n, ...(v.keyName !== undefined ? { keyName: v.keyName } : {}), ...(v.server !== undefined ? { server: v.server } : {}) } : {};
    const theirs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.person === v.id && r.personKey === v.personKey && r.subject === k);
    // The same statement (0713: by its proof, which covers its number); and never one older than a statement here (the
    // record store would keep the later anyway).
    if (theirs.some((r) => r.proof === v.proof)) return;
    if (theirs.some((r) => (r.n ?? 0) > (v.n ?? 0))) return;
    // Marked held where the identity said so (0174: a server device approved from the app): the mark is in what it signed. As a
    // device, naming its box key, where it said so (0702), numbered where it is a statement (0713).
    await this.ctx.decide('vouch', k, { person: v.id, personKey: v.personKey, name: v.name, proof: v.proof, keyProof: sign(vouchMessage(k, v.id, v.name, held, v.box), key, 'device'), ...(held ? { held: true as const } : {}), ...(v.box !== undefined ? { box: v.box } : {}), ...stated });
  }

  /**
   * Say, in this workspace, a device's X-Wing key as its identity named it (0755): any of its person's devices may, and
   * any member passes it on. Not where it has it, or a later statement by the same identity key.
   */
  async xwingNamed(s: XwingStatement): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const theirs = (await this.ctx.records()).filter((r) => r.kind === 'xwing' && r.person === s.person && r.personKey === s.personKey && r.subject === s.key);
    if (theirs.some((r) => r.proof === s.proof || (r.n ?? 0) >= s.n)) return;
    await this.ctx.decide('xwing', s.key, { person: s.person, personKey: s.personKey, proof: s.proof, keyProof: s.keyProof, xwing: s.xwing, n: s.n });
  }

  /** Say, in this workspace, a person's backup key's X-Wing half as the backup key named it (0806), once. */
  async backupXwingNamed(s: BackupXwing): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    if ((await this.ctx.records()).some((r) => r.kind === 'backup-xwing' && r.subject === s.person && r.proof === s.proof)) return;
    await this.ctx.decide('backup-xwing', s.person, { box: s.backup, xwing: s.xwing, proof: s.proof });
  }

  /**
   * Say, in this workspace, a person's own sealing key as their identity named it (1041): any device may, and anyone
   * passes it on. Not where it has it, or a later statement by the same identity key.
   */
  async personKeyNamed(s: PersonKeyStatement): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const theirs = (await this.ctx.records()).filter((r) => r.kind === 'person-key' && r.subject === s.person && r.personKey === s.personKey);
    if (theirs.some((r) => r.proof === s.proof || (r.n ?? 0) >= s.n)) return;
    await this.ctx.decide('person-key', s.person, { person: s.person, personKey: s.personKey, proof: s.proof, xwing: s.xwing, n: s.n, ...(s.without ? { without: s.without } : {}) });
  }

  /** A person's own sealing key as this workspace has it named (1041: the statement that counts, who.ts); null where none. */
  async personKeySaid(person: string): Promise<PersonKeyStatement | null> {
    if (!(await this.ctx.workspace())) return null;
    return (await this.ctx.who(await this.ctx.records())).personKeys.get(person) ?? null;
  }

  /** What this workspace has of `person`'s key `xwing` sealed to `to`'s X-Wing key `toXwing` (1041), one from each device that sealed it. */
  async personKeySealed(person: string, to: string, xwing: string, toXwing: string): Promise<string[]> {
    if (!(await this.ctx.workspace())) return [];
    const of = personKeyFor(xwing, toXwing);
    return (await this.ctx.records()).filter((r) => r.kind === 'person-key-for' && r.person === person && r.subject === to && r.of === of).map((r) => r.sealed!);
  }

  /** The keys of `person`'s their identity revoked that the statement this workspace has for them leaves in (who.ts, personKeyOwes). */
  async personKeyOwes(person: string): Promise<{ key: string; proof?: string; by?: string }[]> {
    if (!(await this.ctx.workspace())) return [];
    const list = await this.ctx.records();
    const owed = (await this.ctx.who(list)).personKeyOwes.get(person) ?? [];
    // Each with its identity's word, as a record here has it: what a server keeping the identity is shown (revoked.ts).
    return owed.map((key) => {
      const r = list.find((x) => x.kind === 'revoke-key' && x.subject === key && x.person === person && x.personKey !== key && x.proof);
      return r ? { key, proof: r.proof!, by: r.personKey! } : { key };
    });
  }

  /**
   * A person's own sealing key (`xwing`, the one this workspace has named for them) sealed, by a device of theirs that
   * has it (`seal`), to each device of theirs here that this workspace has it sealed to not yet (1041): to the X-Wing key
   * their identity named for it, and to their backup key's X-Wing half. Never to a key their identity's statement says
   * runs on a server (decision 3: a server's device is sealed to by its own keys). How many were sealed.
   */
  async passPersonKey(person: string, xwing: string, seal: (to: string) => string): Promise<number> {
    if (!(await this.ctx.workspace())) return 0;
    const list = await this.ctx.records();
    const w = await this.ctx.who(list);
    const named = w.personKeys.get(person);
    if (named?.xwing !== xwing) return 0;
    // One for each key and recipient (`of`): a key of before stays sealed to the backup key's half beside the one now,
    // for a recovery with no device left to open. Counted only where a device now theirs, and no server's, made it:
    // one from a device since removed may hold anything.
    const theirs = (r: MemberRecord) => { const k = w.signsWith.get(r.by); return !!k && w.personOf.get(k)?.key === person && !sealedByOwn(w, k); };
    const had = new Set(list.filter((r) => r.kind === 'person-key-for' && r.person === person && theirs(r)).map((r) => `${r.subject}\0${r.of}`));
    const to: [string, string][] = [];
    for (const [key, p] of w.personOf) {
      const x = w.xwings.get(key);
      // Never to a key the statement is made without, whatever the records here say of it yet (its revocation may come later).
      if (p.key === person && x && !sealedByOwn(w, key) && !named.without?.includes(key)) to.push([key, x]);
    }
    const backup = await this.ctx.backupXwingOf(person);
    if (backup) to.push([person, backup]);
    let sealed = 0;
    for (const [subject, toXwing] of to) {
      const of = personKeyFor(xwing, toXwing);
      if (had.has(`${subject}\0${of}`)) continue;
      await this.ctx.decide('person-key-for', subject, { person, of, sealed: seal(toXwing), n: Date.now() });
      sealed++;
    }
    return sealed;
  }

  /** What this workspace has of `person`'s backup key `backup` naming its X-Wing half (0806); null where none. */
  async backupXwingSaid(person: string, backup: string): Promise<BackupXwing | null> {
    if (!(await this.ctx.workspace())) return null;
    const r = (await this.ctx.records()).find((x) => x.kind === 'backup-xwing' && x.subject === person && x.box === backup);
    return r ? readBackupXwing({ person, backup, xwing: r.xwing, proof: r.proof }) : null;
  }

  /** The latest statement this workspace has naming `xwing` for `key` (0755), by any identity key; null where none. */
  async xwingSaid(key: string, xwing: string): Promise<XwingStatement | null> {
    if (!(await this.ctx.workspace())) return null;
    let best: XwingStatement | null = null;
    for (const r of await this.ctx.records()) {
      if (r.kind !== 'xwing' || r.subject !== key || r.xwing !== xwing || (best && best.personKey === r.personKey && best.n >= r.n!)) continue;
      best = readXwingStatement({ key, person: r.person, personKey: r.personKey, xwing, keyProof: r.keyProof, proof: r.proof, n: r.n }) ?? best;
    }
    return best;
  }

  /**
   * Pass on a person's revocation of one of their signing keys (signed by
   * `personKey`, one of their identity's keys), in this workspace, with the
   * commits this device has (`had`; the spaces' said apart, 1000 A1): what the key signed among them still
   * counts, and nothing else it signs (its cutoff, 0066).
   *
   * Once by the person's devices; by an admin's device (`admin`, 0708: where the person has none in) only where none
   * passed it on yet. A device of the person's says it even where an admin's did: its heads are the person's word.
   *
   * The revocation carries the workspace's secret anew (0916), sealed to every device in but those signing with the key,
   * where another device signs with it (0433: one removed that may be in someone else's hands) and this device does not
   * (its own key rotated: the others would go on finding it by the new one), unless `secret` is false (0433: a device
   * retired, which may come back by signing in again).
   */
  async revokeKey(person: string, personKey: string, key: string, proof: string, had: string[] | TipsApart = [], o: { lost?: boolean; admin?: boolean; secret?: boolean } = {}): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const list = await this.ctx.records();
    const said = list.filter((r) => r.kind === 'revoke-key' && r.person === person && r.subject === key && r.personKey === personKey && (r.lost === true || !o.lost));
    if (said.length && o.admin) return;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const w = await this.ctx.who(list);
    if (said.some((r) => r.by === self || ownWrapped(r, w))) return;
    const signing = [...w.signsWith].filter(([, k]) => k === key).map(([d]) => d);
    const secret = o.secret !== false && signing.length && !signing.includes(self) ? await this.ctx.sealedSecret(new Set(signing)) : null;
    // With the policy as this device has it: what the key signed of it still counts, and nothing after (0072). Lost or
    // stolen (0454): said in it, for every device here to close the links it may hold.
    const sorted = (list: string[]) => [...new Set(list)].sort();
    const heads = Array.isArray(had) ? { heads: sorted(had) } : { heads: sorted(had.cutoff), inSpaces: sorted(had.inSpaces) };
    await this.ctx.decide('revoke-key', key, { person, personKey, proof, ...heads, policyHeads: (await this.ctx.policy()).heads, ...(o.lost ? { lost: true as const } : {}), ...(secret ? { secret } : {}) });
  }

  /**
   * Say what one of a person's keys is among their devices (0550: a browser approved before its name was signed), by
   * their identity's word, signed by `naming` (`personKey` in hand): where the latest vouch for it names its box key, a
   * statement anew with the key name and server device inside (0713), numbered past it, the key's own word carried over (it
   * signed 0702's text, which naming does not change); where it names none, that vouch said again with the key name's
   * own proof, as before. Whether it was said: not where no vouch by that key of the identity is here (nor one held by
   * a server), or one says so already.
   */
  async nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<boolean> {
    if (!(await this.ctx.workspace())) return false;
    const vs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.subject === key && r.person === person && r.personKey === personKey && !r.held);
    const v = vs.reduce<MemberRecord | null>((a, b) => (!a || saidLater(b, a) ? b : a), null);
    if (!v || (v.keyName === name && (v.server ?? null) === server)) return false;
    if (v.box !== undefined) {
      const s = naming.statement(v.name!, v.box, v.n ?? 0);
      await this.ctx.decide('vouch', key, { person, personKey, name: v.name!, proof: s.proof, keyProof: v.keyProof!, box: v.box, n: s.n, keyName: name, ...(server ? { server } : {}) });
      return true;
    }
    await this.ctx.decide('vouch', key, { person, personKey, name: v.name!, proof: v.proof!, keyProof: v.keyProof!, keyName: name, ...(server ? { server } : {}), keyNameProof: naming.keyNameProof() });
    return true;
  }
}
