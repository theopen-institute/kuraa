// Invite links: signed by the device that made them, checked by any member; written compactly (0761).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkLink, decodeLink, encodeLink, linkMessage, linkSigned, TOO_OLD, withoutSecret, type InviteLink } from '../src/peers/invite.js';

const issuer = crypto.keyPair();
const ws = { id: 'ab'.repeat(16), secret: 'cd'.repeat(32), forkedFrom: null };

function make(expires: number, o: { key?: typeof issuer; once?: boolean } = {}): InviteLink {
  const key = o.key ?? issuer;
  const once = o.once ?? false;
  const id = '0123456789abcdef';
  const topic = 'ef'.repeat(32);
  const message = Buffer.from(`kuraa-invite\0${ws.id}\0${id}\0${expires}\0${once ? 'once' : 'anyone'}\0${key.publicKey.toString('hex')}\0\0${topic}`);
  return { workspace: { id: ws.id, forkedFrom: null }, topic, issuer: { key: key.publicKey.toString('hex'), name: 'desk' }, id, expires, once, signature: crypto.sign(message, key.secretKey).toString('hex') };
}

/** A link with everything a link may say: hints, a grant with a key of its own, its secret, the tip, the secret's hash. */
function full(): InviteLink {
  const linkKey = crypto.keyPair();
  const id = '0123456789abcdef';
  const topic = 'ef'.repeat(32);
  const tip = '12'.repeat(20);
  const secretHash = '34'.repeat(32);
  const forkedFrom = `${'ef'.repeat(16)}@${'12'.repeat(20)}`;
  const expires = Date.now() + 7 * 24 * 3600_000;
  const signature = crypto.sign(linkMessage(ws.id, id, expires, true, issuer.publicKey.toString('hex'), topic, tip, linkKey.publicKey.toString('hex'), secretHash, forkedFrom), issuer.secretKey).toString('hex');
  return {
    workspace: { id: ws.id, forkedFrom }, topic, issuer: { key: issuer.publicKey.toString('hex'), name: 'Studio Mac' }, id, expires, once: true, signature,
    hints: { relays: ['56'.repeat(32)], tcp: [`${'78'.repeat(32)}@kuraa.example.org:4410`] },
    grant: { group: 'can-change', role: 'member', genesis: '9a'.repeat(32), granter: issuer.publicKey.toString('hex'), signature: 'bc'.repeat(64), linkKey: linkKey.publicKey.toString('hex') },
    tip, linkSecret: linkKey.secretKey.toString('hex'), secretHash, reading: 'readers',
  };
}

// TRANSITION(0761, until 0.33): a link written as the form before wrote it, its fields as text joined by `|`
function asText(l: InviteLink, through = ''): string {
  const g = l.grant;
  const tail = [
    l.hints ? `r:${l.hints.relays.join(',')};t:${l.hints.tcp.join(',')}` : '',
    g ? `g:${g.group},${g.role},${g.genesis ?? '-'},${g.granter},${g.signature}${g.linkKey ? `,${g.linkKey}` : ''}` : '',
    l.tip ? `p:${l.tip}` : '', l.linkSecret ? `k:${l.linkSecret}` : '', l.secretHash ? `h:${l.secretHash}` : '', l.bound ? `b:${l.bound.signer}.${l.bound.proof}` : '',
    l.reading ? `s:${l.reading === 'owner' ? 'o' : 'r'}` : '',
  ];
  while (tail.length && !tail.at(-1)) tail.pop();
  const name = l.issuer.name.replace(/%/g, '%25').replace(/\|/g, '%7C');
  const payload = [l.workspace.id, `t:${l.topic}`, l.workspace.forkedFrom ?? '', l.issuer.key, name, l.id, String(l.expires), l.once ? '1' : '0', l.signature, through, ...tail].join('|');
  return `kuraa-invite:${Buffer.from(payload, 'utf8').toString('base64url')}`;
}

const ok = { workspace: ws.id, members: [issuer.publicKey.toString('hex')], revoked: [] };

