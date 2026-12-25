// The peer commands of kuraa, for whoever runs the device:
//
//   kuraa invite   [--dir .] [--anyone] [--admin | --read-only] [--hours 168 | --forever]
//                                                     an invite link: for one person (the first device it lets in
//                                                     uses it up), or anyone with it; a week, unless said (link: --anyone);
//                                                     whoever joins changes things, or only reads (0508)
//   kuraa invites  [--dir .]                     the invite links this device made, and which still work (links)
//   kuraa revoke-invite <id> [--dir .]           no device lets anyone in by it any more (revoke-link)
//   kuraa join <invite link | -> [--dir path] [--name laptop] [--bootstrap host:port]
//                                                     `-`: the link read from standard input (pbpaste | kuraa join -),
//                                                     out of the list of processes other users of the computer can read
//   kuraa devices  [--dir .]                     this device and the others in the workspace, and whose they are
//   kuraa name <name> [--dir .]                  what this device is called
//   kuraa remove-device <name> [--dir .]         out of the workspace for good (it keeps its copy)
//   kuraa person [create <name> | use [--dir .] | revoke <key>]
//                                                     your identity, and this computer's signing key (person.ts)
//   kuraa fork     [--dir .]                     make this copy a workspace of its own
//   kuraa signing-key                            the key commits made on this computer are signed with, for GitHub
//   kuraa relay [--bootstrap host:port]          run a relay (relay.ts) on this computer, and print its key, for
//                                                     others to name (--relay, or Preferences): for computers that cannot
//                                                     connect to each other directly. It passes on what it cannot read.
//
// Every member has the same say (0038): any device may invite people, remove
// devices and revoke links. Each change is signed by the device that made it
// and passed on (records.ts), and every other device takes it.
import { parseOrExplain } from '../cli-help.js';
import { hostTopics } from '../cli-topics.js';
import { join, resolve } from 'node:path';
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { ANOTHER_COPY_HERE, Identity } from './identity.js';
import { decodeLink, type LinkHints } from './invite.js';
import { cutoffHere } from './spaceCutoffs.js';
import { readFile } from 'node:fs/promises';
import { joinWorkspace } from './join.js';
import { useDht } from './dht.js';
import { Relay, keptRelayKey } from './relay.js';
import { sshPublicKey } from '../signing.js';
import { WORKSPACE } from './policy.js';
import { changersFor } from './changers.js';
import type { Person } from './person.js';
import type { KeyPair } from '../base/keys.js';
import { createPerson, handoverWord, identityAct, personFile, readPerson, recoveryLine, recoverySaved, recoveryState, revokeKey, signingFile, signingKey } from './person.js';
import { PersonKeys } from './personKeys.js';
import { recoverIdentity } from '../recovery.js';
import { boxKeys } from '../boxKey.js';
import { isHexKey } from './shapes.js';
import { readSecretFile, seenOnCommandLine } from '../base/secretGiven.js';

/** Commands, and other names they go by. */
const ALIASES: Record<string, string> = { link: 'invite', links: 'invites', 'revoke-link': 'revoke-invite', backup: 'online' };

export const PEER_COMMANDS = ['invite', 'invites', 'revoke-invite', 'join', 'devices', 'name', 'remove-device', 'people', 'role', 'owner', 'remove-person', 'rules', 'rule', 'group', 'online', 'fork', 'signing-key', 'person', 'relay', ...Object.keys(ALIASES)];

/** The ways into a workspace besides the DHT this device knows (node.ts keeps them in hints.json), for an invite link. */
async function storedHints(dir: string, id: Identity, relays: string[]): Promise<LinkHints> {
  const git = repositoryAt(resolve(dir));
  let h: { tcp?: Record<string, string[]>; relays?: string[] } = {};
  try {
    h = JSON.parse(await readFile(join(await git.gitDir(), 'kuraa', 'hints.json'), 'utf8')) as typeof h;
    // eslint-disable-next-line kuraa/read-not-absent -- invite hints only
  } catch { /* none yet */ }
  const members = new Set((await id.members()).map((m) => m.key));
  const tcp = Object.entries(h.tcp ?? {}).filter(([k]) => members.has(k)).flatMap(([k, as]) => as.map((a) => `${k}@${a}`));
  return { relays: [...new Set([...relays, ...(h.relays ?? [])])].filter((k) => isHexKey(k)).slice(0, 4), tcp: tcp.slice(0, 4) };
}

