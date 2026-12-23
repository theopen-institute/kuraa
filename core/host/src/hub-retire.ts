// This hub's person retiring their identity into another of theirs (docs/decisions/1010-an-identity-retired-without-a-new-rule.md):
// what would happen, said first (plan); the act (retire), in which their identity's key signs all of it at once, asked
// for once: each workspace they own handed to the other, their word in each of the rest that they go on as the other,
// their role on each server, and this device's own key let go of; then, workspace by workspace, for as long as it
// takes, what is left (goOn): the other in with their place, everything here held there too, and this identity gone from
// it. Once none is left, this device signs out of the identity and deletes its keys (0402).
//
// Nothing here ends the identity, nor is all of it one step: each look sees what is so already, and goes on from there.
// `retiring.json` beside their identity's file says what is left.
import { readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RetirePlan, RetiringShown, RetireWait } from '@kuraa-writer/core-routes';
import { HttpError } from './base/errors.js';
import { absent, isThereFollowing } from './base/files.js';
import { writePrivate } from './base/keys.js';
import { serialQueue } from './base/serial.js';
import { makeCopyOurs } from './copiedFolder.js';
import type { KeptHost } from './host-start.js';
import type { DeviceSource, Entry, PeopleOnHub } from './hub-types.js';
import { hasPlace, holdsIdentity, identityAct, IdentityKeyNeeded, WORKSPACE, type PersonKeys, type Peers, type Revoked, type Successor } from './peers/index.js';
import { repositoryAt } from './repositoryAt.js';
import { bringRepositoryIn } from './repositoryHome.js';
import { forgetDeviceKey } from './storedKeys.js';
import { carriedFrom, takenLine, type SuccessorHere, type TakenServer } from './takenOver.js';

const FILE = 'retiring.json';
/** How often it is looked at what is left; and while only admins are waited for. */
const LOOK_MS = 5_000;
const LOOK_ADMIN_MS = 30_000;
/** How long, at most, those connected are given to hold that this identity left a workspace. */
const REACH_MS = 15_000;
/** The most an answer to the other device may be: what one message of a pairing carries. */
const MOST_ANSWER = 11 * 1024 * 1024;

/** A workspace still to go on with. */
interface Item {
  id: string;
  name: string;
  /** `place`: its place passes, or is asked for; `folder`: only its folder, synced with no one; `leaves`: left, as they said, its place to no one. */
  how: 'place' | 'folder' | 'leaves';
  /** Its folder, once it is off this list and on its way to someone signed in here. */
  dir?: string;
  /** The act could not do its part here: to be tried again by them. */
  failed?: true;
}

/** What is left of a retirement. */
interface Retiring {
  to: { id: string; name: string };
  /** The successor's folder, signed in on this device; none: on another device. */
  folder?: string;
  at: number;
  items: Item[];
  /** Servers their role could not be passed on, to be tried again by them. */
  servers: { key: string; name: string }[];
  /** What is done, or stays as they said: any workspace not among these or `items` came since. */
  settled: string[];
  /** This device's key let go of, signed in the act; none where a server is told instead. */
  revocation?: Revoked;
  /** Stopped, but for the folders on their way: not signed out after them. */
  stopped?: true;
}

/** Who is retired into, as asked: someone signed in on this device, by folder; or whose words were typed here, by their device's key. */
export interface RetireInto { folder?: string; key?: string }

export interface HubRetirePort {
  readonly personFile: string;
  readonly keys: PersonKeys;
  people(): PeopleOnHub | undefined;
  readonly hosts: ReadonlyMap<string, KeptHost>;
  entries(): Entry[];
  opened(): Promise<void>;
  sourceOf(e: Entry): Promise<DeviceSource | null>;
  /** A workspace off this hub's list, its folder left; or closed and opened again. */
  remove(id: string): Promise<unknown>;
  reopen(id: string): Promise<void>;
  /** Your workspaces on other devices of yours alone. */
  elsewhere(): Promise<{ id: string; name: string; on: string[] }[]>;
  /** Your servers where you have a role, and whether each answers now; your role on one passed on, in the act in hand. */
  servers(): Promise<TakenServer[]>;
  reached(serverKey: string): Promise<boolean>;
  passServer(s: TakenServer, to: Successor): Promise<void>;
  knownKeys(id: string): Promise<string[]>;
  closing(): boolean;
  log(m: string): void;
}

