// What happens to people and servers now and then (dev/people), one in the evening of each day: someone new comes, a
// second device, a role changed, someone taken out, every device lost and an identity recovered, a server down. Each is
// played through the page as its people would, and says what must come of it; what does not is a finding. An episode
// leaves the world as it found it, but for the time that passed: who came goes again.
import type { Person, Shared } from './cast.js';
import type { Body, Said } from './world.js';
import type { Rng } from './words.js';
import type { Shape } from '../netsim/net.js';
import type { Run } from '../netsim/proc.js';

export interface Stage {
  r: Rng;
  token: string;
  body(name: string): Body | null;
  arrive(p: Person, how?: 'web' | 'app' | 'browser'): Promise<Body>;
  depart(b: Body): Promise<void>;
  recount(): Promise<void>;
  /** Someone taken with their device to another network, and on it. */
  go(b: Body, place: string): Promise<void>;
  /** An act that ought to work: a finding where it does not. */
  act(b: Body, what: string, args?: Record<string, unknown>): Promise<Said>;
  /** One the episode cannot go on without. */
  must(b: Body, what: string, args?: Record<string, unknown>): Promise<Said>;
  /** One that may be refused, or must be: no finding by itself. */
  attempt(b: Body, what: string, args?: Record<string, unknown>): Promise<Said>;
  found(kind: string, who: string, what: string, more?: Record<string, unknown>): Promise<void>;
  say(what: string, said?: string): void;
  /** The server with accounts; one by its name; all of them. */
  server: Place;
  serverOf(name: string): Place;
  servers: Place[];
  /** These on, others sent off where there must be room, and room kept for `spare` more. */
  seat(names: string[], spare?: number): Promise<void>;
  off(b: Body): Promise<void>;
  comeOn(b: Body): Promise<void>;
  /** Someone let in a workspace, with all their devices, or out of it: what the watch goes by. */
  isIn(person: string, workspace: string): void;
  isOut(person: string, workspace: string): void;
  readBy(workspace: string, folder: string | null, who: string[]): void;
  readersOf(workspace: string, folder?: string | null): Set<string>;
  bodies(): Body[];
  /** A server's line made poor, or as it was. */
  slow(place: string, shape: Shape | null): void;
  devicesOf(person: string): Body[];
  workspaces: Shared[];
  /** The passcode the server mailed to an address, once it has come. */
  passcode(email: string): Promise<string>;
  /** Wait until all devices have the same files; what still differs after so long. */
  agree(seconds: number): Promise<string[]>;
  /** Wait until one device has of a workspace all that another has now, others writing on; what it still lacks after so long. */
  catchesUp(b: Body, from: Body, workspace: string, seconds: number): Promise<string[]>;
  /** Whether a sentence is anywhere on someone's device. */
  holds(who: string, mark: string): boolean;
}
/** A server of the sim's. */
export interface Place {
  name: string;
  command(...args: string[]): Promise<{ run: Run; lines: string[] }>;
  join(link: string, name: string): Promise<void>;
  stop(): Promise<void>;
  crash(): Promise<void>;
  start(): Promise<void>;
  plug(yes: boolean): void;
}
export interface Episode {
  name: string;
  about: string;
  /** Who must be on for it, and how many devices it brings. */
  needs?: string[];
  brings?: number;
  play(s: Stage): Promise<void>;
  /** The world put right after one that broke off. */
  clear?(s: Stage): Promise<void>;
}