/** This computer's box key (0454), beside its person's file: named in its statement as a device (0702). */
const boxOf = async (file: string) => ({ box: (await boxKeys(file)).publicKey.toString('hex') });

/**
 * You, in this workspace: your identity (made, as the app makes it, if this
 * computer has none) and this computer's signing key, said here as a device
 * of yours; and the workspace's policy written down if it has none (`fresh`:
 * just made here).
 */
async function asPerson(git: Repository, id: Identity, fresh: boolean): Promise<{ person: Person; key: KeyPair }> {
  const person = (await readPerson()) ?? (await createPerson((await git.setting('user.name')) || (await id.deviceName())));
  const key = await signingKey();
  await id.signsWith(key);
  await id.vouch(person, key, await boxOf(personFile()));
  await id.ensureGenesis(person.id, key, fresh);
  return { person, key };
}

/** A person of the workspace, by their name or the start of their ID. */
async function personNamed(id: Identity, name: string): Promise<string> {
  const people = (await id.policy()).people();
  const named = await id.people();
  const hits = people.filter((p) => p.id.startsWith(name) || named.find((n) => n.key === p.id)?.name === name);
  if (hits.length !== 1) throw new Error(hits.length ? `More than one person is ${name}: give the start of their ID (kuraa people)` : `No one in this workspace is ${name} (kuraa people lists them)`);
  return hits[0]!.id;
}

async function identityAt(dir: string): Promise<{ git: Repository; id: Identity }> {
  const git = repositoryAt(resolve(dir));
  if (!(await git.isRepo())) throw new Error(`Not a git repository: ${resolve(dir)}`);
  return { git, id: new Identity(git, join(await git.gitDir(), 'kuraa')) };
}