const KEPT_BY_SERVER = 'Your identity key is on a server. Move it to this device first, under Your devices, then retire it here.';

export class HubRetire {
  constructor(private readonly p: HubRetirePort) {}

  /** Those whose words were typed here, by their device's key, until the retirement or the hub's close. */
  private readonly met = new Map<string, Successor>();
  /** What each workspace left waited for at the last look, by its id here. */
  private readonly waits = new Map<string, RetireWait>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** One change to what is left at a time: the act, a look, a stop. */
  private readonly inTurn = serialQueue();
  private leaving = false;

  private get file(): string {
    return join(dirname(this.p.personFile), FILE);
  }

  private async read(): Promise<Retiring | null> {
    const text = await readFile(this.file, 'utf8').catch((e) => absent(e, null));
    return text === null ? null : (JSON.parse(text) as Retiring);
  }

  private async write(r: Retiring): Promise<void> {
    await writePrivate(this.file, JSON.stringify(r));
  }

  /** Whoever another device's words said, for the plan and the act to follow. */
  meet(s: Successor): void {
    this.met.set(s.key, s);
  }

  /** Someone else's hub signed in on this device, by folder. */
  private async here(folder: string): Promise<SuccessorHere> {
    const h = await this.p.people()?.successorHere?.(folder);
    if (!h) throw new HttpError(404, 'They are not signed in on this device now. Sign them in, then try again.');
    return h;
  }

  private async successor(into: RetireInto): Promise<Successor> {
    const s = into.folder !== undefined ? await (await this.here(into.folder)).said() : into.key !== undefined ? this.met.get(into.key) : undefined;
    if (!s) throw new HttpError(404, 'Show the words again on the other device, and type them here.');
    const me = await this.p.keys.readPerson();
    if (s.vouched.id === me?.id) throw new HttpError(400, 'That is this identity itself. Choose another.');
    const r = await this.read();
    if (r && r.to.id !== s.vouched.id) throw new HttpError(409, `You are retiring into ${r.to.name}. Stop that first.`);
    return s;
  }

