// Invite links (0028, 0050, 0066, 0121): what one carries, written as the `kuraa-invite:` code people pass on and
// read back, and the checks any device makes of one (signed by the device it names, not expired, not revoked; its
// holder's proof by the link's own key). Every device reads and signs a link alike: nothing here changes what a link
// says, or how. Which links a device made, revoked or used, and letting someone in by one, are Identity's
// (identity.ts).
import { signedList, signedText } from '@kuraa-writer/kernel/signed';
import { hashing } from '../crypto.js';
import crypto from 'hypercore-crypto';
import { linkHolderMessage, linkProofMessage, type JoinRole } from './policyOps.js';
import type { Member } from './config.js';
import { isHexKey, isSignature } from './shapes.js';
import { signHex, type SigningKey } from '../signer.js';

const hex = /^[0-9a-f]+$/;

/** An invite link as the device that made it keeps it. */
export interface IssuedLink {
  id: string;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: it lets one device in. */
  once: boolean;
  created: number;
  /** The group its grant lets its holder into; and whether that grant counts only for whom a device lets in (policy.ts, admit). */
  group?: string;
  /** For a server (0099): unlinked when the owner takes a server out, so none comes back by a link left over. */
  server?: boolean;
  admitted?: boolean;
  /** Of a key of its own (0121): only its holder joins by it. */
  bound?: boolean;
  /**
   * Whose place its holder is given as their join counts (0738): someone here who lost their identity, invited back as
   * a new one. Kept on this device alone, never in the link; let go of once given (or no longer theirs to give).
   */
  place?: string;
}

/**
 * What an invite link carries: the workspace (its id; not its secret, which the
 * device that lets the holder in gives it), the topic to find the members by,
 * the device that made it, and its signature. A link made before 0050, the
 * secret in place of a topic, is refused as too old (0754).
 */
export interface InviteLink {
  workspace: { id: string; forkedFrom: string | null };
  /** The topic the members announce while the link lets people in, hex. */
  topic: string;
  /**
   * Ways in besides the DHT (0053): relays named, and servers that take TCP
   * (`key@host:port`). Not signed: a link changed to name others gets its holder
   * nowhere, as every connection proves the key it reaches.
   */
  hints?: LinkHints;
  issuer: Member;
  /** The devices the issuer came into the workspace through, back to the first (Identity.cameInThrough). */
  through: string[];
  id: string;
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  /** The issuer's signature over the workspace id, link id, expiry, whether it is for one person, issuer key and the devices it came in through, hex. */
  signature: string;
  /** Where the workspace has a policy (0066): the group the holder is put in, and as what, signed by an admin of it. */
  grant?: LinkGrant;
  /** The commit its maker's branch was at (0099), signed with the rest: what a device let in by a server takes as is. */
  tip?: string;
  /**
   * The secret half of the link's own key (0121), hex: whoever holds the link
   * proves it with it (linkProofFor), never showing it. Not signed (the grant
   * names the public half); not in a link shown to another device (withoutSecret).
   */
  linkSecret?: string;
  /** The hash of the workspace's secret as its maker had it (0121), signed: a server's word on the secret, checked. */
  secretHash?: string;
  /**
   * In place of the link's key's secret half (0698): its word for one signing key alone, as a server that holds a link
   * gives it to a device of someone it lets in by it. Only that key can join by it; the link's secret stays where it is.
   */
  bound?: { signer: string; proof: string };
  /**
   * How the workspace is read (0073, step 5), said before anyone joins by it: sealed, by each space's readers only, or
   * with the owner reading everything by its rule; none, not sealed (the owner, and its servers, read everything: 0110).
   * Not signed, as the issuer's name is not: once in, the workspace's own policy says how it is read.
   */
  reading?: 'readers' | 'owner';
  /**
   * In a sealed workspace (0757), the seed of an X-Wing key its maker sealed the workspace's own history's key to (a
   * lockbox carriers keep, so the holder reads it whoever is online), hex. Not signed; never in a link shown to another
   * device or held by a server (withoutSecret, boundTo), as the link's secret half is not.
   */
  historyKey?: string;
}