const BOOK = 'Harbour book';
export const guest = (name: string, home = 'cafe', person = name, size: Person['size'] = 'desk'): Person => ({ name, person, engine: 'chromium', size, home, away: home, habits: { write: 1 }, mishaps: { lid: 0, travel: 0, offline: 0, quit: 0, crash: 0 } });
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const who = (s: Stage, name: string): Body => {
  const b = s.body(name);
  if (!b) throw new Error(`${name} is not here`);
  return b;
};
const gone = (...names: string[]) => async (s: Stage) => {
  for (const n of names) {
    const b = s.body(n);
    if (b) await s.depart(b);
    if (s.readersOf(BOOK).has(n)) s.isOut(n, BOOK);
  }
};
/** Ana's pages at the book: where most of it happens. */
async function atBook(s: Stage, b: Body): Promise<void> {
  await s.attempt(b, 'switchWorkspace', { to: BOOK });
}
/** Whether a sentence comes to someone's device within so long. */
export async function comes(s: Stage, to: string, mark: string, seconds: number): Promise<boolean> {
  for (let i = 0; i < seconds; i++) {
    if (s.holds(to, mark)) {
      s.say('a sentence came', `to ${to}'s device in ${i} s`);
      return true;
    }
    await sleep(1_000);
  }
  return false;
}
export async function mustAgree(s: Stage, after: string, seconds = 90): Promise<void> {
  await s.recount();
  const differs = await s.agree(seconds);
  if (differs.length) await s.found('devices-differ', 'episode', `${after}, ${seconds} seconds later: ${differs.slice(0, 5).join('; ')}`, { differs });
}
async function join(s: Stage, from: Body, b: Body): Promise<void> {
  await atBook(s, from);
  const { made } = await s.must(from, 'invite');
  await s.must(b, 'join', { link: made });
  s.isIn(b.person, BOOK);
}
/** The words a server shows to be paired with, its command still waiting for them. */
async function serverWords(s: Stage): Promise<{ words: string; run: Run }> {
  const { run, lines } = await s.server.command('pair');
  const line = await run.waitFor(/(?:^|\s)[a-z]+ [a-z]+ [a-z]+ [a-z]+\s*$/, 60_000);
  const words = line && /([a-z]+ [a-z]+ [a-z]+ [a-z]+)\s*$/.exec(line)?.[1];
  if (!words) throw new Error(`the server showed no words: ${lines.slice(-4).join(' / ')}`);
  return { words, run };
}

let paired = false;
let tabletsSeen = 0;
/** Ana's recovery key, once she has saved it. */
let key: string | null = null;

