// What a device says of its refs carries a number (1000 A6), and the highest heard is kept: a hello made before its
// branches moved, sent after the `refs` that says where they went, no longer puts them back.
import { describe, expect, it } from 'vitest';
import { duplexPair } from 'node:stream';
import type { SwarmConnection } from 'hyperswarm';
import { checkMessage } from '../src/peers/messages.js';
import { PeerLink, refsSeqNow, type ControlMessage } from '../src/peers/link.js';
import { Inbox, type InboxContext } from '../src/peers/inbox.js';

const H1 = '1'.repeat(40);
const H2 = '2'.repeat(40);

/** A link to another device, let in. */
function link(): PeerLink {
  const [x] = duplexPair();
  const l = new PeerLink(Object.assign(x, { remotePublicKey: Buffer.alloc(32, 1), publicKey: Buffer.alloc(32, 2) }) as unknown as SwarmConnection, () => undefined);
  l.accepted = true;
  return l;
}

/** An inbox that takes `refs` as a node's does; `heard`, each time it told the node the device's refs changed. */
function inbox() {
  const heard: (Record<string, string> | null)[] = [];
  const ctx = {
    hearing: { turnedAway: new Set() },
    welcomes: { take: async () => false },
    saying: { wakes: { refs: () => undefined } },
    isOut: () => false,
    events: () => ({ refs: (l: PeerLink) => heard.push(l.heads) }),
  } as unknown as InboxContext;
  return { inbox: new Inbox(ctx), heard };
}

/** A message as it comes, checked for its shape (link.ts, deliver). */
const arrived = (m: Record<string, unknown>): ControlMessage => {
  const c = checkMessage(m);
  if (!('m' in c)) throw new Error(`not taken: ${JSON.stringify(c)}`);
  return c.m;
};

describe('the number on what a device says of its refs (1000 A6)', () => {
  it('rises, and is not below the time', () => {
    const before = Date.now();
    const a = refsSeqNow();
    const b = refsSeqNow();
    expect(a).toBeGreaterThanOrEqual(before);
    expect(b).toBeGreaterThan(a);
  });

  it('keeps the later of two refs that arrive out of order', async () => {
    const l = link();
    const { inbox: box, heard } = inbox();
    const older = refsSeqNow();
    const newer = refsSeqNow();
    await box.take(l, arrived({ type: 'refs', heads: { main: H2 }, refsSeq: newer }));
    await box.take(l, arrived({ type: 'refs', heads: { main: H1 }, refsSeq: older }));
    expect(l.heads).toEqual({ main: H2 });
    expect(heard).toEqual([{ main: H2 }]);
    l.close();
  });

  it('passes over the refs of a hello made before a refs sent ahead of it', () => {
    const l = link();
    const made = refsSeqNow();
    expect(l.takeRefs({ heads: { main: H2 }, spaces: {}, refsSeq: refsSeqNow() })).toBe(true);
    const hello = arrived({ type: 'hello', workspace: 'w', merges: '', digest: '', heads: { main: H1 }, spaces: {}, refsSeq: made });
    expect(l.takeRefs(hello as Extract<ControlMessage, { type: 'hello' }>)).toBe(false);
    expect(l.heads).toEqual({ main: H2 });
    l.close();
  });

  it('takes what a device of a release before says, without a number, as now', async () => {
    const l = link();
    const { inbox: box } = inbox();
    await box.take(l, arrived({ type: 'refs', heads: { main: H2 }, refsSeq: refsSeqNow() }));
    await box.take(l, arrived({ type: 'refs', heads: { main: H1 } }));
    expect(l.heads).toEqual({ main: H1 });
    l.close();
  });
});
