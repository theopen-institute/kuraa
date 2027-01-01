// One connection between two devices: room messages go as bytes on their own
// channel, sent at once (before the other end has opened it), and arrive whole.
import { describe, expect, it } from 'vitest';
import { duplexPair } from 'node:stream';
import type { SwarmConnection } from 'hyperswarm';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import { BEFORE_LET_IN, JOINING_BEFORE_LET_IN, LinkBudget, PeerLink, type ControlMessage } from '../src/peers/link.js';
import { bytesOf } from '../src/peers/rooms.js';
import Protomux from 'protomux';
import c from 'compact-encoding';

/** Two ends of a link, each let in by the other (`letIn`), as node.ts does at their hellos. */
function linked(letIn = true): [PeerLink, PeerLink] {
  const [x, y] = duplexPair();
  const conn = (s: typeof x, key: number) => Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection;
  const ends: [PeerLink, PeerLink] = [new PeerLink(conn(x, 1), () => undefined), new PeerLink(conn(y, 2), () => undefined)];
  if (letIn) for (const l of ends) l.letIn();
  return ends;
}

const next = (link: PeerLink) => new Promise<ControlMessage>((resolve) => {
  const stop = link.onMessage((m) => {
    stop();
    resolve(m);
  });
});

describe('room messages between devices', () => {
  const update = new Uint8Array([0, 1, 2, 250, 255, 7]);

  it('arrive whole, as bytes, even sent as the connection opens', async () => {
    const [a, b] = linked();
    const got = next(b);
    a.sendRoom({ type: 'room', op: 'update', key: 'main\0notes.md\0pandoc@1', update, by: null });
    const m = (await got) as Extract<ControlMessage, { type: 'room' }>;
    expect(m).toMatchObject({ type: 'room', op: 'update', key: 'main\0notes.md\0pandoc@1', by: null });
    expect([...bytesOf(m.update)]).toEqual([...update]);
    a.close();
    b.close();
  });

  it('are counted, on both ends, where the device’s traffic is (1158)', async () => {
    const [x, y] = duplexPair();
    const conn = (s: typeof x, key: number) => Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection;
    const [here, there] = [{ sent: 0, taken: 0 }, { sent: 0, taken: 0 }];
    const [a, b] = [new PeerLink(conn(x, 1), () => undefined, { traffic: here }), new PeerLink(conn(y, 2), () => undefined, { traffic: there })];
    for (const l of [a, b]) l.letIn();
    const got = next(b);
    a.sendRoom({ type: 'room', op: 'update', key: 'main\0notes.md\0pandoc@1', update: new Uint8Array(5000), by: null });
    await got;
    expect(here.sent).toBeGreaterThan(5000);
    expect(there.taken).toBeGreaterThan(5000);
    expect(there.sent).toBeLessThan(1000);
    a.close();
    b.close();
  });

  it('are not taken from the control channel', async () => {
    const [a, b] = linked();
    const got: ControlMessage[] = [];
    b.onMessage((m) => got.push(m));
    a.send({ type: 'room', op: 'update', key: 'k', update: 'AAEC', by: null } as ControlMessage);
    a.send({ type: 'refs' });
    for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual([{ type: 'refs' }]);
    a.close();
    b.close();
  });
});

