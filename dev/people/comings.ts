// People coming and going through the people sim's days (dev/people), and what befalls its servers, while the others go on
// with theirs: one of these at a time, in turn. Someone new by a link, by words said aloud, into an encrypted workspace whose
// people are all off; someone leaving, or taken out as they type or while their computer is off, and coming back; a
// folder's readers changed; a server crashed, cut off, slow, taken out and brought back. Unlike an episode's (episodes.ts),
// what these change stays so: who came is there from then on, and who left is out until asked back.
import { comes, guest, sleep, who, type Episode, type Stage } from './episodes.js';
import { between, pick } from './words.js';
import type { Body } from './world.js';

const BOOK = 'Harbour book';
const FERRY = 'Ferry notes';
const TWO = 'Two of us';

/** These on, and kept on, for as long as something takes. */
async function withOn<T>(s: Stage, names: string[], spare: number, fn: (...bs: Body[]) => Promise<T>): Promise<T> {
  const bs = names.map((n) => who(s, n));
  for (const b of bs) b.held++;
  try {
    await s.seat(names, spare);
    return await fn(...bs);
  } finally {
    for (const b of bs) b.held--;
  }
}
/** Several acts of one person's with none of their own between. */
async function led<T>(b: Body, fn: () => Promise<T>): Promise<T> {
  b.led = true;
  try {
    return await fn();
  } finally {
    b.led = false;
  }
}
/** Someone who can be found by words, wherever they were: a network that lets no UDP through finds no one, as designed. */
const reachable = async (s: Stage, b: Body) => (b.at === 'cafe' ? s.go(b, 'ana-home') : undefined);
/** Of a workspace's people, a device of each: not `but`, and none that something else needs. */
const those = (s: Stage, workspace: string, but: string[] = []) => s.bodies().filter((b) => b.known && !b.p.person && b.in.has(workspace) && !but.includes(b.person) && !b.held && !b.taken);
const newcomers = (s: Stage) => s.bodies().filter((b) => b.p.later && !b.known);
/** Out of a workspace, their copy of it taken away too: there is no Join again there. */
const noCopy = new Set<string>();

/** What someone who is out may not have: written after, looked for in their files a while later. */
async function readsNoMore(s: Stage, from: Body, out: Body, workspace: string, why: string): Promise<void> {
  const [after] = (await s.act(from, 'write', { in: workspace, sentences: 1 })).wrote ?? [];
  await sleep(20_000);
  if (after && s.holds(out.p.name, after)) await s.found('out-but-reads', out.p.name, `${why}, their device still received what was written after`);
}
async function lets(s: Stage, by: Body, b: Body, workspace: string, how: 'link' | 'words' = 'link'): Promise<void> {
  if (how === 'link') {
    const { made } = await s.must(by, 'invite', { in: workspace });
    await s.must(b, 'join', { link: made });
  } else {
    await led(by, async () => {
      const { made } = await s.must(by, 'sayWords', { in: workspace });
      await s.must(b, 'join', { link: made });
      await s.act(by, 'wordsTaken');
    });
  }
  s.isIn(b.person, workspace);
}
async function hasItAll(s: Stage, b: Body, by: Body, workspace: string): Promise<void> {
  const lacks = await s.catchesUp(b, by, workspace, 150);
  if (lacks.length) await s.found('not-caught-up', b.p.name, `let in ${workspace}, their device lacks ${lacks.length} sentences ${by.p.name}'s has, two and a half minutes later`, { marks: lacks.slice(0, 20) });
}
/** Someone just let in: they have it all, and what they write is had. */
async function settles(s: Stage, by: Body, b: Body, workspace: string): Promise<void> {
  await hasItAll(s, b, by, workspace);
  const [mine] = (await s.must(b, 'newDocument', { in: workspace })).wrote!;
  if (!(await comes(s, by.p.name, mine!, 90))) await s.found('not-synced', b.p.name, `what someone new to ${workspace} wrote did not come to ${by.p.name} in a minute and a half`);
}