  /** This identity, its key on this device: the one it may be retired by. */
  private async mine() {
    const p = await this.p.keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!holdsIdentity(p)) {
      const { readAccount } = await import('./serverAccount.js');
      if (await readAccount(this.p.keys.file)) throw new HttpError(409, KEPT_BY_SERVER);
      throw new IdentityKeyNeeded('Your identity key is on another device of yours. Retire it there.');
    }
    return p;
  }

  private peersOf(id: string): Peers | null {
    return this.p.hosts.get(id)?.host.peers ?? null;
  }

  /** What retiring into them would do, workspace by workspace, before any of it is done. */
  async plan(into: RetireInto): Promise<RetirePlan> {
    const s = await this.successor(into);
    const p = await this.mine();
    await this.p.opened();
    const to = s.vouched.id;
    const workspaces: RetirePlan['workspaces'] = [];
    for (const e of this.p.entries()) {
      const w = { id: e.id, name: e.name, place: null, there: false };
      if (!this.p.hosts.has(e.id)) {
        workspaces.push({ ...w, stays: 'closed' });
        continue;
      }
      const peers = this.peersOf(e.id);
      // Synced with nothing yet: yours alone. Its folder passes to someone signed in here; for another device, syncing is
      // turned on as it is retired.
      if (!peers) {
        workspaces.push({ ...w, place: 'owner' });
        continue;
      }
      // One whose policy cannot be read is not taken for one with none: it stays, as they say, or is mended first.
      const policy = await peers.node.identity.policy().catch((x: Error) => (this.p.log(`[${e.id}] who is in it could not be read: ${x.message}`), null));
      if (!policy) workspaces.push({ ...w, stays: 'closed' });
      // No policy to pass a place by: only its folder says it is yours, which passes to someone signed in here.
      else if (!policy.founded) workspaces.push({ ...w, ...(into.folder !== undefined ? {} : { stays: 'only-here' as const }) });
      else {
        const there = !!policy.role(to);
        const place = policy.isOwner(p.id) ? 'owner' as const : policy.role(p.id);
        // Left already, the other in it: nothing to say of it.
        if (!place && there) continue;
        workspaces.push({ ...w, there, place, ...(!place ? { stays: 'out' as const } : place !== 'owner' && !hasPlace(policy, p.id, to) ? { asks: true as const } : {}) });
      }
    }
    const [elsewhere, servers, keys, own] = await Promise.all([this.p.elsewhere(), this.p.servers(), this.p.knownKeys(p.id), this.p.keys.signingKey()]);
    return {
      to: { id: to, name: s.vouched.name }, workspaces, elsewhere,
      servers: await Promise.all(servers.map(async (x) => ({ key: x.line.key, name: x.line.name, role: x.role, ...((await this.p.reached(x.line.key)) ? {} : { stays: 'unreached' as const }) }))),
      devices: keys.filter((k) => k !== own.publicKey.toString('hex')).length,
    };
  }

  /**
   * The act: everything signed at once, their presence asked for once. `leave`: the workspaces they said stay behind,
   * each that the plan says cannot pass on, one not said refused before anything is done; and of those an admin is asked
   * about, the ones to leave without asking. A workspace or server that fails keeps to itself, and is said (shown). Then
   * what is here on its way: to someone signed in on this device, or, by the line given back, which answers its words,
   * to another device.
   */
  retire(into: RetireInto, leave: readonly string[]): Promise<{ answer: string | null }> {
    return this.inTurn(async () => {
      const s = await this.successor(into);
      const p = await this.mine();
      await this.p.opened();
      // Every workspace here as it is retired is passed on (items) or stays as it is; only one that comes after is new.
      const listed = this.p.entries().map((e) => e.id);
      const plan = await this.plan(into);
      const stay = [...plan.workspaces.filter((w) => w.stays), ...plan.elsewhere, ...plan.servers.filter((x) => x.stays).map((x) => ({ id: x.key, name: x.name }))];
      const unsaid = stay.filter((w) => !leave.includes(w.id));
      if (unsaid.length) throw new HttpError(409, `Say first what is to become of ${unsaid.map((w) => `“${w.name}”`).join(', ')}`);
      const to = { id: s.vouched.id, name: s.vouched.name };
      const servers = (await this.p.servers()).filter((x) => !leave.includes(x.line.key));
      // Someone here whose settings are not open could be given nothing: asked before anything is signed.
      const here = into.folder !== undefined ? await this.here(into.folder) : null;
      const items = plan.workspaces.filter((w) => !w.stays).map((w): Item => ({ id: w.id, name: w.name, how: !w.place || (here && !this.peersOf(w.id)) ? 'folder' : w.asks && leave.includes(w.id) ? 'leaves' : 'place' }));
      // Synced with nothing until now: the other device could copy none of it.
      if (!here) for (const w of items) await this.p.hosts.get(w.id)?.host.peersForInvites();
      // Made once before anything is signed too: one too large for a message is refused while nothing has passed.
      if (!here) await this.answer(p, items, servers);
      const failed: Retiring['servers'] = [];
      const revocation = await identityAct(`retire your identity, “${to.name}” taking its place`, async () => {
        for (const w of items) {
          if (w.how !== 'place') continue;
          try {
            await this.peersOf(w.id)!.goOnAs(s, { handover: (ask) => this.p.keys.handoverWord(ask, p), goesOn: (ask) => this.p.keys.goesOnWord(ask, p) });
          } catch (e) {
            this.p.log(`[${w.id}] your place not passed on: ${(e as Error).message}`);
            w.failed = true;
          }
        }
        for (const x of servers) {
          await this.p.passServer(x, s).catch((e: Error) => {
            this.p.log(`${x.line.name}: your role there not passed on: ${e.message}`);
            failed.push({ key: x.line.key, name: x.line.name });
          });
        }
        return this.p.keys.ownRevocation();
      }, { t: 'retire', name: to.name, to: to.id });
      // With what the act put on record in each workspace, which the other device is let in by.
      const answer = here ? null : await this.answer(p, items, servers);
      const was = await this.read();
      await this.write({
        to, ...(into.folder !== undefined ? { folder: into.folder } : {}), at: Date.now(), items: [...(was?.items.filter((w) => w.dir) ?? []), ...items], servers: failed,
        settled: [...new Set([...listed, ...plan.workspaces.filter((w) => w.stays).map((w) => w.id)])].filter((id) => !items.some((w) => w.id === id)), ...(revocation ? { revocation } : {}),
      });
      this.waits.clear();
      this.met.clear();
      await here?.keepServers(servers.filter((x) => !failed.some((f) => f.key === x.line.key)), p.name);
      this.p.log(`your identity is being retired into ${to.name}: ${items.length} workspaces to pass on (1010)`);
      return { answer };
    });
  }

  /** What another device is answered with: each workspace as it is copied, their servers, settings and credentials. */
  private async answer(p: { id: string; name: string }, items: Item[], servers: TakenServer[]): Promise<string> {
    const passing = new Set(items.filter((w) => w.how === 'place').map((w) => w.id));
    const workspaces: DeviceSource[] = [];
    for (const e of this.p.entries()) {
      const src = passing.has(e.id) ? await this.p.sourceOf(e) : null;
      // Found as any device is: never by the address it takes connections on here.
      if (src) workspaces.push({ workspace: src.workspace, from: { key: src.from.key, name: src.from.name }, name: src.name });
    }
    const { carried, left } = await carriedFrom(dirname(this.p.personFile));
    for (const t of left) this.p.log(`your theme ${t} is too large to be passed on with the rest: export it here, and import it there`);
    const line = takenLine({ from: { id: p.id, name: p.name }, workspaces, servers, carried });
    if (line.length > MOST_ANSWER) throw new HttpError(413, 'Your workspaces are too large to pass on in one go. Sign the other identity in on this device, and retire into it here.');
    return line;
  }

  /** What is left of this identity's retirement, and what each waits for; null where it is not being retired. */
  async shown(): Promise<RetiringShown | null> {
    const r = await this.read();
    if (!r || r.stopped) return null;
    return {
      to: r.to,
      waiting: [
        ...r.items.map((w) => ({ id: w.id, name: w.name, why: this.waits.get(w.id) ?? ('way' as const) })),
        ...r.servers.map((x) => ({ id: x.key, name: x.name, why: 'again' as const })),
        ...(await this.since(r)).map((w) => ({ id: w.id, name: w.name, why: 'again' as const })),
      ],
    };
  }

  /** The workspaces here that came since the act: to be retired from too, by them, before the identity's keys go. */
  private async since(r: Retiring): Promise<Entry[]> {
    const known = new Set([...r.settled, ...r.items.map((w) => w.id)]);
    return this.p.entries().filter((e) => !known.has(e.id));
  }

  /** Gone on with as the hub starts, and as a retirement was answered. */
  async start(): Promise<void> {
    if (await this.read()) this.lookIn(0);
  }

  close(): void {
    clearTimeout(this.timer);
    this.met.clear();
  }

  private lookIn(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.look().catch((e: Error) => {
      this.p.log(`retiring your identity: ${e.message}`);
      if (!this.p.closing()) this.lookIn(LOOK_ADMIN_MS);
    }), ms);
    this.timer.unref?.();
  }

  /**
   * The asks taken back (1010): their identity goes on as itself wherever an admin has not answered. What has passed on
   * stays so, and this device stays signed in.
   */
  stop(): Promise<void> {
    return this.inTurn(async () => {
      const r = await this.read();
      if (!r) return;
      const asked = r.items.flatMap((w) => (w.how === 'place' && !w.dir ? [this.peersOf(w.id)].filter((x) => x !== null) : []));
      if (asked.length) {
        const p = await this.mine();
        await identityAct('go on as yourself in your workspaces', async () => {
          for (const peers of asked) await peers.goOnAsMyself((ask) => this.p.keys.goesOnWord(ask, p));
        });
      }
      const items = r.items.filter((w) => w.dir);
      if (items.length) await this.write({ ...r, items, servers: [], stopped: true });
      else await rm(this.file, { force: true });
      this.p.log(`no longer retiring your identity into ${r.to.name}`);
    });
  }

  /** Each workspace left gone on with; signed out once there is none. */
  private look(): Promise<void> {
    return this.inTurn(async () => {
      if (this.leaving || this.p.closing()) return;
      let r = await this.read();
      if (!r) return;
      const here = r.folder !== undefined ? ((await this.p.people()?.successorHere?.(r.folder)) ?? null) : null;
      // Signed out meanwhile: gone on with once they are signed in here again.
      if (r.folder === undefined || here) {
        for (const w of [...r.items]) {
          if (this.p.closing()) return;
          const why = await this.goOn(r, w, here).catch((e: Error) => (this.p.log(`[${w.id}] not passed on yet: ${e.message}`), 'way' as const));
          if (why) this.waits.set(w.id, why);
          else {
            r = { ...r, items: r.items.filter((x) => x.id !== w.id), settled: [...r.settled, w.id] };
            await this.write(r);
          }
        }
        if (!r.items.length && r.stopped) return void (await rm(this.file, { force: true }));
        if (!r.items.length && !r.servers.length && !(await this.since(r)).length) return this.signOut(r, here);
      }
      this.lookIn(r.items.some((w) => this.waits.get(w.id) === 'way') ? LOOK_MS : LOOK_ADMIN_MS);
    });
  }

  /** What is left to do of one workspace, as far as it goes now: null once done, else what it waits for. */
  private async goOn(r: Retiring, w: Item, here: SuccessorHere | null): Promise<RetireWait | null> {
    if (w.dir) return this.handFolder(w, w.dir, here!);
    const e = this.p.entries().find((x) => x.id === w.id);
    // Taken off the list here meanwhile, by them.
    if (!e) return null;
    const host = this.p.hosts.get(w.id)?.host;
    if (!host) return 'closed';
    const peers = host.peers;
    if (w.how === 'folder' || !peers) return here ? this.passFolder(r, w, e.dir, here) : null;
    const at = w.how === 'place' ? await peers.goingOnAs(r.to.id) : (await peers.node.policy()).policy.groups.get(WORKSPACE)?.has((await this.mine()).id) ? 'ready' : 'gone';
    if (at === 'admin') return w.failed ? 'again' : 'admin';
    if (at === 'way') return 'way';
    // Taken out here before the other was in: nothing of it is theirs, and its folder stays.
    const there = !!(await peers.node.policy()).policy.role(r.to.id);
    if (at === 'gone' && !there) return null;
    // Someone here who has it in no folder of their own takes this one, with all that is in it.
    const whole = w.how === 'place' && here && !(await here.held([peers.node.ws.id])).size;
    await host.serial((turn) => host.commitAll(turn));
    if (at === 'ready') {
      if (!whole) {
        const theirs = w.how === 'leaves' || [...(await peers.node.identity.devices()).in.values()].some((d) => d.person === r.to.id);
        // Held by a device that stays: not by another of this identity's alone, which is out as it leaves.
        if (!theirs || (await peers.onlyHere((await this.mine()).id)).length) return 'way';
      }
      const before = await peers.recordsNow();
      await peers.leave();
      await peers.reachedSince(before, REACH_MS);
      this.p.log(`[${w.id}] left, ${w.how === 'place' ? `${r.to.name} in your place` : 'as you said'} (1010)`);
    }
    if (whole) return this.passFolder(r, w, e.dir, here);
    // As one they are out of, from here on.
    await this.p.reopen(w.id);
    return null;
  }

  /** A folder on its way to someone signed in here: off this list first, said in what is left, for a stop between to go on from. */
  private async passFolder(r: Retiring, w: Item, dir: string, here: SuccessorHere): Promise<null> {
    w.dir = dir;
    await this.write(r);
    return this.handFolder(w, dir, here);
  }

  /**
   * A folder theirs: off this list, its history back in it, out of this person's own, and this device's key in it let go
   * of, as their device there is another; then on their list.
   */
  private async handFolder(w: Item, dir: string, here: SuccessorHere): Promise<null> {
    if (await here.lists(dir)) return null;
    if (this.p.entries().some((e) => e.id === w.id && e.dir === dir)) await this.p.remove(w.id);
    if (!isThereFollowing(dir)) return null;
    await bringRepositoryIn(dir);
    await forgetDeviceKey(join(await repositoryAt(dir).gitDir(), 'kuraa'));
    await makeCopyOurs(dir, 'device');
    await here.takeFolder({ name: w.name, dir });
    return null;
  }

  /** The end of it: what is their own carried to someone signed in here, and this device signed out of the identity. */
  private async signOut(r: Retiring, here: SuccessorHere | null): Promise<void> {
    const people = this.p.people();
    const p = await this.p.keys.readPerson();
    if (here && p) await here.takeOver({ from: { id: p.id, name: p.name }, folder: people!.folder });
    this.p.log(`your identity is retired into ${r.to.name}, and in no workspace here: signing out of it on this device (1010)`);
    this.leaving = true;
    // One person alone on this device (a development host): nothing to sign out to.
    if (!people) return;
    // Not waited for: it closes this hub.
    void people.switchTo(here && !people.alongside ? r.folder! : null, { deleteKeys: true, ...(r.revocation ? { revocation: r.revocation } : {}) })
      .catch((e: Error) => {
        this.leaving = false;
        this.p.log(`could not sign out of the retired identity: ${e.message}`);
        this.lookIn(LOOK_ADMIN_MS);
      });
  }
}