describe('device data as it happens (0062, 0319)', () => {
  it('arrives with its bytes (plots) beside it, naming its shelf, on a channel of its own, once both ends have opened it', async () => {
    const [a, b] = linked();
    for (let i = 0; i < 100 && !a.takesData; i++) await new Promise((r) => setTimeout(r, 10));
    expect(a.takesData).toBe(true);
    const got = next(b);
    const plot = Buffer.from([137, 80, 78, 71, 0, 255]);
    expect(a.sendData('code', { meta: { op: 'run', run: { id: 'r1' } }, data: [plot] })).toBe(true);
    const m = (await got) as Extract<ControlMessage, { type: 'data' }>;
    expect(m.type).toBe('data');
    expect(m.shelf).toBe('code');
    expect(m.frame.meta).toEqual({ op: 'run', run: { id: 'r1' } });
    expect([...m.frame.data[0]!]).toEqual([...plot]);
    a.close();
    b.close();
  });

  it('is not sent to a device whose kuraa does not open its channel (an older one), nor taken from the control channel', async () => {
    const [x, y] = duplexPair();
    const a = new PeerLink(Object.assign(x, { remotePublicKey: Buffer.alloc(32, 1), publicKey: Buffer.alloc(32, 2) }) as unknown as SwarmConnection, () => undefined);
    // The other end opens the control channel only, as a kuraa from before 0062 does (it has rooms too; enough here).
    const mux = Protomux.from(y);
    const got: unknown[] = [];
    const control = mux.createChannel({ protocol: 'kuraa/control/1' })!;
    const send = control.addMessage({ encoding: c.json, onmessage: (m) => got.push(m) });
    control.open();
    await new Promise((r) => setTimeout(r, 100));
    expect(a.takesData).toBe(false);
    expect(a.sendData('code', { meta: { op: 'gone', ids: ['r1'] }, data: [] })).toBe(false);
    // And data said on the control channel is not taken as such.
    const heard: ControlMessage[] = [];
    a.onMessage((m) => heard.push(m));
    send.send({ type: 'data', shelf: 'code', frame: { meta: { op: 'gone', ids: ['r1'] }, data: [] } });
    send.send({ type: 'refs' });
    for (let i = 0; i < 100 && !heard.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(heard).toEqual([{ type: 'refs' }]);
    a.close();
    y.destroy();
  });
});

describe('git streams between devices', () => {
  it('make a fast writer wait for a slow reader, rather than pile up what it sent', async () => {
    // Let in, as node.ts does at its hello: streams are opened for no other (0136).
    const [a, b] = linked();
    let served: import('node:stream').Duplex | null = null;
    b.onGit((_service, _protocol, stream) => (served = stream));
    const reading = a.openGit('git-upload-pack', '');
    reading.write(Buffer.from('want'));
    for (let i = 0; i < 100 && !served; i++) await new Promise((r) => setTimeout(r, 10));
    const writer = served as unknown as import('node:stream').Duplex;
    // 8 MiB, written as fast as the stream takes it; the reader takes nothing yet.
    const chunk = Buffer.alloc(64 * 1024, 7);
    let written = 0;
    const writing = (async () => {
      while (written < 8 * 1024 * 1024) {
        if (!writer.write(chunk)) await new Promise((r) => writer.once('drain', r));
        written += chunk.length;
      }
      writer.end();
    })();
    await new Promise((r) => setTimeout(r, 300));
    // Held back at about the window (1 MiB) and the streams' own buffers, not all 8 MiB.
    expect(written).toBeLessThan(3 * 1024 * 1024);
    expect(reading.readableLength).toBeLessThan(3 * 1024 * 1024);
    // Read, everything comes, whole.
    let got = 0;
    reading.on('data', (d: Buffer) => (got += d.length));
    await writing;
    await new Promise((r) => reading.once('end', r));
    expect(got).toBe(8 * 1024 * 1024);
    a.close();
    b.close();
  });

  // 0901: each end lets the other in on its own, and a stream opened before the other end had was closed there unanswered
  // ("the stream ended before its frame"): every fetch at a link's start, where the other end was the slower.
  it('wait until the other end has let this one in, and are served then (0901)', async () => {
    const [a, b] = linked(false);
    a.letIn();
    const served: string[] = [];
    b.onGit((service, _protocol, stream) => {
      served.push(service);
      stream.end(Buffer.from('answer'));
    });
    const asking = a.openGit('kuraa-pack', '1');
    asking.write(Buffer.from('ask'));
    let got = '';
    asking.on('data', (d: Buffer) => (got += d.toString()));
    await new Promise((r) => setTimeout(r, 200));
    expect(a.letInThere).toBe(false);
    expect(served).toEqual([]);
    // Let in there: opened, asked, and answered.
    b.letIn();
    await new Promise((r) => asking.once('end', r));
    expect(a.letInThere).toBe(true);
    expect(served).toEqual(['kuraa-pack']);
    expect(got).toBe('answer');
    a.close();
    b.close();
  });

  it('waiting, end as their link closes, never opened (0901)', async () => {
    const [a, b] = linked(false);
    a.letIn();
    const asking = a.openGit('kuraa-pack', '1');
    // The write held for the other end is let go of too: Bare's streams destroy only once it has ended, so a fetch
    // asked of a device that never let this one in (this device removed) never ended there.
    const written = new Promise((r) => asking.write(Buffer.from('ask'), r));
    const closed = new Promise((r) => asking.once('close', r));
    a.close();
    await closed;
    await written;
    expect(asking.destroyed).toBe(true);
    expect(a.openStreams).toBe(0);
    b.close();
  });

  // 1000 A16: a stream asked of a link closed a moment before threw (protomux makes no channel on a connection gone),
  // where its caller looks for an end, as of a link that closes while the stream is open.
  it('asked of a link closed already, end at once, thrown by none', async () => {
    const [a, b] = linked();
    a.close();
    for (const open of [() => a.openGit('kuraa-pack', '1'), () => a.openTunnel({ to: 'a'.repeat(64), from: 'b'.repeat(64) }), () => a.openWork({})]) {
      const stream = open();
      if (!stream.destroyed) await new Promise((r) => stream.once('close', r));
      expect(stream.destroyed).toBe(true);
    }
    expect(a.openStreams).toBe(0);
    b.close();
  });

  // 0136: a channel was opened for whoever asked, and took up to 2 MiB of what it was sent before any request came to be
  // refused: 32 of them, 64 MB held for a stranger for as long as it was given to say hello.
  it('are not opened for a device not let in: nothing it sends on one is taken, and the stream is closed for it', async () => {
    for (const protocol of ['kuraa/git/1', 'kuraa/tunnel/1']) {
      const [x, y] = duplexPair();
      const a = new PeerLink(Object.assign(x, { remotePublicKey: Buffer.alloc(32, 1), publicKey: Buffer.alloc(32, 2) }) as unknown as SwarmConnection, () => undefined);
      let served = 0;
      a.onGit(() => served++);
      a.onTunnel(() => served++);
      // The other end, by hand: it opens streams and sends on them, asking for nothing.
      const mux = Protomux.from(y);
      mux.createChannel({ protocol: 'kuraa/control/1' })!.open();
      const open = (n: number) => {
        const state = { closed: false, acked: 0 };
        const channel = mux.createChannel({ protocol, id: Buffer.alloc(16, n), onclose: () => (state.closed = true) })!;
        const request = channel.addMessage({ encoding: c.json, onmessage: () => undefined });
        const data = channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
        channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
        channel.addMessage({ encoding: c.uint, onmessage: (taken: number) => (state.acked += taken) });
        channel.open();
        return { state, channel, request, data };
      };
      const streams = [1, 2, 3].map(open);
      for (const s of streams) for (let i = 0; i < 8; i++) if (!s.channel.closed) s.data.send(Buffer.alloc(64 * 1024, 7));
      for (let i = 0; i < 200 && !streams.every((s) => s.state.closed); i++) await new Promise((r) => setTimeout(r, 10));
      expect(streams.map((s) => s.state.closed)).toEqual([true, true, true]);
      expect(streams.map((s) => s.state.acked)).toEqual([0, 0, 0]);
      expect(served).toBe(0);
      // Let in, a stream is opened and its request served.
      a.letIn();
      const later = open(4);
      later.request.send(protocol === 'kuraa/git/1' ? { service: 'git-upload-pack', protocol: '' } : { to: 'a'.repeat(64), from: 'b'.repeat(64) });
      for (let i = 0; i < 200 && !served; i++) await new Promise((r) => setTimeout(r, 10));
      expect(served).toBe(1);
      expect(later.state.closed).toBe(false);
      a.close();
      y.destroy();
    }
  });

  // The audit of 2026-12: each request on a channel was served, so one channel could start any number of git
  // upload-packs (or tunnels), MAX_STREAMS counting only the channels.
  it('serve one request a channel: asked again on it, nothing more is served, and the stream is closed', async () => {
    for (const protocol of ['kuraa/git/1', 'kuraa/tunnel/1']) {
      const [x, y] = duplexPair();
      const a = new PeerLink(Object.assign(x, { remotePublicKey: Buffer.alloc(32, 1), publicKey: Buffer.alloc(32, 2) }) as unknown as SwarmConnection, () => undefined);
      a.letIn();
      const served: import('node:stream').Duplex[] = [];
      a.onGit((_service, _protocol, stream) => served.push(stream));
      a.onTunnel((_ask, stream) => served.push(stream));
      const mux = Protomux.from(y);
      mux.createChannel({ protocol: 'kuraa/control/1' })!.open();
      let closed = false;
      const channel = mux.createChannel({ protocol, id: Buffer.alloc(16, 5), onclose: () => (closed = true) })!;
      const request = channel.addMessage({ encoding: c.json, onmessage: () => undefined });
      channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
      channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
      channel.addMessage({ encoding: c.uint, onmessage: () => undefined });
      channel.open();
      const ask = protocol === 'kuraa/git/1' ? { service: 'git-upload-pack', protocol: '' } : { to: 'a'.repeat(64), from: 'b'.repeat(64) };
      request.send(ask);
      for (let i = 0; i < 200 && !served.length; i++) await new Promise((r) => setTimeout(r, 10));
      expect(served).toHaveLength(1);
      for (let i = 0; i < 100; i++) request.send(ask);
      for (let i = 0; i < 200 && !closed; i++) await new Promise((r) => setTimeout(r, 10));
      expect(closed).toBe(true);
      expect(served).toHaveLength(1);
      expect(served[0]!.destroyed).toBe(true);
      a.close();
      y.destroy();
    }
  });
});

// The audit of 2026-12: what a link sent was taken as fast as it came, each message waiting its turn in memory, and
// what this device sent it piled up unwritten for as long as it did not read.
describe('what goes back and forth on a link', () => {
  const raw = (s: ReturnType<typeof duplexPair>[number], key: number, onClose: () => void = () => undefined) =>
    new PeerLink(Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection, onClose);

  it('is taken a message at a time, in order: a device sending faster waits for them, none lost', async () => {
    const [a, b] = linked(false);
    let release!: () => void;
    const blocked = new Promise<void>((r) => (release = r));
    const got: number[] = [];
    let most = 0;
    a.serve(async (m) => {
      if (!got.length) await blocked;
      got.push(Number((m as { heads?: Record<string, string> }).heads?.n));
    }, () => undefined);
    for (let i = 0; i < 2000; i++) b.send({ type: 'refs', heads: { n: String(i) } });
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 10));
      most = Math.max(most, (a as unknown as { waiting: number }).waiting);
    }
    // Held, not piled up: about as many as are taken before reading stops.
    expect(most).toBeGreaterThan(10);
    expect(most).toBeLessThan(200);
    expect(a.closed).toBe(false);
    release();
    for (let i = 0; i < 500 && got.length < 2000; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual(Array.from({ length: 2000 }, (_, i) => i));
    a.close();
    b.close();
  });

  it('is closed when one frame brings more messages than may wait, and none of them taken after', async () => {
    const [x, y] = duplexPair();
    const a = raw(x, 1);
    let taken = 0;
    a.serve(async () => void taken++, () => undefined);
    const mux = Protomux.from(y);
    const control = mux.createChannel({ protocol: 'kuraa/control/1' })!;
    const message = control.addMessage({ encoding: c.json, onmessage: () => undefined });
    control.open();
    // Batched by the sender into one frame (protomux, corked): all delivered at once.
    mux.cork();
    for (let i = 0; i < 5000; i++) message.send({ type: 'refs' });
    mux.uncork();
    for (let i = 0; i < 200 && !a.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(a.closed).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(taken).toBeLessThan(1100);
    y.destroy();
  });

  it('is closed when the other end reads nothing of what it is sent, past what may wait to be written', async () => {
    const [x, y] = duplexPair();
    let closed = false;
    const a = raw(x, 1, () => (closed = true));
    // The other end reads nothing: what is sent waits to be written.
    const records = { type: 'records', records: ['x'.repeat(4 * 1024 * 1024)] } as ControlMessage;
    let sent = 0;
    for (; sent < 100 && !closed; sent++) a.send(records);
    expect(closed).toBe(true);
    // Some 256 MiB.
    expect(sent).toBeGreaterThan(50);
    y.destroy();
  });
});