/** What an invite link lets its holder be (0066): signed (boundGrantMessage) by an admin's signing key. */
export interface LinkGrant {
  group: string;
  /** As what (0099: or as a server). */
  role: JoinRole;
  /** The workspace's genesis (its pin); null in one from before. */
  genesis: string | null;
  /** The signing key that signed it. */
  granter: string;
  signature: string;
  /** The link's own key (0121), its public half, signed in the grant (boundGrantMessage). */
  linkKey?: string;
}

function encodeGrant(g: LinkGrant | undefined): string {
  return g ? `g:${g.group},${g.role},${g.genesis ?? '-'},${g.granter},${g.signature}${g.linkKey ? `,${g.linkKey}` : ''}` : '';
}

function decodeGrant(s: string | undefined): LinkGrant | undefined {
  const m = s ? /^g:([a-z0-9][a-z0-9-]{0,39}),(admin|member|server),([0-9a-f]{64}|-),([0-9a-f]{64}),([0-9a-f]{128})(?:,([0-9a-f]{64}))?$/.exec(s) : null;
  return m ? { group: m[1]!, role: m[2] as JoinRole, genesis: m[3] === '-' ? null : m[3]!, granter: m[4]!, signature: m[5]!, ...(m[6] ? { linkKey: m[6] } : {}) } : undefined;
}

/** The hash of a workspace's secret, as a link carries it (0121). */
export const secretHashOf = (secret: string) => hashing('sha256').update(signedText('kuraa-secret', secret)).digest('hex');

/**
 * A link bound to one signing key (0698): its key's secret half taken out, and its word for that key alone put in. Null
 * where the link has no key of its own, or not its secret half, to give its word with.
 */
export function boundTo(code: string, signer: string): string | null {
  const l = decodeLink(code);
  if (!isHexKey(signer)) return null;
  const proof = linkProofFor(l, signer);
  if (!proof || !l.linkSecret) return null;
  const { linkSecret: _, historyKey: __, ...rest } = l;
  void _;
  void __;
  return encodeLink({ ...rest, bound: { signer, proof } });
}

/** A link as shown to another device (0121): without the secret half of its key, which only its holder keeps. */
export function withoutSecret(code: string): string {
  const l = decodeLink(code);
  if (!l.linkSecret && !l.historyKey) return code;
  const rest = { ...l };
  delete rest.linkSecret;
  // Nor the key to the workspace's own history (0757), which only its holder opens with.
  delete rest.historyKey;
  return encodeLink(rest);
}

/** A link given the seed of the key its maker sealed the workspace's own history's key to (0757): its holder's alone. */
export function withHistoryKey(code: string, seed: string): string {
  return encodeLink({ ...decodeLink(code), historyKey: seed });
}

/**
 * The link's key's word (0121) that a signing key is its holder's; null where the link carries no key of its own. A link
 * bound to one signing key (0698) gives the word it carries, for that key alone.
 */
export function linkProofFor(l: InviteLink, signer: string): string | null {
  if (!l.linkSecret && l.bound && l.grant?.linkKey) return l.bound.signer === signer ? l.bound.proof : null;
  if (!l.linkSecret || !l.grant?.linkKey) return null;
  const secret = Buffer.from(l.linkSecret, 'hex');
  if (secret.length !== 64 || secret.subarray(32).toString('hex') !== l.grant.linkKey) return null;
  return signHex('device', { publicKey: secret.subarray(32), secretKey: secret }, linkProofMessage(l.workspace.id, l.id, signer));
}

/** Whether a device showing a link holds it (0121): its key signed the device's signing key. Links without a key: yes. */
export function linkProven(l: InviteLink, signer: unknown, proof: unknown): boolean {
  if (!l.grant?.linkKey) return true;
  if (!isHexKey(signer) || !isSignature(proof)) return false;
  return crypto.verify(linkProofMessage(l.workspace.id, l.id, signer), Buffer.from(proof, 'hex'), Buffer.from(l.grant.linkKey, 'hex'));
}

/** The signing key's word (0654) that the link is shown from `device` (this device's key), for a hello: null where the link has no key. */
export function holderProofFor(l: InviteLink, signing: SigningKey, device: string): string | null {
  if (!l.grant?.linkKey) return null;
  return signHex('device', signing, linkHolderMessage(l.workspace.id, l.id, signing.publicKey.toString('hex'), device));
}

