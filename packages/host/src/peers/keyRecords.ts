// The records of people's keys made here (0066, 0072, 0170, 0174, 0454, 0504, 0550, 0578): the key this device's
// commits are signed with (with its name, and its log in the base), a key held by a server marked, an identity's events
// put on record and each change in them witnessed, a person's vouch for a key (made here, from another computer, or by
// a seat's person's present key), what a key is among their devices, and a key's revocation passed on. What each
// record says, and who takes it, is records.ts's; who is who from them, who.ts's. Part of Identity (identity.ts), which
// it reaches through KeyRecordsContext.
import { latestBy } from './recordIndex.js';
import { sign, heldMessage, signsMessage, vouchMessage, witnessMessage, type MemberRecord, type RecordKind } from './records.js';
import type { Policy } from './policy.js';
import { eventHash, type KeyEvent } from './kel.js';
import { identityKeyOf, type Person, type Vouched } from './person.js';
import type { PresentVouch } from './present.js';
import type { KeyPair } from '../keys.js';
import type { WorkspaceIdentity } from './config.js';
import { person0 } from './who.js';

/** What a record of a key made here carries besides its kind and subject (Identity.decide). */
type Said = { held?: true; keyName?: string; seat?: string; keyNameProof?: string; name?: string; proof?: string; keyProof?: string; person?: string; personKey?: string; event?: KeyEvent; signer?: string; heads?: string[]; policyHeads?: string[]; lost?: true; writer?: string };

/** What making the records of people's keys reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface KeyRecordsContext {
  workspace(): Promise<WorkspaceIdentity | null>;
  deviceKey(): Promise<KeyPair>;
  deviceName(): Promise<string>;
  pin(): Promise<string | null>;
  records(): Promise<MemberRecord[]>;
  policy(): Promise<Policy>;
  decide(kind: RecordKind, subject: string, extra?: Said): Promise<MemberRecord>;
}

/**
 * The identity's log here has a rotation the workspace has another beside, at the same place (0702, H2): a recovery
 * key used again, after it was used once already. Not said; recover with the recovery key saved after that.
 */
export class RecoveryKeyUsed extends Error {
  constructor() {
    super('This recovery key was used before, and your identity was recovered with it then: recover it with the recovery key saved after that');
    this.name = 'RecoveryKeyUsed';
  }
}

export class KeyRecords {
  constructor(private readonly ctx: KeyRecordsContext) {}