export const episodes: Episode[] = [
  {
    name: 'newcomer',
    about: 'Someone who never used Kuraa makes an identity, joins, writes, and leaves',
    needs: ['Ana'],
    brings: 1,
    async play(s) {
      const ana = who(s, 'Ana');
      const eli = await s.arrive(guest('Eli'));
      await s.must(eli, 'begin', { token: s.token, called: 'Eli' });
      await join(s, ana, eli);
      await mustAgree(s, 'Eli joined');
      const [mine] = (await s.must(eli, 'newDocument')).wrote!;
      if (!(await comes(s, 'Ana', mine!, 60))) await s.found('not-synced', 'Eli', 'what a newcomer wrote did not come to Ana within a minute');
      await s.must(eli, 'leave');
      s.isOut('Eli', BOOK);
      const [after] = (await s.must(ana, 'write', { sentences: 1 })).wrote!;
      await sleep(15_000);
      if (s.holds('Eli', after!)) await s.found('out-but-reads', 'Eli', 'after leaving, their device still received what was written');
      await s.depart(eli);
      await mustAgree(s, 'Eli left');
    },
    clear: gone('Eli'),
  },
  {
    name: 'your-server',
    about: 'Ana pairs the server with her, by its words, and is its owner',
    needs: ['Ana'],
    async play(s) {
      if (paired) return s.say('paired already');
      // Not from the café, which lets no UDP through: words find no one there, as designed.
      const ana = who(s, 'Ana');
      if (ana.at === 'cafe') await s.go(ana, 'ana-home');
      const { words, run } = await serverWords(s);
      const { said } = await s.must(ana, 'pairServer', { words });
      paired = true;
      const code = await run.exited(60_000);
      if (code !== 0) await s.found('server-said', 'server', `the app says it is paired (${said}), and the server's command ${code === undefined ? 'still waits a minute later' : `ended ${code}`}: ${run.lines.slice(-2).join(' / ')}`);
      const { run: asked } = await s.server.command('people');
      await asked.exited(60_000);
      if (!asked.lines.some((l) => /Ana/.test(l) && /owner/i.test(l))) await s.found('server-said', 'server', `paired with Ana, the server's people are: ${asked.lines.join(' / ')}`);
    },
  },
  {
    name: 'second-device',
    about: 'Ana adds a tablet by its four words; both write; then she removes it',
    needs: ['Ana', 'Ben'],
    brings: 1,
    async play(s) {
      const ana = who(s, 'Ana');
      // On another network each time; where the two cannot meet by words, that is said, and she tries again at home. Never
      // the café, which lets no UDP through: words find no one there, as designed.
      const place = ['hotspot', 'ana-home', 'ben-home'][tabletsSeen++ % 3]!;
      if (ana.at === 'cafe') await s.go(ana, 'ana-home');
      let tablet = await s.arrive(guest('Tablet', place, 'Ana'));
      let { made } = await s.must(tablet, 'showWords', { token: s.token });
      const let_ = await s.attempt(ana, 'letDeviceIn', { words: made });
      s.say('a device added by words', `${ana.at} to ${place}: ${let_.ok ? `in ${Math.round(let_.ms / 1000)} s` : 'not let in'}`);
      if (!let_.ok) {
        await s.found('not-paired', 'Ana', `a new device on ${place} could not be added from ${ana.at} by its words: ${let_.said ?? ''}`);
        if (place === ana.at) throw new Error('not on one network either');
        await s.depart(tablet);
        tablet = await s.arrive(guest('Tablet', ana.at, 'Ana'));
        ({ made } = await s.must(tablet, 'showWords', { token: s.token }));
        await s.must(ana, 'letDeviceIn', { words: made });
      }
      await s.must(tablet, 'signedIn', { called: 'Ana’s tablet', workspaces: 1 });
      await sleep(10_000);
      await mustAgree(s, 'Ana’s tablet came in', 120);
      await atBook(s, tablet);
      await s.act(tablet, 'openDocument');
      const [t] = (await s.must(tablet, 'write', { sentences: 1 })).wrote!;
      if (!(await comes(s, 'Ben', t!, 60))) await s.found('not-synced', 'Tablet', 'what Ana wrote on her tablet did not come to Ben within a minute');
      await s.must(ana, 'removeDevice', { device: 'Tablet' });
      tablet.out.add(BOOK);
      await sleep(10_000);
      const [after] = (await s.must(ana, 'write', { sentences: 1 })).wrote!;
      await sleep(20_000);
      if (s.holds('Tablet', after!)) await s.found('out-but-reads', 'Tablet', 'a device its person removed still received what was written after');
      await s.depart(tablet);
      await mustAgree(s, 'the tablet was removed');
    },
    clear: gone('Tablet'),
  },
  {
    name: 'roles',
    about: 'Ana makes Ben an admin, who invites someone and takes them out; then he is a member again',
    needs: ['Ana', 'Ben'],
    brings: 1,
    async play(s) {
      const ana = who(s, 'Ana');
      const ben = who(s, 'Ben');
      await atBook(s, ana);
      await atBook(s, ben);
      await s.must(ana, 'setRole', { who: 'Ben', to: 'admin' });
      const fay = await s.arrive(guest('Fay', 'ana-home'));
      await s.must(fay, 'begin', { token: s.token, called: 'Fay' });
      await sleep(10_000);
      await join(s, ben, fay);
      await mustAgree(s, 'Fay joined by Ben’s link');
      await s.must(ben, 'takeOut', { who: 'Fay' });
      s.isOut('Fay', BOOK);
      await s.act(fay, 'toldOut');
      const [after] = (await s.must(ana, 'write', { sentences: 1 })).wrote!;
      await sleep(15_000);
      if (s.holds('Fay', after!)) await s.found('out-but-reads', 'Fay', 'someone taken out still received what was written after');
      await s.depart(fay);
      await s.must(ana, 'setRole', { who: 'Ben', to: 'member' });
      await mustAgree(s, 'Fay was taken out');
    },
    clear: async (s) => {
      await gone('Fay')(s);
      await s.attempt(who(s, 'Ana'), 'setRole', { who: 'Ben', to: 'member' });
    },
  },
  {
    name: 'revoked-link',
    about: 'A link revoked before it is used lets no one in, and says so',
    needs: ['Ana'],
    brings: 1,
    async play(s) {
      const ana = who(s, 'Ana');
      await atBook(s, ana);
      const { made } = await s.must(ana, 'invite');
      await s.must(ana, 'revokeLink');
      const gil = await s.arrive(guest('Gil', 'ben-home'));
      await s.must(gil, 'begin', { token: s.token, called: 'Gil' });
      const tried = await s.attempt(gil, 'join', { link: made });
      if (tried.ok) await s.found('let-in-by-a-revoked-link', 'Gil', 'a link revoked before it was used let someone in');
      else s.say('Gil was told', tried.said);
      await s.depart(gil);
    },
    clear: gone('Gil'),
  },
  {
    name: 'server-down',
    about: 'The server gone with no warning while all write, for a minute; then back',
    needs: ['Ana', 'Ben', 'Carla'],
    async play(s) {
      await s.server.crash();
      for (const n of ['Ana', 'Ben', 'Carla']) await s.act(who(s, n), 'write', { sentences: 1 });
      await sleep(45_000);
      await s.server.start();
      await mustAgree(s, 'the server came back', 120);
    },
    clear: (s) => s.server.start(),
  },
  {
    name: 'owner-hands-over',
    about: 'Ana hands the book to Ben, goes on writing as an admin, and is handed it back',
    needs: ['Ana', 'Ben', 'Carla'],
    async play(s) {
      const ana = who(s, 'Ana');
      const ben = who(s, 'Ben');
      await atBook(s, ana);
      await atBook(s, ben);
      await s.must(ana, 'setRole', { who: 'Ben', to: 'owner' });
      await sleep(15_000);
      await s.act(ana, 'write', { sentences: 1 });
      await s.act(who(s, 'Carla'), 'write', { sentences: 1 });
      await mustAgree(s, 'Ben became the owner');
      await s.must(ben, 'setRole', { who: 'Ana', to: 'owner' });
      await sleep(15_000);
      await mustAgree(s, 'Ana is the owner again');
    },
    // Handed back where it broke off between: refused where Ana has it still.
    clear: async (s) => void (await s.attempt(who(s, 'Ben'), 'setRole', { who: 'Ana', to: 'owner' })),
  },
  {
    name: 'browser-alone',
    about: 'Iris has only a browser: an account and a passkey on the server, which says no workspace has her in yet',
    needs: [],
    brings: 1,
    async play(s) {
      const iris = await s.arrive(guest('Iris', 'cafe'), 'browser');
      const email = `iris${Math.floor(s.r() * 1e6)}@sim.invalid`;
      await s.must(iris, 'askForAccount', { email });
      await s.must(iris, 'makeAccount', { code: await s.passcode(email), called: 'Iris' });
      // No workspace there has her in, so there is nothing to sign in to: said, not left waiting.
      const tried = await s.attempt(iris, 'signInAtServer');
      if (tried.ok || !/No workspace on Field server has you in yet/.test(tried.said ?? '')) await s.found('server-said', 'Iris', `with an account and in no workspace, signing in ${tried.ok ? 'went through' : `said: ${tried.said}`}`);
      await s.depart(iris);
    },
    clear: gone('Iris'),
  },
  {
    name: 'every-device-lost',
    about: 'Hal loses their only computer, and recovers on a new one with their recovery key',
    needs: ['Ana'],
    brings: 1,
    async play(s) {
      const ana = who(s, 'Ana');
      const hal = await s.arrive(guest('Hal', 'ana-home'));
      await s.must(hal, 'begin', { token: s.token, called: 'Hal' });
      await join(s, ana, hal);
      await mustAgree(s, 'Hal joined');
      const [mine] = (await s.must(hal, 'newDocument')).wrote!;
      key = (await s.must(hal, 'saveRecovery')).made ?? null;
      if (!(await comes(s, 'Ana', mine!, 60))) await s.found('not-synced', 'Hal', 'what Hal wrote did not come to Ana within a minute');
      await s.depart(hal);
      if (!key) throw new Error('no recovery key was copied');
      const again = await s.arrive(guest('Hal2', 'hotspot', 'Hal'), 'app');
      // With no server of his own, his keys are found by a link to a workspace he is in: asked of Ana.
      const { made } = await s.must(ana, 'invite');
      const back = await s.act(again, 'recover', { key, address: made });
      if (back.ok) {
        await s.act(again, 'signedIn', { called: 'Hal’s new laptop', workspaces: 1 });
        if (!(await comes(s, 'Hal2', mine!, 120))) await s.found('not-recovered', 'Hal', 'recovered with their key, and what they wrote is not on their new device two minutes later');
      }
      await s.must(ana, 'takeOut', { who: 'Hal' });
      s.isOut('Hal', BOOK);
      await s.depart(again);
      await mustAgree(s, 'Hal was taken out');
    },
    clear: gone('Hal', 'Hal2'),
  },
];