/**
 * Whether the device on a connection (`device`, the key the connection proved) is the one its signing key joins from
 * (0654): that key's word for it. Links without a key: yes, as linkProven.
 */
export function holderProven(l: InviteLink, signer: unknown, device: string, proof: unknown): boolean {
  if (!l.grant?.linkKey) return true;
  if (!isHexKey(signer) || !isHexKey(device) || !isSignature(proof)) return false;
  return crypto.verify(linkHolderMessage(l.workspace.id, l.id, signer, device), Buffer.from(proof, 'hex'), Buffer.from(signer, 'hex'));
}

/** Ways into a workspace besides the DHT, as an invite link carries them. */
export interface LinkHints { relays: string[]; tcp: string[] }

const HINT_TCP = /^[0-9a-f]{64}@[^\s,;|]{3,300}$/;

function encodeHints(h: LinkHints | undefined): string {
  if (!h || (!h.relays.length && !h.tcp.length)) return '';
  return `r:${h.relays.join(',')};t:${h.tcp.join(',')}`;
}

function decodeHints(s: string | undefined): LinkHints | undefined {
  if (!s) return undefined;
  const m = /^r:([^;]*);t:(.*)$/.exec(s);
  if (!m) return undefined;
  return { relays: m[1]!.split(',').filter((k) => isHexKey(k)).slice(0, 8), tcp: m[2]!.split(',').filter((a) => HINT_TCP.test(a)).slice(0, 8) };
}

/** What a link's maker signs: all it says. */
export const linkMessage = (workspace: string, id: string, expires: number, once: boolean, issuer: string, through: string[], topic: string, tip?: string, linkKey?: string, secretHash?: string, forkedFrom?: string | null) =>
  Buffer.from(signedText('kuraa-invite', workspace, id, expires, once ? 'once' : 'anyone', issuer, signedList(through), topic, ...(tip ? [`tip:${tip}`] : []), ...(linkKey ? [`key:${linkKey}`] : []), ...(secretHash ? [`secret:${secretHash}`] : []),
    // The workspace it was forked from (0665): the device joining takes it as its own, and fetches from that one's devices.
    ...(forkedFrom ? [`fork:${forkedFrom}`] : [])));

/**
 * The name of a link's maker, as a field of the link (0361): its fields are joined by `|`, so a `|` in it (and the `%`
 * that says so) is written as `%7C` (`%25`). It is not signed, only shown.
 */
const nameField = (name: string) => name.replace(/%/g, '%25').replace(/\|/g, '%7C');
const nameOfField = (field: string) => field.replace(/%7C/gi, '|').replace(/%25/g, '%');

export function encodeLink(l: InviteLink): string {
  // The second field: the topic, as `t:<topic>`.
  const where = `t:${l.topic}`;
  const hints = encodeHints(l.hints);
  const grant = encodeGrant(l.grant);
  // Hints, then the grant, then the tip (0099), the link's key's secret half and the secret's hash (0121), each where
  // there is one (empty fields before one that is).
  const tail = [hints, grant, l.tip ? `p:${l.tip}` : '', l.linkSecret ? `k:${l.linkSecret}` : '', l.secretHash ? `h:${l.secretHash}` : '', l.bound ? `b:${l.bound.signer}.${l.bound.proof}` : '', l.reading ? `s:${l.reading === 'owner' ? 'o' : 'r'}` : '', l.historyKey ? `e:${l.historyKey}` : ''];
  while (tail.length && !tail.at(-1)) tail.pop();
  const payload = [l.workspace.id, where, l.workspace.forkedFrom ?? '', l.issuer.key, nameField(l.issuer.name), l.id, String(l.expires), l.once ? '1' : '0', l.signature, l.through.join(','), ...tail].join('|');
  return `kuraa-invite:${Buffer.from(payload, 'utf8').toString('base64url')}`;
}

/** Said of a link from before 0050, which a Kuraa of now joins by no more. */
export const TOO_OLD = 'This invite link was made by a much older Kuraa: ask for a new one';