/** A peer command, as typed. */
export async function peerCommand(argv: string[]): Promise<void> {
  // An option typed wrong: the nearest of this command's, or whose it is (cli-help.ts), not Node's error.
  const { values, positionals } = parseOrExplain({
    args: argv,
    allowPositionals: true,
    options: {
      dir: { type: 'string', default: '.' },
      hours: { type: 'string' },
      forever: { type: 'boolean', default: false },
      anyone: { type: 'boolean', default: false },
      name: { type: 'string' },
      bootstrap: { type: 'string', multiple: true },
      relay: { type: 'string', multiple: true },
      admin: { type: 'boolean', default: false },
      'read-only': { type: 'boolean', default: false },
      keep: { type: 'string', multiple: true },
    },
  }, { program: 'kuraa', command: ALIASES[argv[0] ?? ''] ?? argv[0] ?? '', topics: hostTopics(), say: (m) => console.error(m.split('\n').map((l) => `[kuraa] ${l}`).join('\n')) });
  const [given, arg, ...more] = positionals;
  const command = ALIASES[given ?? ''] ?? given;
  const say = (m: string) => console.log(m);
  switch (command) {
    case 'invite': {
      const { git, id } = await identityAt(values.dir!);
      const fresh = !(await id.workspace());
      if (fresh) await id.found();
      const { key } = await asPerson(git, id, fresh);
      const hours = values.forever ? null : Number(values.hours ?? 168);
      if (hours !== null && !(hours > 0)) throw new Error('--hours must be a number of hours');
      // `link` was the name of a link for anyone.
      const once = !values.anyone && given !== 'link';
      // With the ways in this device knows besides the DHT (0053): servers members said take TCP, relays named.
      // As a member, unless --admin (0066); among those who change things, unless --read-only (0508: as the app's
      // invite says, the people chosen first where everyone could change it).
      const role = values.admin ? 'admin' : 'member';
      const reading = values['read-only']!;
      if (reading && values.admin) throw new Error('An admin can always change everything: --admin or --read-only, not both');
      const group = await changersFor({ policy: () => id.policy(), op: (op) => id.adminOp(op, key) }, values.admin!, !reading);
      const link = await id.createLink(hours, once, await storedHints(values.dir!, id, values.relay ?? []), { key, role, ...(group ? { group } : {}) });
      say(link);
      const until = hours === null ? 'until it is revoked' : `for ${hours} hours, or until it is revoked`;
      say(`\n${once ? `For one person: the first device it lets in uses it up. It works ${until}.` : `Anyone with this link can join, ${until}.`}`);
      say(role === 'admin' ? 'They join as an admin, able to read and change everything, and to invite and remove others:'
        : reading ? 'They join able to read everything, and comment, but change nothing, until an admin lets them (Settings › Workspace › Permissions):'
        : 'They join as a member, able to read and change everything; only admins invite and remove others (--admin makes them one, --read-only lets them only read):');
      say('  kuraa join <link> --dir <new folder>');
      say('Any running device of the workspace can let them in.');
      say(`Share it only with people who may join. Revoke it: kuraa revoke-invite ${decodeLink(link).id}`);
      return;
    }
    case 'invites': {
      const { id } = await identityAt(values.dir!);
      const revoked = await id.revokedLinks();
      const used = await id.usedLinks();
      const links = await id.links();
      if (!links.length) say('This device has made no invite links.');
      for (const l of links) {
        const state = used.includes(l.id) ? 'used' : revoked.includes(l.id) ? 'revoked' : l.expires && l.expires < Date.now() ? 'expired' : l.expires ? `until ${new Date(l.expires).toLocaleString()}` : 'no expiry';
        say(`  ${l.id}  ${l.once ? 'one person' : 'anyone'}  made ${new Date(l.created).toLocaleString()}  ${state}`);
      }
      const others = revoked.filter((r) => !links.some((l) => l.id === r));
      if (others.length) say(`revoked or used elsewhere: ${others.join(', ')}`);
      return;
    }
    case 'revoke-invite': {
      if (!arg) throw new Error('Usage: kuraa revoke-invite <id> (kuraa invites lists them)');
      const { id } = await identityAt(values.dir!);
      // Unlinked in the policy too, signed by this computer's key for its person: no join by it counts after.
      await id.revokeLink(arg, await signingKey());
      return say(`Revoked ${arg}. Devices that joined by it stay; other devices learn of it when they next meet this one.`);
    }
    case 'join': {
      if (!arg) throw new Error('Usage: kuraa join <invite link> --dir <new folder> (or kuraa join - --dir <new folder>, the link on standard input)');
      // Out of the list of processes (security audit of 2026-12-20, L-3): `-` reads it from standard input; one given
      // here still taken, and said to be seen.
      if (arg !== '-') console.error(`[kuraa] ${seenOnCommandLine('The invite link', 'kuraa join - (the link on standard input)')}`);
      const invitation = arg === '-' ? await readSecretFile('-', 'the invite link') : arg;
      const r = await joinWorkspace({ dir: values.dir === '.' ? 'workspace' : values.dir!, invitation, name: values.name, bootstrap: values.bootstrap, relays: values.relay, keys: new PersonKeys(personFile()), log: (m) => say(`[kuraa] ${m}`) });
      say(`Now run: kuraa --dir ${r.dir}`);
      return;
    }
    case 'relay': {
      const dht = await useDht(values.bootstrap?.map((b) => ({ host: b.slice(0, b.lastIndexOf(':')), port: Number(b.slice(b.lastIndexOf(':') + 1)) })));
      const relay = new Relay(dht, await keptRelayKey(), true);
      await relay.start();
      await dht.ready();
      say(`Relaying. Its key, to name in Preferences (or kuraa --relay):\n${relay.key}`);
      if (dht.randomized) say('This computer\'s network changes its port for each connection: other computers will find it hard to reach this relay. Run it on one with a public address, or a home network.');
      // Until stopped.
      await new Promise<void>((resolve) => {
        const stop = () => void relay.close().then(() => dht.destroy()).then(resolve);
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop);
      });
      return;
    }
    case 'devices': {
      const { id } = await identityAt(values.dir!);
      const ws = await id.workspace();
      if (!ws) return say('This repository is not shared between devices (kuraa invite makes it so).');
      say(`workspace ${ws.id}${ws.forkedFrom ? ` (forked from ${ws.forkedFrom})` : ''}`);
      const self = (await id.deviceKey()).publicKey.toString('hex');
      const whose = async (k: string) => {
        const p = await id.personOf(k);
        return p ? ` (${p.name})` : '';
      };
      say(`this device: ${await id.deviceName()} ${self}${await whose(self)}`);
      for (const m of await id.members()) say(`  ${m.name} ${m.key}${await whose(m.key)}`);
      for (const p of await id.people()) say(`${p.name} ${p.key}: keys ${p.keys.map((k) => k.slice(0, 8)).join(', ')}`);
      const removed = await id.removed();
      if (removed.length) say(`removed: ${removed.join(', ')}`);
      return;
    }
    case 'name': {
      if (!arg) throw new Error('Usage: kuraa name <name>');
      const { id } = await identityAt(values.dir!);
      await id.setDeviceName(arg);
      return say(`This device is now called ${await id.deviceName()}.`);
    }
    case 'people': {
      const { id } = await identityAt(values.dir!);
      const policy = await id.policy();
      if (!policy.founded) return say('This workspace has no policy yet: every member has the same say. A running device writes it down.');
      const named = await id.people();
      for (const p of policy.people()) {
        const n = named.find((x) => x.key === p.id);
        say(`  ${n?.name ?? '(not yet known here)'} ${p.id.slice(0, 12)}…  ${p.id === policy.owner ? 'owner' : p.role}${n?.devices.length ? `  devices ${n.devices.map((d) => d.slice(0, 8)).join(', ')}` : ''}`);
      }
      return;
    }
    case 'role': {
      const role = more[0];
      if (!arg || (role !== 'admin' && role !== 'member')) throw new Error('Usage: kuraa role <person> admin|member');
      const { git, id } = await identityAt(values.dir!);
      const { key } = await asPerson(git, id, false);
      await id.adminOp({ t: 'grant', group: WORKSPACE, who: await personNamed(id, arg), role }, key);
      return say(`Done: ${arg} is ${role === 'admin' ? 'an admin' : 'a member'} of this workspace. Other devices learn of it when they next meet this one.`);
    }
    case 'rules': {
      const { id } = await identityAt(values.dir!);
      const policy = await id.policy();
      const named = new Map((await id.people()).map((p) => [p.key, p.name]));
      const words = (w: string) => (w === 'admins' ? 'admins' : w.startsWith('group:') ? `group ${w.slice(6)}` : named.get(w) ?? w.slice(0, 12));
      if (!policy.rules.size) say('No rules: anyone in the workspace can change everything.');
      for (const [path, by] of [...policy.rules].sort()) say(`  ${path || '(everything)'}  ${by.map(words).join(', ')}`);
      for (const [g, entries] of policy.groups) if (g !== WORKSPACE) say(`group ${g}: ${[...entries].map(([w, r]) => `${words(w)} (${r})`).join(', ')}`);
      // Changes that did not count where they fell in the order (0078, 0504).
      const clashes = (await id.refusals()).clashes;
      if (clashes.length) say(`${clashes.length} change${clashes.length === 1 ? '' : 's'} did not count where ${clashes.length === 1 ? 'it' : 'they'} fell in the order: Settings › Workspace says which and why, and can make each again.`);
      return;
    }
    case 'rule': {
      // kuraa rule <path> [<who>…]: who may change it (people, group:<name>, admins); none takes the rule away.
      if (arg === undefined) throw new Error('Usage: kuraa rule <file, folder/ or ""> [<person> | group:<name> | admins]…');
      const { git, id } = await identityAt(values.dir!);
      const { key } = await asPerson(git, id, false);
      const by: string[] = [];
      for (const w of more) by.push(w === 'admins' || w.startsWith('group:') ? w : await personNamed(id, w));
      // A permission that says its writers, and of reading what the path's said before (1013: no kind of its own).
      const had = (await id.policy()).perms.get(arg);
      await id.adminOp({ t: 'perm', path: arg, ...(by.length ? { write: [...new Set(by)].sort() } : {}), ...(had?.read ? { read: had.read } : {}), ...(had?.space ? { space: had.space } : {}) }, key);
      return say(by.length ? `Only ${more.join(', ')} can change ${arg || 'anything'} now; others' changes are kept out.` : `No rule for ${arg || 'everything'} now.`);
    }
    case 'group': {
      // kuraa group <name> add|admin|remove <person>
      const [action, who] = more;
      if (!arg || !who || !['add', 'admin', 'remove'].includes(action ?? '')) throw new Error('Usage: kuraa group <name> add|admin|remove <person>');
      const { git, id } = await identityAt(values.dir!);
      const { key } = await asPerson(git, id, false);
      const person = await personNamed(id, who);
      await id.adminOp(action === 'remove' ? { t: 'revoke', group: arg, who: person } : { t: 'grant', group: arg, who: person, role: action === 'admin' ? 'admin' : 'member' }, key);
      return say(action === 'remove' ? `Took ${who} out of ${arg}.` : `${who} is ${action === 'admin' ? 'an admin' : 'a member'} of ${arg}.`);
    }
    case 'owner': {
      // kuraa owner <person>: give the owner's role to someone in the workspace (0070); you stay an admin.
      if (!arg) throw new Error('Usage: kuraa owner <person>');
      const { git, id } = await identityAt(values.dir!);
      const { key } = await asPerson(git, id, false);
      // By your identity's own act (0979), as a key's revocation is: your presence asked where the key store keeps it.
      const who = await personNamed(id, arg);
      await id.handOver(who, key, (ask) => identityAct(`make ${arg} the owner of this workspace`, () => handoverWord(ask), { t: 'owner', name: arg, to: ask.who }));
      return say(`${arg} is the workspace's owner now; you stay an admin. Other devices learn of it when they next meet this one.`);
    }
    case 'remove-person': {
      if (!arg) throw new Error('Usage: kuraa remove-person <person>');
      const { git, id } = await identityAt(values.dir!);
      const { key } = await asPerson(git, id, false);
      const who = await personNamed(id, arg);
      // Their devices are out with them (0072); they knew the workspace's secret: the removal carries a new one (0916). In
      // the spaces they read that this copy holds nothing of, their readers say what still counts (0959).
      await id.adminOp({ t: 'revoke', group: WORKSPACE, who, ...(await cutoffHere(git, await id.policy(), who)) }, key);
      return say(`Took ${arg} out of this workspace, with their devices. Other devices learn of it when they next meet this one.`);
    }
    case 'remove-device': {
      if (!arg) throw new Error('Usage: kuraa remove-device <name or key> (kuraa devices lists them)');
      const { git, id } = await identityAt(values.dir!);
      const m = (await id.members()).find((x) => x.name === arg || x.key === arg);
      if (!m) throw new Error(`No paired device called ${arg}`);
      // What the app refuses (peers.ts, removeDevice), refused here too.
      const me = (await id.deviceKey()).publicKey.toString('hex');
      if (await id.isServerDevice(m.key)) throw new Error('This is a server’s device: remove the server from its view under People in the app instead');
      // An admin, or whoever it is: one's own lost or retired computer (0068).
      if (!(await id.mayRemove(me, m.key))) throw new Error('Only an admin of this workspace, or whoever it is, can remove a computer');
      // Its signing key dropped here (0072), with the commits this device has: what it signed among them still counts.
      const { key } = await asPerson(git, id, false);
      const target = await id.signingKeyOf(m.key);
      if (!target) throw new Error(`${m.name} has said no key it signs with`);
      if (target === key.publicKey.toString('hex')) throw new Error(ANOTHER_COPY_HERE);
      // It knew the workspace's secret: the drop carries a new one (0050, 0916), so it can no longer find the others.
      await id.dropKey(target, await cutoffHere(git, await id.policy(), await id.personOfKey(target)), key);
      return say(`Removed ${m.name}, for good: it keeps its copy, but no longer syncs with this workspace, and can no longer find its devices. Other devices learn of it when they next meet this one.`);
    }
    case 'person': {
      const file = personFile();
      const signing = (await signingKey()).publicKey.toString('hex');
      if (!arg) {
        const p = await readPerson(file);
        say(`This computer's signing key, for you: ${signing} (${signingFile()}). It signs the commits you make here.`);
        if (!p) return say(`You have no identity here. kuraa person create <your name> makes one (kept in ${file}), which vouches for your signing keys; or add this computer from the one holding yours (in the app, Settings › You › Add a device…).`);
        say(`Your identity: ${p.name} ${p.id} (${file}). It vouches for this computer's key when your workspaces next sync.`);
        if ((await recoveryState(file)) === 'here') say('Its recovery key is still on this computer: kuraa person recovery prints it, to keep somewhere safe.');
        return;
      }
      if (arg === 'create') {
        const p = await createPerson(more.join(' '), file);
        say(`Made ${p.name}'s identity: ${p.id}, kept in ${file}.`);
        say('It vouches for this computer\'s signing key when your workspaces next sync. Add your other computers from this one (in the app, Settings › You › Add a device…).');
        return say('Keep its recovery key somewhere safe: kuraa person recovery prints it.');
      }
      if (arg === 'recovery') {
        if (more[0] === 'saved') {
          await recoverySaved(file);
          return say('Removed the recovery key from this computer. Keep the copy you saved: it is the only one.');
        }
        const line = await recoveryLine(file);
        if (!line) throw new Error('Your recovery key is not on this computer: you saved it elsewhere when it was made (or this computer has no identity)');
        say(line);
        return say('\nKeep this somewhere safe (printed, or in a password manager): with it you can recover your identity on any computer if its key is lost or stolen. Then remove it from here: kuraa person recovery saved');
      }
      if (arg === 'recover') {
        // As at every other door (0753: recovery.ts): the keys suggested kept, unless named (--keep); the keys offered said.
        const line = more.find((m) => m.startsWith('kuraa-recovery:'));
        if (!line || more.some((m) => isHexKey(m))) throw new Error('Usage: kuraa person recover <recovery key> [--keep <signing key>]...');
        const { id } = await identityAt(values.dir!);
        const keys = new PersonKeys(file);
        const here = await readPerson(file);
        const r = await recoverIdentity({
          from: {
            // What this workspace alone knows of the identity's keys: no hub here to ask the others.
            scope: {
              identityLog: (pid) => id.identityEvents(pid),
              knownKeys: async (pid) => (await id.people()).find((x) => x.key === pid)?.keys ?? [],
              keysSeen: async (pid) => ({ keys: [], cut: [], revoked: (await id.keysOf(pid)).revoked }),
              vouchesOf: (pid) => id.vouchesOf(pid),
            },
            recoveryJudged: keys.recoveryJudged,
            readPerson: keys.readPerson,
          },
          recoverPerson: keys.recoverPerson,
          forgetRevoked: keys.forgetRevoked,
          // No host runs here: each copy starts again as it next opens, signing with the new key.
          restart: async () => undefined,
          settingsKeyAnew: async () => undefined,
          serversTold: async () => undefined,
          accountLeft: async () => undefined,
          // Opened by the app as it recovers (0806, step 0): no host runs here to hold this workspace's keys open.
          spacesReopened: async () => 0,
          log: (m) => console.error(`[kuraa] ${m}`),
        }, { line, ...(values.keep?.length ? { keep: values.keep } : {}), as: here ? { id: here.id, name: here.name } : null });
        say(`Recovered ${r.name}'s identity (${r.id}): what its old key signs from now on is no one's.`);
        say(r.kept.length ? `Still yours: ${r.kept.map((k) => k.slice(0, 8)).join(', ')}.` : 'None of your other computers\' keys is kept: add them again from this one.');
        if (r.dropped.length) say(`Not kept (name them with --keep to keep them): ${r.dropped.join(', ')}.`);
        say('Your settings\' key, your servers and your sealed spaces are seen to only by the app: open Kuraa on this computer, or recover there instead.');
        return say('A new recovery key was made: kuraa person recovery prints it, to keep somewhere safe. Your other computers follow it as they hear of it.');
      }
      if (arg === 'use') {
        const { id } = await identityAt(values.dir!);
        const p = await readPerson(file);
        const key = await signingKey();
        await id.signsWith(key);
        if (p) await id.vouch(p, key, await boxOf(file));
        return say(p ? `This workspace now says that this device signs with your key, and that it is ${p.name}'s.` : 'This workspace now says which key this device signs with.');
      }
      if (arg === 'revoke') {
        const key = more[0];
        if (!key || !isHexKey(key)) throw new Error('Usage: kuraa person revoke <signing key> (kuraa devices lists them)');
        await revokeKey(key, file);
        return say(`${key.slice(0, 8)}… is no longer yours: what it signs no longer counts as yours on each device as this reaches it (what a device already has stays yours). Each of your workspaces says so when it next syncs.`);
      }
      throw new Error('Usage: kuraa person [create <name> | recovery [saved] | recover <recovery key> [<key>…] | use | revoke <key>]');
    }
    case 'online':
      // Kept in your settings since 0422, which the command line does not keep: each of your computers' apps keeps them.
      throw new Error('Your personal backups are kept in your settings, the same on each of your computers: add one in the app, in Settings › You › Personal backup.');
    case 'fork': {
      const { git, id } = await identityAt(values.dir!);
      const head = await git.head();
      if (!head) throw new Error('This workspace has no commit yet');
      const ws = await id.fork(head);
      return say(`This copy is now workspace ${ws.id}, forked from ${ws.forkedFrom}. Its devices stay as remotes to fetch from by hand.`);
    }
    case 'signing-key': {
      // Commits are signed with this computer's signing key for its person (0035), not the device's connection key.
      say(`${sshPublicKey((await signingKey()).publicKey)} kuraa-${(await readPerson())?.name.replace(/\s+/g, '-') || 'signing-key'}`);
      say('\nThe commits made on this computer, in workspaces that sync with other devices, are signed with this key.');
      say('To have GitHub show them as verified, add it there as a signing key (Settings → SSH and GPG keys → New SSH key, type: Signing Key).');
      return;
    }
    default:
      throw new Error(`Unknown command ${given}. Commands: ${PEER_COMMANDS.join(', ')}`);
  }
}
