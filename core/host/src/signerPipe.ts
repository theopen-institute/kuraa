// The signer apart from the host (0743, step 2): the desktop app's, or the program a server's host is started by (step
// 3), asked over the channel the host was started with (core/signer/src/channel.rs), each ask answered before the next is
// sent. The host blocks on it (fs.readSync): Hypercore seals a block without waiting, and each answer is a few
// microseconds away. The asks and their frames are core/signer/src/wire.rs's.
import { closeSync, openSync, readSync, writeSync } from 'node:fs';
import { programsHere } from './programs.js';
import { SignRefused, type BlockSeal, type KeyKind, type OpenedFor, type Role, type SignedLog, type SignerBackend } from './signerCore.js';

const OK = 0;
const REFUSED = 1;
const NO = 2;

const OP = { adopt: 1, forget: 2, sign: 3, open: 4, epochMake: 5, epochSealBack: 6, epochOpenBack: 7, lockboxSeal: 8, lockboxOpen: 9, blockSeal: 10, blockOpen: 11, hello: 12, holdFile: 13, makeFile: 14, signed: 15 } as const;

/** Said where the signer cannot be reached, or has gone: nothing the host signs or opens can be done without it. */
export class SignerGone extends Error {}

/** A moment's wait, where a channel would block (EAGAIN): the host's thread has nothing else to do until it answers. */
let cell: Int32Array | undefined;
const pause = () => Atomics.wait((cell ??= new Int32Array(new SharedArrayBuffer(4))), 0, 0, 1);

const again = (e: unknown) => (e as { code?: string }).code === 'EAGAIN';

export class PipeSigner implements SignerBackend {
  /** The keys the host still holds that it has given to the signer, by their secret's buffer: given once each. */
  private readonly adopted = new WeakMap<Buffer, string>();
  /** Keys let go of since they were given: given again, where the host uses one again. */
  private readonly dropped = new Set<string>();

  /** `read`, `write`: the channel's fds (one, both ways, for Windows' named pipe). `token`: the first ask's, where given. */
  constructor(private readonly read: number, private readonly write: number, readonly kind: 'app' | 'program' | 'native', token?: string) {
    if (token) this.ask(OP.hello, [token]);
  }

  private writeAll(b: Buffer): void {
    for (let at = 0; at < b.length;) {
      try {
        at += writeSync(this.write, b, at, b.length - at);
      } catch (e) {
        if (!again(e)) throw new SignerGone(`The signer could not be asked: ${(e as Error).message}`, { cause: e });
        pause();
      }
    }
  }

  private readExact(n: number): Buffer {
    const b = Buffer.allocUnsafe(n);
    for (let at = 0; at < n;) {
      let got: number;
      try {
        // From where it is: -1, as Node and Bare both take it (Bare's takes no null).
        got = readSync(this.read, b, at, n - at, -1);
      } catch (e) {
        if (!again(e)) throw new SignerGone(`The signer did not answer: ${(e as Error).message}`, { cause: e });
        pause();
        continue;
      }
      if (got === 0) throw new SignerGone('The signer is gone.');
      at += got;
    }
    return b;
  }

  /** An ask, answered: its fields; null where the answer is no (it did not open); SignRefused where it is refused. */
  private ask(op: number, fields: (Buffer | string)[]): Buffer[] | null {
    const parts = fields.map((f) => (typeof f === 'string' ? Buffer.from(f) : f));
    const frame = Buffer.allocUnsafe(4 + 1 + parts.reduce((n, p) => n + 4 + p.length, 0));
    frame.writeUInt32LE(frame.length - 4, 0);
    frame[4] = op;
    let at = 5;
    for (const p of parts) {
      frame.writeUInt32LE(p.length, at);
      p.copy(frame, at + 4);
      at += 4 + p.length;
    }
    this.writeAll(frame);
    const answer = this.readExact(this.readExact(4).readUInt32LE(0));
    const out: Buffer[] = [];
    for (let i = 1; i < answer.length;) {
      const len = answer.readUInt32LE(i);
      out.push(answer.subarray(i + 4, i + 4 + len));
      i += 4 + len;
    }
    if (answer[0] === OK) return out;
    if (answer[0] === NO) return null;
    if (answer[0] === REFUSED) throw new SignRefused(out[0]?.toString() ?? 'Refused.');
    throw new SignerGone(`The signer answered in a way the host does not know (${answer[0]}).`);
  }

  private one(op: number, fields: (Buffer | string)[]): Buffer {
    const out = this.ask(op, fields);
    if (!out?.[0]) throw new SignerGone('The signer gave no answer.');
    return out[0];
  }

  adopt(kind: KeyKind, secret: Buffer, publicKey?: Buffer): string {
    const had = this.adopted.get(secret);
    if (had && !this.dropped.has(had)) return had;
    const key = this.one(OP.adopt, [kind, secret, publicKey ?? Buffer.alloc(0)]).toString();
    this.adopted.set(secret, key);
    this.dropped.delete(key);
    return key;
  }