describe('invite links', () => {
  it('name the latest handover their maker followed, signed with the rest (0936)', () => {
    const base = full();
    const handover = 'de'.repeat(32);
    const signature = crypto.sign(linkMessage(ws.id, base.id, base.expires, true, base.issuer.key, base.topic, base.tip, base.grant!.linkKey, base.secretHash, base.workspace.forkedFrom, handover), issuer.secretKey).toString('hex');
    const link = { ...base, signature, handover };
    const read = decodeLink(encodeLink(link));
    expect(read).toEqual(link);
    expect(linkSigned(read)).toBe(true);
    expect(linkSigned({ ...read, handover: 'df'.repeat(32) })).toBe(false);
    const { handover: _, ...without } = read;
    void _;
    expect(linkSigned(without)).toBe(false);
  });

  it('survive encoding, for one person or anyone', () => {
    for (const once of [false, true]) {
      const link = make(0, { once });
      expect(decodeLink(encodeLink(link))).toEqual(link);
    }
    const code = encodeLink(make(0));
    expect(code).toMatch(/^kuraa-invite:[A-Za-z0-9_-]+$/);
    // A topic, and not the workspace's secret, which no part of the link says (0050).
    expect(Buffer.from(code.slice('kuraa-invite:'.length), 'base64url').toString('hex')).not.toContain(ws.secret);
    expect(checkLink(decodeLink(code), ok)).toBeNull();
    // The topic is signed: a link with another is not the one its maker made.
    expect(checkLink({ ...make(0), topic: 'cd'.repeat(32) }, ok)).toBe('the link is not signed by the device it names');
    expect(() => decodeLink('kuraa-link:abc')).toThrow('Not an invite link');
    expect(() => decodeLink(`kuraa-invite:${Buffer.from('a|b').toString('base64url')}`)).toThrow('damaged');
  });

  it('keep all a link may say, written compactly: about half the length of the text before (0761)', () => {
    const link = full();
    const code = encodeLink(link);
    expect(decodeLink(code)).toEqual(link);
    expect(checkLink(decodeLink(code), ok)).toBeNull();
    expect(code.length).toBeLessThan(asText(link).length * 0.55);
    // Bound to one signing key in place of its secret (0698), and read as the workspace's owner reads it.
    const { linkSecret: _, ...rest } = link;
    void _;
    const bound: InviteLink = { ...rest, bound: { signer: 'de'.repeat(32), proof: 'f0'.repeat(64) }, reading: 'owner' };
    expect(decodeLink(encodeLink(bound))).toEqual(bound);
    // The key to a sealed workspace's own history (0757), its holder's alone: never in the link shown to another device.
    const keyed: InviteLink = { ...link, historyKey: '5a'.repeat(32) };
    expect(decodeLink(encodeLink(keyed))).toEqual(keyed);
    expect(decodeLink(withoutSecret(encodeLink(keyed)))).toEqual(rest);
    // Cut short, or a field out of shape: damaged.
    expect(() => decodeLink(code.slice(0, -10))).toThrow('damaged');
  });

  it('read a link written as text before, never one naming the devices its maker came in through (0761)', () => {
    const link = full();
    expect(decodeLink(asText(link))).toEqual(link);
    expect(checkLink(decodeLink(asText(make(0))), ok)).toBeNull();
    expect(() => decodeLink(asText(make(0), 'ab'.repeat(32)))).toThrow(TOO_OLD);
  });

  // 0754: a link made before 0050, the workspace's secret in place of a topic, is too old to join by.
  it('from before 0050, the secret in place of a topic, are refused as too old', () => {
    const fields = Buffer.from(asText(make(0)).slice('kuraa-invite:'.length), 'base64url').toString().split('|');
    fields[1] = ws.secret;
    expect(() => decodeLink(`kuraa-invite:${Buffer.from(fields.join('|')).toString('base64url')}`)).toThrow(TOO_OLD);
  });

  // 0665: a fork's link says the workspace it came from, which the device joining takes as its own: signed with the rest.
  it('sign the workspace a fork came from: changed or left out, the link is not its maker’s', () => {
    const forkedFrom = `${'ef'.repeat(16)}@${'12'.repeat(20)}`;
    const id = '0123456789abcdef';
    const topic = 'ab'.repeat(32);
    const signature = crypto.sign(linkMessage(ws.id, id, 0, false, issuer.publicKey.toString('hex'), topic, undefined, undefined, undefined, forkedFrom), issuer.secretKey).toString('hex');
    const fork: InviteLink = { workspace: { id: ws.id, forkedFrom }, topic, issuer: { key: issuer.publicKey.toString('hex'), name: 'desk' }, id, expires: 0, once: false, signature };
    expect(checkLink(decodeLink(encodeLink(fork)), ok)).toBeNull();
    expect(checkLink({ ...fork, workspace: { ...fork.workspace, forkedFrom: `${'cd'.repeat(16)}@${'12'.repeat(20)}` } }, ok)).toBe('the link is not signed by the device it names');
    expect(checkLink({ ...fork, workspace: { ...fork.workspace, forkedFrom: null } }, ok)).toBe('the link is not signed by the device it names');
    // A link of a workspace that is no fork signs as it did.
    expect(checkLink(make(0), ok)).toBeNull();
  });

  it('keep a maker’s name whatever it holds, and still check (0361)', () => {
    for (const name of ['Studio | Mac', '100% Ada’s', 'a %7C b', '|', 'Zoë 李']) {
      const link = { ...make(0), issuer: { ...make(0).issuer, name } };
      for (const code of [encodeLink(link), asText(link)]) {
        const back = decodeLink(code);
        expect(back).toEqual(link);
        expect(checkLink(back, ok)).toBeNull();
      }
    }
  });

  it('are good when signed by a member, unexpired, and neither revoked nor used', () => {
    expect(checkLink(make(0), ok)).toBeNull();
    expect(checkLink(make(Date.now() + 60_000), ok)).toBeNull();
    expect(checkLink(make(Date.now() - 1), ok)).toBe('the link has expired');
    expect(checkLink(make(0), { ...ok, revoked: ['0123456789abcdef'] })).toBe('the link was revoked');
    expect(checkLink(make(0, { once: true }), { ...ok, revoked: ['0123456789abcdef'] })).toBe('the link was used, or revoked');
    expect(checkLink(make(0), { ...ok, workspace: 'ef'.repeat(16) })).toBe('the link is for another workspace');
    // Any member's link counts; a stranger's does not.
    const other = crypto.keyPair();
    expect(checkLink(make(0, { key: other }), { ...ok, members: [...ok.members, other.publicKey.toString('hex')] })).toBeNull();
    expect(checkLink(make(0, { key: crypto.keyPair() }), ok)).toBe('the link was made by a device that is not in the workspace');
    // A link whose expiry was changed no longer matches its signature; nor one made for anyone from one for one person.
    expect(checkLink({ ...make(Date.now() - 1), expires: 0 }, ok)).toBe('the link is not signed by the device it names');
    expect(checkLink({ ...make(0, { once: true }), once: false }, ok)).toBe('the link is not signed by the device it names');
  });
});