export const comings: Episode[] = [
  {
    name: 'comes-by-link',
    about: 'Someone who never used Kuraa comes by a link, and stays',
    async play(s) {
      const [b] = newcomers(s);
      if (!b) return s.say('everyone has come');
      await withOn(s, ['Farid', b.p.name], 0, async (farid) => {
        await reachable(s, farid!);
        await reachable(s, b);
        await lets(s, farid!, b, FERRY);
        await settles(s, farid!, b, FERRY);
      });
    },
  },
  {
    name: 'leaves',
    about: 'Someone writes a last sentence and leaves; now and then their copy goes too',
    async play(s) {
      const leaver = pick(s.r, those(s, FERRY, ['Farid']));
      if (!leaver || those(s, FERRY).length < 4) return s.say('too few are there for one to leave');
      await withOn(s, [leaver.p.name], 0, async (b) => {
        await led(b!, async () => {
          await s.act(b!, 'write', { in: FERRY, sentences: 1 });
          const left = await s.act(b!, 'leave', { in: FERRY });
          if (!left.ok) return;
          s.isOut(b!.person, FERRY);
          if (s.r() < 0.5 && (await s.act(b!, 'removeCopy', { in: FERRY })).ok) noCopy.add(b!.person);
          if (b!.in.size) await s.act(b!, 'switchWorkspace', { to: [...b!.in][0] });
        });
      });
      await withOn(s, ['Farid'], 0, async (farid) => readsNoMore(s, farid!, leaver, FERRY, 'having left'));
    },
  },
  {
    name: 'server-away',
    about: 'A server gone with no warning, started again, cut off, or slow, while people write',
    async play(s) {
      const p = pick(s.r, s.servers);
      const how = pick(s.r, ['crashed', 'started again', 'cut off', 'slow'] as const);
      const ms = between(s.r, 30_000, 120_000);
      s.say(`${p.name} is ${how}`, `for ${Math.round(ms / 1000)} s`);
      if (how === 'crashed') await p.crash();
      else if (how === 'started again') await p.stop();
      else if (how === 'cut off') p.plug(false);
      else s.slow(p.name, { delayMs: 900, jitterMs: 300, lossPct: 8 });
      try {
        await sleep(how === 'started again' ? 5_000 : ms);
      } finally {
        if (how === 'cut off') p.plug(true);
        else if (how === 'slow') s.slow(p.name, null);
        else await p.start();
      }
      s.say(`${p.name} is back`);
    },
  },
  {
    name: 'never-together',
    about: 'One writes and closes Kuraa; another opens it after, and has it by the server alone',
    async play(s) {
      const [workspace, a, b] = pick(s.r, [[BOOK, 'Hugo', 'Ines'], [TWO, 'Dora', 'Carla'], ['Grant proposal', 'Ben', 'Farid']] as const);
      const mark = await withOn(s, [a], 0, async (x) => {
        const [m] = (await s.must(x!, 'newDocument', { in: workspace })).wrote!;
        await sleep(12_000);
        return m!;
      });
      const other = who(s, b);
      other.held++;
      try {
        if (!other.off) await s.off(other);
        await s.off(who(s, a));
        for (const x of s.devicesOf(who(s, a).person)) await s.off(x);
        await s.seat([b]);
        if (!(await comes(s, b, mark, 120))) await s.found('not-by-the-server', b, `what ${a} wrote in ${workspace} and closed Kuraa on did not come to ${b} by its server in two minutes`);
      } finally {
        other.held--;
      }
    },
  },
  {
    name: 'readers-change',
    about: 'Who reads the quiet folder changes: someone added, or taken off, now and then while their computer is off',
    async play(s) {
      const folder = 'interviews';
      const now = s.readersOf(BOOK, folder);
      const harbour = those(s, BOOK, ['Ana']);
      const readers = harbour.filter((b) => now.has(b.person));
      const others = harbour.filter((b) => !now.has(b.person));
      const taken = !others.length || (readers.length > 1 && s.r() < 0.6);
      const b = pick(s.r, taken ? readers : others);
      if (!b) return s.say('no one to add or take off');
      const away = s.r() < 0.5;
      if (away) for (const x of s.devicesOf(b.person)) await s.off(x);
      const names = away ? ['Ana'] : ['Ana', b.p.name];
      await withOn(s, names, 0, async (ana) => {
        const to = taken ? [...now].filter((n) => n !== b.person) : [...now, b.person];
        s.say(`${b.person} is ${taken ? 'taken off' : 'let read'} ${folder}/`, away ? 'while their computer is off' : 'while they are on');
        await s.must(ana!, 'limitFolder', { in: BOOK, folder, to });
        s.readBy(BOOK, folder, to);
        const [m] = (await s.must(ana!, 'workIn', { in: BOOK, folder })).wrote ?? [];
        if (away) await s.seat([b.p.name]);
        if (!m) return;
        if (taken) {
          await sleep(45_000);
          if (s.holds(b.p.name, m)) await s.found('out-but-reads', b.p.name, `taken off a folder's readers, their device has what was written in it after`);
        } else if (!(await comes(s, b.p.name, m, 180))) await s.found('not-let-read', b.p.name, `let read a folder, what is in it did not come to their device in three minutes`);
      });
    },
  },
  {
    name: 'taken-out-away',
    about: 'Someone is taken out while their computer is off, and told when they open it',
    async play(s) {
      const b = pick(s.r, those(s, FERRY, ['Farid']));
      if (!b || those(s, FERRY).length < 4) return s.say('too few are there for one to be taken out');
      for (const x of s.devicesOf(b.person)) await s.off(x);
      await withOn(s, ['Farid'], 1, async (farid) => {
        await s.must(farid!, 'takeOut', { in: FERRY, who: b.person });
        s.isOut(b.person, FERRY);
        await s.act(farid!, 'write', { in: FERRY, sentences: 1 });
        await withOn(s, [b.p.name], 0, async () => {
          await s.act(b, 'toldOut', { in: FERRY });
          await readsNoMore(s, farid!, b, FERRY, 'taken out while off');
        });
      });
    },
  },
  {
    name: 'comes-back',
    about: 'Someone who left, or was taken out, is asked back and has all that was written meanwhile',
    async play(s) {
      const b = s.bodies().find((x) => x.known && !x.p.person && x.out.has(FERRY) && !x.held);
      if (!b) return s.say('no one is out');
      await withOn(s, ['Farid', b.p.name], 0, async (farid) => {
        const { made } = await s.must(farid!, 'invite', { in: FERRY });
        await (noCopy.delete(b.person) ? s.must(b, 'join', { link: made }) : s.must(b, 'rejoin', { in: FERRY, link: made }));
        s.isIn(b.person, FERRY);
        await settles(s, farid!, b, FERRY);
      });
    },
  },
  {
    name: 'comes-by-words',
    about: 'Someone new joins by the words of a link, said aloud',
    async play(s) {
      const [b] = newcomers(s);
      if (!b) return s.say('everyone has come');
      await withOn(s, ['Farid', b.p.name], 0, async (farid) => {
        await reachable(s, farid!);
        await reachable(s, b);
        await lets(s, farid!, b, FERRY, 'words');
        await settles(s, farid!, b, FERRY);
      });
    },
  },
  {
    name: 'comes-while-all-are-off',
    about: 'Someone is sent a link to an encrypted workspace, and opens it when only its servers are there; then is taken out',
    async play(s) {
      const made = await withOn(s, ['Dora'], 0, async (dora) => (await s.must(dora!, 'invite', { in: TWO })).made!);
      const theirs = [...s.devicesOf('Dora'), ...s.devicesOf('Carla')];
      for (const b of theirs) b.held++;
      let mara: Body | null = null;
      try {
        for (const b of theirs) await s.off(b);
        await s.seat([], 1);
        mara = await s.arrive(guest('Mara', 'ben-home'));
        await s.must(mara, 'begin', { token: s.token, called: 'Mara' });
        await s.must(mara, 'join', { link: made });
        s.isIn('Mara', TWO);
        // Its history opened by the link alone: no one who could give its key is on.
        let opened = await s.act(mara, 'openDocument', { titled: 'Read me first' });
        // It is unpacked and shown some seconds after the join is over.
        for (let i = 0; opened.nothing && i < 10; i++) {
          await sleep(3_000);
          opened = await s.act(mara, 'openDocument', { titled: 'Read me first' });
        }
        if (opened.nothing) await s.found('encrypted-not-opened', 'Mara', `joined ${TWO} by a link with only its servers on, and has none of its documents`);
        const [m] = (await s.act(mara, 'newDocument')).wrote ?? [];
        await sleep(12_000);
        await s.seat(['Dora'], 0);
        if (m && !(await comes(s, 'Dora', m, 120))) await s.found('not-synced', 'Mara', `what they wrote in ${TWO} with only its servers on did not come to Dora in two minutes`);
        await s.must(who(s, 'Dora'), 'takeOut', { in: TWO, who: 'Mara' });
        s.isOut('Mara', TWO);
        await readsNoMore(s, who(s, 'Dora'), mara, TWO, 'taken out of an encrypted workspace');
      } finally {
        if (mara) await s.depart(mara);
        if (s.readersOf(TWO).has('Mara')) s.isOut('Mara', TWO);
        for (const b of theirs) b.held--;
      }
      // Its key made anew as Mara went, which Carla was off for.
      await withOn(s, ['Dora', 'Carla'], 0, async (dora) => {
        const [m] = (await s.must(dora!, 'write', { in: TWO, sentences: 1 })).wrote!;
        if (!(await comes(s, 'Carla', m!, 120))) await s.found('not-synced', 'Carla', `after ${TWO} had a new key while they were off, what is written in it does not come to them`);
      });
    },
  },
  {
    name: 'taken-out-typing',
    about: 'Someone is taken out in the middle of a sentence',
    async play(s) {
      const b = pick(s.r, those(s, FERRY, ['Farid']));
      if (!b || those(s, FERRY).length < 4) return s.say('too few are there for one to be taken out');
      await withOn(s, ['Farid', b.p.name], 0, async (farid) => {
        await led(b, async () => {
          await s.must(b, 'write', { in: FERRY, sentences: 1 });
          const typing = s.attempt(b, 'write', { in: FERRY, sentences: 5 });
          await sleep(3_000);
          await s.must(farid!, 'takeOut', { in: FERRY, who: b.person });
          s.isOut(b.person, FERRY);
          await typing;
          await s.act(b, 'toldOut', { in: FERRY });
          await readsNoMore(s, farid!, b, FERRY, 'taken out as they typed');
          if (b.in.size) await s.act(b, 'switchWorkspace', { to: [...b.in][0] });
        });
      });
    },
  },
  {
    name: 'hops',
    about: 'Someone goes from one of their workspaces to another and back, a sentence in each',
    async play(s) {
      const b = pick(s.r, s.bodies().filter((x) => x.known && x.in.size > 1 && !x.held && !x.taken && !s.workspaces.some((w) => w.reads?.includes(x.person))));
      if (!b) return;
      await withOn(s, [b.p.name], 0, () => led(b, async () => {
        const wrote: [string, string][] = [];
        for (let round = 0; round < 2; round++) for (const w of b.in) for (const m of (await s.act(b, 'write', { in: w, sentences: 1 })).wrote ?? []) wrote.push([w, m]);
        await sleep(10_000);
        // In its own files or in those of whoever leads the document with them, which writes it for both.
        for (const [w, m] of wrote) if (!s.bodies().some((x) => s.holds(x.p.name, m))) await s.found('never-written', b.p.name, `going between workspaces, a sentence written in ${w} is in no one's files ten seconds later`);
      }));
    },
  },
  {
    name: 'used-link',
    about: 'A link for one person, used already, lets no one else in, and says so',
    async play(s) {
      await withOn(s, ['Ana'], 1, async (ana) => {
        const { made } = await s.must(ana!, 'invite', { in: BOOK });
        const nia = await s.arrive(guest('Nia', 'ben-home'));
        try {
          await s.must(nia, 'begin', { token: s.token, called: 'Nia' });
          await s.must(nia, 'join', { link: made });
          s.isIn('Nia', BOOK);
          const [m] = (await s.act(nia, 'newDocument')).wrote ?? [];
          if (m && !(await comes(s, 'Ana', m, 90))) await s.found('not-synced', 'Nia', 'let in by a link for one person, what they wrote did not come to Ana in a minute and a half');
        } finally {
          await s.depart(nia);
        }
        const oto = await s.arrive(guest('Oto', 'hotspot'));
        try {
          await s.must(oto, 'begin', { token: s.token, called: 'Oto' });
          const tried = await s.attempt(oto, 'join', { link: made });
          if (tried.ok) await s.found('let-in-by-a-used-link', 'Oto', 'a link for one person, used already, let in another');
          else s.say('Oto was told', tried.said);
        } finally {
          await s.depart(oto);
        }
        await s.must(ana!, 'takeOut', { in: BOOK, who: 'Nia' });
        s.isOut('Nia', BOOK);
      });
    },
  },
  {
    name: 'starts-alone',
    about: 'Someone begins alone with a workspace of their own, asks another in, and is gone; the other leaves it',
    async play(s) {
      const NOTES = 'Notes of Otto';
      await withOn(s, ['Hugo'], 1, async (hugo) => {
        // No server is in Otto's workspace: Hugo where devices reach each other.
        await reachable(s, hugo!);
        const otto = await s.arrive(guest('Otto', 'ana-home'));
        try {
          await s.must(otto, 'begin', { token: s.token, called: 'Otto' });
          await s.must(otto, 'makeWorkspace', { called: NOTES });
          s.readBy(NOTES, null, ['Otto']);
          const [m] = (await s.must(otto, 'newDocument')).wrote!;
          await lets(s, otto, hugo!, NOTES);
          if (!(await comes(s, 'Hugo', m!, 60))) await s.found('not-synced', 'Otto', 'what was written before anyone was asked in did not come to who joined within a minute');
          await s.act(hugo!, 'write', { in: NOTES, sentences: 1 });
          await hasItAll(s, otto, hugo!, NOTES);
        } finally {
          await s.depart(otto);
        }
        await led(hugo!, async () => {
          if ((await s.act(hugo!, 'leave', { in: NOTES })).ok) await s.act(hugo!, 'removeCopy', { in: NOTES });
          s.isOut('Hugo', NOTES);
        });
      });
    },
  },
  {
    name: 'server-out-and-back',
    about: 'A server is taken out of a workspace, which goes on without it, and is brought back',
    async play(s) {
      // Both where devices reach each other with no server between them.
      await withOn(s, ['Ana', 'Ben'], 0, async (ana, ben) => {
        for (const b of [ana!, ben!]) await s.go(b, b.p.home);
        await s.must(ana!, 'takeServerOut', { in: BOOK, called: 'Field server' });
        s.isOut('server', BOOK);
        const [m] = (await s.must(ana!, 'write', { in: BOOK, sentences: 1 })).wrote!;
        if (!(await comes(s, 'Ben', m!, 90))) await s.found('not-synced', 'Ben', 'with the server taken out, what Ana wrote did not come to someone who is on too in a minute and a half');
        const { made } = await s.must(ana!, 'invite', { in: BOOK, server: true });
        await s.serverOf('server').join(made!, BOOK);
        s.isIn('server', BOOK);
      });
    },
  },
];