  forget(kind: KeyKind, key: string): void {
    this.ask(OP.forget, [kind, key]);
    this.dropped.add(key);
  }

  sign(role: Role, key: string, message: Buffer): Buffer {
    return Buffer.from(this.one(OP.sign, [role, key, message]));
  }

  open(box: string, sealed: Buffer, purpose: OpenedFor): Buffer | null {
    const out = this.ask(OP.open, [box, sealed, purpose]);
    return out?.[0] ? Buffer.from(out[0]) : null;
  }

  epochMake(workspace: string, space: string): string {
    return this.one(OP.epochMake, [workspace, space]).toString();
  }

  epochSealBack(later: string, earlier: string, ad: Buffer): Buffer {
    return Buffer.from(this.one(OP.epochSealBack, [later, earlier, ad]));
  }

  epochOpenBack(later: string, sealedBack: Buffer, ad: Buffer, workspace: string, space: string, earlier: string): boolean {
    return this.ask(OP.epochOpenBack, [later, sealedBack, ad, workspace, space, earlier]) !== null;
  }

  lockboxSeal(epoch: string, forKey: string): Buffer {
    return Buffer.from(this.one(OP.lockboxSeal, [epoch, forKey]));
  }

  lockboxOpen(box: string, sealed: Buffer, workspace: string, space: string, epoch: string): boolean {
    return this.ask(OP.lockboxOpen, [box, sealed, workspace, space, epoch]) !== null;
  }

  blockSeal(epoch: string, place: Buffer, body: Buffer): BlockSeal {
    const out = this.ask(OP.blockSeal, [epoch, place, body]);
    if (!out || out.length !== 3 || out[0]!.length !== body.length) throw new SignerGone('The signer gave no sealed block.');
    out[0]!.copy(body);
    return { nonce: Buffer.from(out[1]!), tag: Buffer.from(out[2]!) };
  }

  holdFile(path: string, kind: KeyKind, publicKey: string): boolean | null {
    const out = this.ask(OP.holdFile, [path, kind, publicKey]);
    return out ? out[0]?.toString() === '1' : null;
  }

  signed(): SignedLog | null {
    try {
      const out = this.ask(OP.signed, []);
      return out?.[0] ? (JSON.parse(out[0].toString()) as SignedLog) : null;
    } catch (e) {
      // TRANSITION(0743, until 0.31): an app signer from before step 5
      // An app from before step 5 keeps no log: it refuses the ask.
      if (e instanceof SignRefused) return null;
      throw e;
    }
  }

  makeFile(path: string, kind: KeyKind, format: number, replace: boolean): string | null {
    const out = this.ask(OP.makeFile, [path, kind, String(format), replace ? '1' : '0']);
    return out?.[0] ? out[0].toString() : null;
  }

  blockOpen(epoch: string, place: Buffer, body: Buffer, seal: BlockSeal): boolean {
    const out = this.ask(OP.blockOpen, [epoch, place, body, seal.nonce, seal.tag]);
    if (!out?.[0] || out[0].length !== body.length) return false;
    out[0].copy(body);
    return true;
  }
}

/**
 * The signer this host was started with, from its environment (channel.rs): the two fds of a Mac's or Linux's, opened
 * again here so that nothing the host starts has them (an iPhone's, as they are); Windows' named pipe and its token. Null where it was started
 * with none (the signer inside the host then answers). Its environment's names are taken out, for what it starts.
 */
export function signerGiven(env: Record<string, string | undefined> = process.env): PipeSigner | null {
  const kind = env.KURAA_SIGNER === 'program' ? 'program' : 'app';
  const fds = env.KURAA_SIGNER_FDS;
  const pipe = env.KURAA_SIGNER_PIPE;
  const token = env.KURAA_SIGNER_TOKEN;
  for (const name of ['KURAA_SIGNER', 'KURAA_SIGNER_FDS', 'KURAA_SIGNER_PIPE', 'KURAA_SIGNER_TOKEN']) delete env[name];
  if (pipe) {
    try {
      const fd = openSync(pipe, 'r+');
      return new PipeSigner(fd, fd, kind, token);
    } catch (e) {
      throw new SignerGone(`The signer this host was started with could not be reached: ${(e as Error).message}`, { cause: e });
    }
  }
  if (!fds) return null;
  const [read, write] = fds.split(',').map(Number);
  if (!Number.isInteger(read) || !Number.isInteger(write)) throw new SignerGone(`The signer's channel is not two fds: ${fds}`);
  const again = (fd: number, flags: 'r' | 'w'): number => {
    // Where no program starts (an iPhone's host, in a thread of the app's: step 4), none could be given them: kept as
    // they are, the app's to close as the host goes.
    if (!programsHere()) return fd;
    for (const at of [`/dev/fd/${fd}`, `/proc/self/fd/${fd}`]) {
      try {
        const opened = openSync(at, flags);
        closeSync(fd);
        return opened;
      } catch {
        // Not there (Linux names it the other way), or not opened again: tried next.
      }
    }
    return fd;
  };
  return new PipeSigner(again(read!, 'r'), again(write!, 'w'), kind);
}