// 0792 F10: each link held up to 256 MiB waiting to be written and 256 MiB waiting to be taken, across 64 links and
// more: now the node's links together hold at most what its budget says (0807), the link holding the most slowed or
// closed first.
describe('what a node’s links hold together', () => {
  const MB = 1024 * 1024;
  const raw = (s: ReturnType<typeof duplexPair>[number], key: number, budget: LinkBudget, log?: (m: string) => void) =>
    new PeerLink(Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection, () => undefined, { budget, ...(log ? { log } : {}) });

  it('closes the link not reading the most of what waits to be written, past what they may hold at once', () => {
    const budget = new LinkBudget({ backlog: 40 * MB, hold: 1024 * MB, waiting: 1024 * MB });
    const said: string[] = [];
    // Five devices that read nothing; the first is sent twice as much.
    const ends = Array.from({ length: 5 }, () => duplexPair());
    const links = ends.map(([x], i) => raw(x, i + 1, budget, (m) => said.push(m)));
    const records = { type: 'records', records: ['x'.repeat(2 * MB)] } as ControlMessage;
    let most = 0;
    for (let round = 0; round < 20; round++) {
      links.forEach((l, i) => {
        for (let n = 0; n < (i === 0 ? 2 : 1); n++) l.send(records);
      });
      most = Math.max(most, budget.backlog);
    }
    // The first closed first; the budget held (within a message or two of it), and each link's own limit never came near.
    expect(links[0]!.closed).toBe(true);
    expect(most).toBeLessThanOrEqual(40 * MB + 4 * MB + 1024);
    expect(budget.backlog).toBe(links.reduce((n, l) => n + (l.closed ? 0 : l.holding('backlog')), 0));
    expect(said[0]).toMatch(new RegExp(`^peers: ${links[0]!.key.slice(0, 8)}… not reading what it is sent`));
    for (const l of links) l.close();
    expect(budget.backlog).toBe(0);
    for (const [, y] of ends) y.destroy();
  });

  it('reads no more from the link with the most waiting to be taken, past what they may hold at once, and takes it all in turn', async () => {
    const budget = new LinkBudget({ backlog: 1024 * MB, hold: 20 * MB, waiting: 1024 * MB });
    const pairs = Array.from({ length: 3 }, (_, i) => {
      const [x, y] = duplexPair();
      const conn = (s: typeof x, key: number) => Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection;
      const here = new PeerLink(conn(x, 10 + i), () => undefined, { budget });
      const there = new PeerLink(conn(y, 20 + i), () => undefined);
      here.letIn();
      there.letIn();
      return { here, there };
    });
    let release!: () => void;
    const blocked = new Promise<void>((r) => (release = r));
    const got = pairs.map(() => 0);
    pairs.forEach(({ here }, i) => here.serve(async () => {
      await blocked;
      got[i]!++;
    }, () => undefined));
    // Each sends seven 4 MB messages, 84 MB in all, none past what one link may have waiting (HOLD_BYTES, 32 MB): past
    // 20 MB waiting on all of them, the one with the most still read is read no more, then the next, until what waits
    // holds still.
    pairs.forEach(({ there }) => {
      for (let n = 0; n < 7; n++) there.send({ type: 'refs', heads: { [`m${n}`]: 'x'.repeat(4 * MB) } });
    });
    const held = (l: PeerLink) => (l as unknown as { held: boolean }).held;
    let last = -1;
    for (let i = 0; i < 300 && budget.waiting !== last; i++) {
      last = budget.waiting;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(pairs.some(({ here }) => held(here))).toBe(true);
    // Within a message or two a link of what may wait (each read a little past it before it was held).
    expect(budget.waiting).toBeLessThanOrEqual(20 * MB + 3 * 2 * 4 * MB + MB);
    expect(pairs.every(({ here }) => !here.closed)).toBe(true);
    // Taken, every message arrives; nothing is left waiting, and no link is held.
    release();
    for (let i = 0; i < 500 && got.join() !== '7,7,7'; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual([7, 7, 7]);
    expect(budget.waiting).toBe(0);
    expect(pairs.some(({ here }) => held(here))).toBe(false);
    for (const { here, there } of pairs) {
      here.close();
      there.close();
    }
  }, 30_000);

  it('closes the link with the most waiting to be taken, past the most they may hold at once', async () => {
    const budget = new LinkBudget({ backlog: 1024 * MB, hold: 1024 * MB, waiting: 20 * MB });
    const pairs = Array.from({ length: 2 }, (_, i) => {
      const [x, y] = duplexPair();
      const conn = (s: typeof x, key: number) => Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection;
      const here = new PeerLink(conn(x, 30 + i), () => undefined, { budget });
      const there = new PeerLink(conn(y, 40 + i), () => undefined);
      here.letIn();
      there.letIn();
      here.serve(() => new Promise<void>(() => undefined), () => undefined);
      return { here, there };
    });
    pairs[0]!.there.send({ type: 'refs', heads: { a: 'x'.repeat(4 * MB) } });
    for (let n = 0; n < 6; n++) pairs[1]!.there.send({ type: 'refs', heads: { [`m${n}`]: 'x'.repeat(4 * MB) } });
    for (let i = 0; i < 300 && !pairs[1]!.here.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(pairs[1]!.here.closed).toBe(true);
    expect(pairs[0]!.here.closed).toBe(false);
    expect(budget.waiting).toBe(pairs[0]!.here.holding('waiting'));
    for (const { here, there } of pairs) {
      here.close();
      there.close();
    }
  }, 30_000);
});

// 0615: a stranger's frames were parsed as they came, before it said hello, 16 MiB each on each of the 64 links that
// may wait to be let in; and a frame over 16 MiB (a welcome holding every record) closed the link it went on.
describe('what a link takes before it is let in, and the most it sends', () => {
  const raw = (s: ReturnType<typeof duplexPair>[number], key: number, o: ConstructorParameters<typeof PeerLink>[2] = {}) =>
    new PeerLink(Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection, () => undefined, o);
  /** The other end by hand: a kuraa's control channel, and its rooms channel, opened at once as a release before 0615 does. */
  const other = (y: ReturnType<typeof duplexPair>[number]) => {
    const mux = Protomux.from(y);
    const control = mux.createChannel({ protocol: 'kuraa/control/1' })!;
    const send = control.addMessage({ encoding: c.json, onmessage: () => undefined });
    control.open();
    const rooms = mux.createChannel({ protocol: 'kuraa/rooms/1' })!;
    const room = rooms.addMessage({ encoding: c.raw, onmessage: () => undefined });
    rooms.open();
    return { send, room };
  };

  it('closes a device that sends more than it may before it is let in, what is past it not parsed', async () => {
    const [x, y] = duplexPair();
    const said: string[] = [];
    const a = raw(x, 1, { log: (m) => said.push(m) });
    const got: ControlMessage[] = [];
    a.onMessage((m) => got.push(m));
    const { send } = other(y);
    // Within what it may: taken (and dropped by node.ts, as from no one let in).
    send.send({ type: 'refs', heads: { pad: 'x'.repeat(BEFORE_LET_IN / 2) } });
    for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toHaveLength(1);
    expect(a.closed).toBe(false);
    // Past it: closed, and that message never parsed.
    send.send({ type: 'refs', heads: { pad: 'y'.repeat(BEFORE_LET_IN / 2) } });
    for (let i = 0; i < 100 && !a.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(a.closed).toBe(true);
    expect(got).toHaveLength(1);
    expect(said.join('\n')).toMatch(/sent more than 1024 KB before it was let in; closed/);
    y.destroy();
  });

  // 0792 F10: a device joining took without limit from a device it had not let in yet.
  it('takes a welcome’s worth from a device before a device joining lets it in, and closes one that sends more (0807)', async () => {
    const [x, y] = duplexPair();
    const said: string[] = [];
    const a = raw(x, 1, { beforeLetIn: JOINING_BEFORE_LET_IN, log: (m) => said.push(m) });
    let got = 0;
    a.onMessage(() => void got++);
    const { send } = other(y);
    // A welcome and its parts (0615), as large as they come at a workspace's limits and more: taken.
    const part = 8 * 1024 * 1024;
    const parts = Math.floor(JOINING_BEFORE_LET_IN / part) - 1;
    for (let i = 0; i < parts; i++) send.send({ type: 'records', records: ['x'.repeat(part - 64)] });
    for (let i = 0; i < 500 && got < parts; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toBe(parts);
    expect(a.closed).toBe(false);
    // Past what a join takes: closed, what is past it not parsed.
    for (let i = 0; i < 3; i++) send.send({ type: 'records', records: ['y'.repeat(part - 64)] });
    for (let i = 0; i < 500 && !a.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(a.closed).toBe(true);
    expect(got).toBeLessThan(parts + 3);
    expect(said.join('\n')).toMatch(/before it was let in; closed/);
    y.destroy();
  }, 30_000);

  // 0970: a link made while the device joined kept a join's allowance for as long as it stayed open, after the join.
  it('takes a join’s allowance only while the device joins: a link made then takes a stranger’s once it is in', async () => {
    const [x, y] = duplexPair();
    const said: string[] = [];
    let joining = true;
    const a = raw(x, 1, { beforeLetIn: () => (joining ? JOINING_BEFORE_LET_IN : BEFORE_LET_IN), log: (m) => said.push(m) });
    let got = 0;
    a.onMessage(() => void got++);
    const { send } = other(y);
    for (let i = 0; i < 2; i++) send.send({ type: 'refs', heads: { pad: 'x'.repeat(BEFORE_LET_IN * 0.6) } });
    for (let i = 0; i < 200 && got < 2; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toBe(2);
    expect(a.closed).toBe(false);
    // In: what it sent before counts against a stranger's allowance, and the next message closes it.
    joining = false;
    send.send({ type: 'refs', heads: { pad: 'y' } });
    for (let i = 0; i < 200 && !a.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(a.closed).toBe(true);
    expect(got).toBe(2);
    expect(said.join('\n')).toMatch(/sent more than 1024 KB before it was let in; closed/);
    y.destroy();
  });

  it('takes as much as it is sent from a device let in, or shown to know the workspace’s secret', async () => {
    for (const how of ['accepted', 'belongs'] as const) {
      const [x, y] = duplexPair();
      const a = raw(x, 1);
      if (how === 'accepted') a.letIn();
      else a.belongs = true;
      const got: ControlMessage[] = [];
      a.onMessage((m) => got.push(m));
      const { send } = other(y);
      for (let i = 0; i < 4; i++) send.send({ type: 'refs', heads: { pad: 'x'.repeat(BEFORE_LET_IN / 2) } });
      for (let i = 0; i < 100 && got.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
      expect(got).toHaveLength(4);
      expect(a.closed).toBe(false);
      a.close();
      y.destroy();
    }
  });

  it('opens rooms and device data only to a device let in: what it sends there before waits, unread, and is taken in order once it is', async () => {
    const [a, b] = linked(false);
    const got: ControlMessage[] = [];
    b.onMessage((m) => got.push(m));
    // b has let a in (a release before 0615 opened its rooms at once, as this one does once it lets the other in).
    a.letIn();
    for (let i = 0; i < 5; i++) a.sendRoom({ type: 'room', op: 'update', key: 'k', n: i, update: new Uint8Array([i]), by: null });
    await new Promise((r) => setTimeout(r, 100));
    expect(got).toEqual([]);
    expect(a.takesData).toBe(false);
    // Let in: all five, in the order sent, and device data both ways.
    b.letIn();
    for (let i = 0; i < 100 && got.length < 5; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got.map((m) => (m as { n?: number }).n)).toEqual([0, 1, 2, 3, 4]);
    for (let i = 0; i < 100 && !(a.takesData && b.takesData); i++) await new Promise((r) => setTimeout(r, 10));
    expect([a.takesData, b.takesData]).toEqual([true, true]);
    a.close();
    b.close();
  });

  it('never opens them to one never let in: none of what it sends there is taken', async () => {
    const [x, y] = duplexPair();
    const a = raw(x, 1);
    const got: ControlMessage[] = [];
    a.onMessage((m) => got.push(m));
    const { room } = other(y);
    for (let i = 0; i < 4; i++) room.send(Buffer.alloc(1024, 1));
    await new Promise((r) => setTimeout(r, 100));
    expect(got).toEqual([]);
    expect(a.takesData).toBe(false);
    a.close();
    y.destroy();
  });

  it('does not send a message larger than a connection carries: said, and the link kept for what follows', async () => {
    // Over Noise, as Hyperswarm's connections are: a frame over 16 MiB destroyed the stream.
    const [x, y] = duplexPair();
    const nx = new NoiseSecretStream(true, x);
    const ny = new NoiseSecretStream(false, y);
    await Promise.all([nx.opened, ny.opened]);
    const said: string[] = [];
    const a = new PeerLink(nx as unknown as SwarmConnection, () => undefined, { log: (m) => said.push(m) });
    const b = new PeerLink(ny as unknown as SwarmConnection, () => undefined);
    b.letIn();
    const got: ControlMessage[] = [];
    b.onMessage((m) => got.push(m));
    a.send({ type: 'records', records: ['x'.repeat(17 * 1024 * 1024)] });
    a.send({ type: 'refs' });
    for (let i = 0; i < 200 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual([{ type: 'refs' }]);
    expect([a.closed, b.closed]).toEqual([false, false]);
    expect(said.join('\n')).toMatch(/a records message to .* was not sent: at 17 MB it is larger than a connection carries/);
    a.close();
    b.close();
  });
});

// 0613 2D: each handler checked what it was sent by hand (some 100 checks), and each message was queued here whatever
// its size, up to HOLD_AT of them (some 15 MB each) before the link was read no more.
describe('a message checked as it comes, and what may wait to be taken', () => {
  const raw = (s: ReturnType<typeof duplexPair>[number], key: number, o: ConstructorParameters<typeof PeerLink>[2] = {}) =>
    new PeerLink(Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection, () => undefined, o);

  it('drops one not of its shape, said in the log, and takes those after it; a kind not known here, without a word', async () => {
    const [x, y] = duplexPair();
    const said: string[] = [];
    const a = raw(x, 1, { log: (m) => said.push(m) });
    a.letIn();
    const got: ControlMessage[] = [];
    a.onMessage((m) => got.push(m));
    const mux = Protomux.from(y);
    const control = mux.createChannel({ protocol: 'kuraa/control/1' })!;
    const send = control.addMessage({ encoding: c.json, onmessage: () => undefined });
    control.open();
    send.send({ type: 'present', keys: ['not a key'] });
    send.send({ type: 'a later kind' });
    send.send({ type: 'present', keys: ['ab'.repeat(32)] });
    for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual([{ type: 'present', keys: ['ab'.repeat(32)] }]);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/a present message from 01010101… is not of its shape \(keys\.0: .*\): dropped/);
    expect(a.closed).toBe(false);
    a.close();
    y.destroy();
  });

  it('checks a room’s messages by their op, on the rooms channel', async () => {
    const said: string[] = [];
    const [x, y] = duplexPair();
    const conn = (s: typeof x, key: number) => Object.assign(s, { remotePublicKey: Buffer.alloc(32, key), publicKey: Buffer.alloc(32, 9 - key) }) as unknown as SwarmConnection;
    const a = new PeerLink(conn(x, 1), () => undefined);
    const b = new PeerLink(conn(y, 2), () => undefined, { log: (m) => said.push(m) });
    a.letIn();
    b.letIn();
    const got: ControlMessage[] = [];
    b.onMessage((m) => got.push(m));
    // Bytes said as text (not bytes on the channel): not an update.
    a.sendRoom({ type: 'room', op: 'update', key: 'k', update: 'AAEC', by: null });
    a.sendRoom({ type: 'room', op: 'update', key: 'k', update: new Uint8Array([1]), by: null });
    for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toHaveLength(1);
    expect([...bytesOf((got[0] as { update?: unknown }).update)]).toEqual([1]);
    expect(said.join('\n')).toMatch(/a room update message from .* is not of its shape \(update: .*\): dropped/);
    a.close();
    b.close();
  });

  it('says only the first few of a link that keeps sending them', async () => {
    const [x, y] = duplexPair();
    const said: string[] = [];
    const a = raw(x, 1, { log: (m) => said.push(m) });
    a.letIn();
    const got: ControlMessage[] = [];
    a.onMessage((m) => got.push(m));
    const mux = Protomux.from(y);
    const control = mux.createChannel({ protocol: 'kuraa/control/1' })!;
    const send = control.addMessage({ encoding: c.json, onmessage: () => undefined });
    control.open();
    for (let i = 0; i < 50; i++) send.send({ type: 'bye', reason: i });
    send.send({ type: 'refs' });
    for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual([{ type: 'refs' }]);
    expect(said).toHaveLength(5);
    expect(said[4]).toMatch(/\(more from it not said\)$/);
    a.close();
    y.destroy();
  });

  it('holds reading once the bytes waiting to be taken pass what may wait, however few the messages, and takes them all in turn', async () => {
    const [a, b] = linked();
    let release!: () => void;
    const blocked = new Promise<void>((r) => (release = r));
    const got: string[] = [];
    a.serve(async (m) => {
      if (!got.length) await blocked;
      got.push(Object.keys((m as { heads?: Record<string, string> }).heads ?? {})[0]!);
    }, () => undefined);
    // Six of 9 MB: past 32 MB waiting, held, with far fewer than HOLD_AT (64) messages.
    for (let i = 0; i < 6; i++) b.send({ type: 'refs', heads: { [`m${i}`]: 'x'.repeat(9 * 1024 * 1024) } });
    const state = a as unknown as { held: boolean; waiting: number; waitingBytes: number };
    for (let i = 0; i < 200 && !state.held; i++) await new Promise((r) => setTimeout(r, 10));
    expect(state.held).toBe(true);
    expect(state.waiting).toBeLessThan(6);
    expect(a.closed).toBe(false);
    release();
    for (let i = 0; i < 500 && got.length < 6; i++) await new Promise((r) => setTimeout(r, 10));
    expect(got).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
    expect(state.waitingBytes).toBe(0);
    expect(state.held).toBe(false);
    a.close();
    b.close();
  });
});