  /**
   * Say, in this workspace, that this device's signing key is held by a server (0174: a seat, 0170), with the
   * policy operations it has now: what it signed among them still counts, and nothing it signs after changes the
   * workspace. Once: a key's later word could only narrow what it allowed.
   */
  async markHeld(key: KeyPair): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const k = key.publicKey.toString('hex');
    if ((await this.ctx.records()).some((r) => r.kind === 'held' && r.subject === k)) return;
    const heads = (await this.ctx.pin()) ? (await this.ctx.policy()).heads : [];
    await this.ctx.decide('held', k, { keyProof: sign(heldMessage(k), key), policyHeads: heads });
  }

  /** Say, in this workspace, that this device's commits are signed with this key (with its signature). */
  async signsWith(key: KeyPair): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const hex = key.publicKey.toString('hex');
    const name = await this.ctx.deviceName();
    const latest = latestBy('signs', self, await this.ctx.records());
    if (latest?.subject === hex && latest.name === name) return;
    // With this device's name (0072): what the others call it; and its log in the base, as it said (0504).
    await this.ctx.decide('signs', hex, { proof: sign(signsMessage(self), key), name, ...(latest?.writer ? { writer: latest.writer } : {}) });
  }

  /**
   * Say this device's log in the workspace's base (0504): its `signs` again, naming it, so that it writes there once it
   * is in. Nothing where it already says so, or where this device signs with no key yet.
   */
  async nameWriter(writer: string): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const latest = latestBy('signs', self, await this.ctx.records());
    if (!latest || latest.writer === writer) return;
    await this.ctx.decide('signs', latest.subject, { proof: latest.proof!, ...(latest.name !== undefined ? { name: latest.name } : {}), writer });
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
   * Witness, with this device's signing key, each change in a person's log as this device has it (0454; 0453, H2): what
   * it made itself, or took first. Where two changes meet at one place, the one more of the person's devices witnessed
   * is theirs (who.ts, witnessSettle); none said twice.
   */
  async witness(person: string, events: KeyEvent[], key: KeyPair): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const signer = key.publicKey.toString('hex');
    const said = new Set((await this.ctx.records()).filter((r) => r.kind === 'witness' && r.signer === signer).map((r) => r.subject));
    for (const e of events) {
      if (e.t === 'icp') continue;
      const hash = eventHash(e);
      if (said.has(hash)) continue;
      await this.ctx.decide('witness', hash, { person, signer, proof: sign(witnessMessage(person, hash), key) });
    }
  }

  /** Say, in this workspace, that a signing key is a person's: with their identity's signature (its key now) and the key's own; its log first. */
  async vouch(person: Person, key: KeyPair, o: { held?: boolean } = {}): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    if (await this.publishIdentity(person.events)) throw new RecoveryKeyUsed();
    const pk = person.publicKey.toString('hex');
    const k = key.publicKey.toString('hex');
    const held = o.held === true;
    if ((await this.ctx.records()).some((r) => r.kind === 'vouch' && r.person === person.id && r.personKey === pk && r.subject === k && r.name === person.name && (r.held === true) === held)) return;
    // A key held by a server (0174: a seat keeping its person's identity), so marked in what the identity signs.
    const m = vouchMessage(k, person.id, person.name, held);
    await this.ctx.decide('vouch', k, { person: person.id, personKey: pk, name: person.name, proof: sign(m, identityKeyOf(person)), keyProof: sign(m, key), ...(held ? { held: true as const } : {}) });
  }

  /**
   * A vouch for `key` by a person's identity's key `personKey`, as this workspace has it (not held by a server): its
   * name and signature, the one with `name` first; null where none (0578: a device's own vouch found).
   */
  async vouchSaid(person: string, personKey: string, key: string, name: string): Promise<{ name: string; proof: string } | null> {
    if (!(await this.ctx.workspace())) return null;
    const vs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.person === person && r.personKey === personKey && r.subject === key && !r.held && typeof r.name === 'string' && typeof r.proof === 'string');
    const v = vs.find((r) => r.name === name) ?? vs.at(-1);
    return v ? { name: v.name!, proof: v.proof! } : null;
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
    if ((await this.ctx.records()).some((r) => r.kind === 'vouch' && r.person === v.id && r.personKey === v.personKey && r.subject === k && r.name === v.name && (r.held === true) === held)) return;
    // Marked held where the identity said so (0174: a seat approved from the app): the mark is in what it signed.
    await this.ctx.decide('vouch', k, { person: v.id, personKey: v.personKey, name: v.name, proof: v.proof, keyProof: sign(vouchMessage(k, v.id, v.name, held), key), ...(held ? { held: true as const } : {}) });
  }

  /**
   * Pass on a person's revocation of one of their signing keys (signed by
   * `personKey`, one of their identity's keys), in this workspace, with the
   * commits this device has (`heads`): what the key signed among them still
   * counts, and nothing else it signs (its cutoff, 0066).
   */
  async revokeKey(person: string, personKey: string, key: string, proof: string, heads: string[] = [], o: { lost?: boolean } = {}): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    if ((await this.ctx.records()).some((r) => r.kind === 'revoke-key' && r.person === person && r.subject === key && r.personKey === personKey && (r.lost === true || !o.lost))) return;
    // With the policy as this device has it: what the key signed of it still counts, and nothing after (0072). Lost or
    // stolen (0454): said in it, for every device here to make the secret anew.
    await this.ctx.decide('revoke-key', key, { person, personKey, proof, heads: [...new Set(heads)].sort(), policyHeads: (await this.ctx.policy()).heads, ...(o.lost ? { lost: true as const } : {}) });
  }

  /** Say in this workspace that a present key is its person's (0174, step 2): their identity's word and the key's own, given. */
  async passVouch(v: PresentVouch): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    // Said already; and said with what it is (0550), where this one says nothing of it, so as not to unsay it.
    const named = (r: MemberRecord) => (v.keyName === undefined || (r.keyName === v.keyName && r.seat === v.seat));
    if ((await this.ctx.records()).some((r) => r.kind === 'vouch' && r.subject === v.key && r.person === v.person && r.personKey === v.personKey && r.name === v.name && !r.held && named(r))) return;
    const keyName = v.keyName !== undefined && v.keyNameProof ? { keyName: v.keyName, ...(v.seat ? { seat: v.seat } : {}), keyNameProof: v.keyNameProof } : {};
    await this.ctx.decide('vouch', v.key, { person: v.person, personKey: v.personKey, name: v.name, proof: v.proof, keyProof: v.keyProof, ...keyName });
  }

  /**
   * Say what one of a person's keys is among their devices (0550: a browser approved before its name was signed), by
   * their identity's word (`proof`, keyNameMessage, by `personKey`): the vouch for it said again with it, as it was
   * signed. Whether it was said: not where no vouch by that key of the identity is here (nor one held by a server), or
   * one says so already.
   */
  async nameKey(person: string, personKey: string, key: string, name: string, seat: string | null, proof: string): Promise<boolean> {
    if (!(await this.ctx.workspace())) return false;
    const vs = (await this.ctx.records()).filter((r) => r.kind === 'vouch' && r.subject === key && r.person === person && r.personKey === personKey && !r.held);
    const v = vs.reduce<MemberRecord | null>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a), null);
    if (!v || (v.keyName === name && (v.seat ?? null) === seat)) return false;
    await this.ctx.decide('vouch', key, { person, personKey, name: v.name!, proof: v.proof!, keyProof: v.keyProof!, keyName: name, ...(seat ? { seat } : {}), keyNameProof: proof });
    return true;
  }
}
