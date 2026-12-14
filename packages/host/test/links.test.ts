// Invite links: signed by the device that made them, checked by any member.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkLink, decodeLink, encodeLink, linkMessage, TOO_OLD, type InviteLink } from '../src/peers/invite.js';

const issuer = crypto.keyPair();
const ws = { id: 'ab'.repeat(16), secret: 'cd'.repeat(32), forkedFrom: null };

const first = crypto.keyPair();

function make(expires: number, o: { key?: typeof issuer; once?: boolean } = {}): InviteLink {
  const key = o.key ?? issuer;
  const once = o.once ?? false;
  const id = '0123456789abcdef';
  const through = [first.publicKey.toString('hex')];
  const topic = 'ef'.repeat(32);
  const message = Buffer.from(`kuraa-invite\0${ws.id}\0${id}\0${expires}\0${once ? 'once' : 'anyone'}\0${key.publicKey.toString('hex')}\0${through.join(',')}\0${topic}`);
  return { workspace: { id: ws.id, forkedFrom: null }, topic, issuer: { key: key.publicKey.toString('hex'), name: 'desk' }, through, id, expires, once, signature: crypto.sign(message, key.secretKey).toString('hex') };
}

/** A link as made since 0050: its own topic, and no secret. */
function makeWithTopic(expires: number): InviteLink {
  const id = 'fedcba9876543210';
  const topic = 'ab'.repeat(32);
  const message = Buffer.from(`kuraa-invite\0${ws.id}\0${id}\0${expires}\0anyone\0${issuer.publicKey.toString('hex')}\0\0${topic}`);
  return { workspace: { id: ws.id, forkedFrom: null }, topic, issuer: { key: issuer.publicKey.toString('hex'), name: 'desk' }, through: [], id, expires, once: false, signature: crypto.sign(message, issuer.secretKey).toString('hex') };
}

const ok = { workspace: ws.id, members: [issuer.publicKey.toString('hex')], revoked: [] };

describe('invite links', () => {
  it('survive encoding, for one person or anyone', () => {
    for (const once of [false, true]) {
      const link = make(0, { once });
      expect(decodeLink(encodeLink(link))).toEqual(link);
    }
    expect(encodeLink(make(0))).toMatch(/^kuraa-invite:[A-Za-z0-9_-]+$/);
    // Since 0050: a topic, and not the workspace's secret, which no part of the link says.
    const withTopic = makeWithTopic(0);
    const code = encodeLink(withTopic);
    expect(decodeLink(code)).toEqual(withTopic);
    expect(Buffer.from(code.slice('kuraa-invite:'.length), 'base64url').toString()).not.toContain(ws.secret);
    expect(checkLink(withTopic, ok)).toBeNull();
    // The topic is signed: a link with another is not the one its maker made.
    expect(checkLink({ ...withTopic, topic: 'cd'.repeat(32) }, ok)).toBe('the link is not signed by the device it names');
    expect(() => decodeLink('kuraa-link:abc')).toThrow('Not an invite link');
    expect(() => decodeLink(`kuraa-invite:${Buffer.from('a|b').toString('base64url')}`)).toThrow('damaged');
  });

  // 0754: a link made before 0050, the workspace's secret in place of a topic, is too old to join by.
  it('from before 0050, the secret in place of a topic, are refused as too old', () => {
    const fields = Buffer.from(encodeLink(make(0)).slice('kuraa-invite:'.length), 'base64url').toString().split('|');
    fields[1] = ws.secret;
    expect(() => decodeLink(`kuraa-invite:${Buffer.from(fields.join('|')).toString('base64url')}`)).toThrow(TOO_OLD);
  });

  // 0665: a fork's link says the workspace it came from, which the device joining takes as its own: signed with the rest.
  it('sign the workspace a fork came from: changed or left out, the link is not its maker’s', () => {
    const forkedFrom = `${'ef'.repeat(16)}@${'12'.repeat(20)}`;
    const id = '0123456789abcdef';
    const topic = 'ab'.repeat(32);
    const signature = crypto.sign(linkMessage(ws.id, id, 0, false, issuer.publicKey.toString('hex'), [], topic, undefined, undefined, undefined, forkedFrom), issuer.secretKey).toString('hex');
    const fork: InviteLink = { workspace: { id: ws.id, forkedFrom }, topic, issuer: { key: issuer.publicKey.toString('hex'), name: 'desk' }, through: [], id, expires: 0, once: false, signature };
    expect(checkLink(decodeLink(encodeLink(fork)), ok)).toBeNull();
    expect(checkLink({ ...fork, workspace: { ...fork.workspace, forkedFrom: `${'cd'.repeat(16)}@${'12'.repeat(20)}` } }, ok)).toBe('the link is not signed by the device it names');
    expect(checkLink({ ...fork, workspace: { ...fork.workspace, forkedFrom: null } }, ok)).toBe('the link is not signed by the device it names');
    // A link of a workspace that is no fork signs as it did.
    expect(checkLink(makeWithTopic(0), ok)).toBeNull();
  });

  it('keep a maker’s name that holds the fields’ separator, and still check (0361)', () => {
    for (const name of ['Studio | Mac', '100% Ada’s', 'a %7C b', '|']) {
      const link = { ...make(0), issuer: { ...make(0).issuer, name } };
      const back = decodeLink(encodeLink(link));
      expect(back).toEqual(link);
      expect(checkLink(back, ok)).toBeNull();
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
    expect(checkLink({ ...make(0), through: [] }, ok)).toBe('the link is not signed by the device it names');
  });

});