export function decodeLink(code: string): InviteLink {
  const m = /^kuraa-invite:([A-Za-z0-9_-]+)$/.exec(code.trim());
  if (!m) throw new Error('Not an invite link (it starts with kuraa-invite:)');
  const [id, where, forkedFrom, key, name, linkId, expires, once, signature, throughField, hintsField, grantField, tipField, keyField, hashField, boundField, readingField, historyField] = Buffer.from(m[1]!, 'base64url').toString('utf8').split('|');
  const through = throughField ? throughField.split(',') : [];
  // One made before 0050 carries the workspace's secret in place of a topic (0754: no longer read).
  if (where && /^[0-9a-f]{64}$/.test(where)) throw new Error(TOO_OLD);
  const topic = where?.slice(2) ?? '';
  if (!id || !where || !key || !name || !linkId || !signature || throughField === undefined || !hex.test(id) || !isHexKey(topic) || !hex.test(key) || !/^[0-9a-f]{16}$/.test(linkId) || !/^\d+$/.test(expires ?? '') || (once !== '0' && once !== '1') || !hex.test(signature)
    || through.some((k) => !isHexKey(k))) {
    throw new Error('This invite link is damaged');
  }
  const hints = decodeHints(hintsField);
  const grant = decodeGrant(grantField);
  if (grantField && !grant) throw new Error('This invite link is damaged');
  const tip = tipField && /^p:[0-9a-f]{40,64}$/.test(tipField) ? tipField.slice(2) : undefined;
  if (tipField && !tip) throw new Error('This invite link is damaged');
  const linkSecret = keyField && /^k:[0-9a-f]{128}$/.test(keyField) ? keyField.slice(2) : undefined;
  if (keyField && !linkSecret) throw new Error('This invite link is damaged');
  const secretHash = hashField && /^h:[0-9a-f]{64}$/.test(hashField) ? hashField.slice(2) : undefined;
  if (hashField && !secretHash) throw new Error('This invite link is damaged');
  const b = boundField ? /^b:([0-9a-f]{64})\.([0-9a-f]{128})$/.exec(boundField) : null;
  if (boundField && !b) throw new Error('This invite link is damaged');
  const historyKey = historyField && /^e:[0-9a-f]{64}$/.test(historyField) ? historyField.slice(2) : undefined;
  if (historyField && !historyKey) throw new Error('This invite link is damaged');
  return {
    workspace: { id, forkedFrom: forkedFrom || null }, topic, issuer: { key, name: nameOfField(name) }, through, id: linkId, expires: Number(expires), once: once === '1', signature,
    ...(hints ? { hints } : {}), ...(grant ? { grant } : {}), ...(tip ? { tip } : {}), ...(linkSecret ? { linkSecret } : {}), ...(secretHash ? { secretHash } : {}),
    ...(b ? { bound: { signer: b[1]!, proof: b[2]! } } : {}),
    // Said, not checked: one it does not know is left unsaid.
    ...(readingField === 's:o' ? { reading: 'owner' as const } : readingField === 's:r' ? { reading: 'readers' as const } : {}),
    ...(historyKey ? { historyKey } : {}),
  };
}

/**
 * Why a link does not let a device join this workspace, or null if it does:
 * it is for this workspace, made by a member (any member's counts: 0038),
 * signed by it, not expired, and neither revoked nor used.
 */
export function checkLink(l: InviteLink, o: { workspace: string; members: string[]; revoked: string[]; now?: number }): string | null {
  if (l.workspace.id !== o.workspace) return 'the link is for another workspace';
  if (!o.members.includes(l.issuer.key)) return 'the link was made by a device that is not in the workspace';
  if (!linkSigned(l)) return 'the link is not signed by the device it names';
  if (l.expires !== 0 && l.expires < (o.now ?? Date.now())) return 'the link has expired';
  if (o.revoked.includes(l.id)) return l.once ? 'the link was used, or revoked' : 'the link was revoked';
  return null;
}

/** Whether a link is as the device it names made it: its signature over all it says but the workspace's secret. */
export function linkSigned(l: InviteLink): boolean {
  return crypto.verify(linkMessage(l.workspace.id, l.id, l.expires, l.once, l.issuer.key, l.through, l.topic, l.tip, l.grant?.linkKey, l.secretHash, l.workspace.forkedFrom), Buffer.from(l.signature, 'hex'), Buffer.from(l.issuer.key, 'hex'));
}
