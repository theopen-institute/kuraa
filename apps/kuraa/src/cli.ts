// A server's command line (docs/decisions/0099-servers.md): the program in its server role, always on,
// in workspaces as itself, with no person. From the repository, `pnpm server` (main.ts); released,
// `kuraa server` (release.ts), which a service runs, updating itself.
//
// server [options]                     run the server
//   [--data <folder>]                  where it keeps its key, its workspaces and how it is reached
//                                      (default ~/.kuraa/server-data)
//   [--public-address host[:port]]     where members reach it over TCP: told to them, and put in invite links
//   [--peer-port 5872]                 take members' connections over TCP on this port (for networks that block UDP)
//   [--dht-port 5872] [--no-serve-dht] its DHT node on this UDP port, for members to start from; never the public DHT
//                                      (open TCP and UDP 5872 in the firewall; 0 for either: any free port)
//   [--bootstrap host:port]... [--relay <key>]...   a private network's DHT nodes; relays
//   [--port 4322] [--host 127.0.0.1] [--token-file F]   its own API, for join and list (its access code also from
//                                      KURAA_TOKEN; --token T still works, but other users of the computer see it)
//   [--web-domain docs.example.org]    its web side (0170): people in its workspaces sign in from a browser,
//                                      each to a server device of their own; without it, headless
//     [--tls-cert <file> --tls-key <file>]   certificates of its own (read again when they change); with
//                                      neither, from Let's Encrypt ([--acme-email a@b] [--acme-staging];
//                                      it asks on port 80, [--http-port 80])
//     [--behind-proxy]                 plain HTTP on this computer, behind a proxy that does HTTPS
//                                      ([--trust-proxy <address or range>]... for one on another computer)
//     [--web-port 443] [--web-host ::]  where it listens (behind a proxy: 4323, on 127.0.0.1)
//     [--web-origin https://…]         where its pages are, if not https://<web-domain> (a proxy's port)
//     [--name <name>]                  what it is called to people (default: the domain)
//     [--source <https://…>]           where the source of a changed Kuraa is, which its pages link to (1154)
//     [--static <folder>]              the web client (default: the one it came with)
//     [--device-memory <MiB>]          the memory each server device's process may take for its JavaScript (0795: each
//                                      person's in a process of its own; default a quarter of the computer's, 512 to 2048)
//     [--push-key <file.p8> --push-key-id <id> --push-team <team> [--push-topic org.kuraa.ios]]
//                                      the wake relay (0400), for whoever holds the app's push key: phones
//                                      woken by the devices they sync with (/push/); its component's options
//                                      (server-push, 1001), which `server components` sets too
//     [--accounts --smtp-file <file> --mail-from <address> [--account-domains example.org,…]]
//                                      accounts (0611): identities kept here, in the server's control, signed in
//                                      to by an email address and a password; passcodes mailed by SMTP (KURAA_SMTP
//                                      in place of --smtp-file; --smtp <smtp://…> still works, seen by other users)
//   [--engine r [--env podman]]        run code for the members' devices (0368), sandboxed only; for every
//                                      member ([--run-for members], the default) or none of them (own: a
//                                      server has no person); [--max-run 60] the longest a run may take,
//                                      in minutes (0: none); [--option <component>.<option>=<value>]...
//                                      what runs code's options (1000 M1: engine-r.images=…,
//                                      env-podman.podman=<path>; --podman <path> the same, until 0.39)
//   [--render-for members]             render for the members' devices what needs no code run (0368)
//   [--auto-update]                    a release, installed, updates itself (0052), to each release as
//                                      it comes out, whatever protocol it speaks (0284; --auto-update-all
//                                      is the same now)
// server join <invite link | -> [--data <folder>]   bring a workspace onto the running server, by a link for a server
//                                      (-: read from standard input, so it is not on the command line)
//                                      (its owner makes one: People › Add a server…)
// server list [--data <folder>]        the workspaces it holds, and whether each has taken it in
// server status [--data <folder>]      how it stands: its release, since when, how it updates; each
//                                      workspace's members online, latest work brought in, size (0112)
// server remove <id> [--data <folder>] let go of a workspace (its copy here taken away; still in it until its owner takes it out)
// server key [--data <folder>]         its key: what workspaces know it by
// server reports [on | off | <id> | remove <id>] [--data <folder>]   reports of what went wrong (0936), sent by people's
//                                      devices sealed to it: taken while on, kept 30 days; listed, or one read
// server components [<id> [on | off | default] [<option>=<value>…]] [--data <folder>]   its own components (1001): on or
//                                      off as it next starts, and their options (a secret: the path of a file holding it);
//                                      and the options of what runs code (1000 M1: engine-r images=…)
// server pair [--data <folder>]        pair it with a person (0442, 0456): four words to type in the app (Settings ›
//                                      You › Your servers), making whoever types them its owner where it has none,
//                                      else an admin; they hand it workspaces from any computer of theirs, and the
//                                      owner says there who the admins are. No one paired: run from here alone
// server pair --owner                  (0451) words making whoever types them the owner (the owner before stays an admin)
// server people [--data <folder>]      its owner and admins, by identity
// server owner <id>                    an admin made the owner (the owner before stays an admin)
// server unadmin <id>                  an admin, or the owner, taken off (ids as people says them, or their start)
// server new-key [--force]             a new key (0112): run while it runs, it blocks its own key in every
//                                      workspace it holds; run again once stopped, it puts the old key aside
//                                      and deletes every copy, to be invited again with the new one
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { carryServer, openReport, unpackReport, EMPTY_TOKEN, closest, readSecretFile, seenOnCommandLine, gitInUse, gitWarning, helpFor, helpWanted, lastResort, onNewerRelease, onNewerVersion, parseOrExplain, startTip, type HelpTopic, type Report } from '@kuraa-writer/host';
import { serverTopics } from './help.js';
import { autoUpdate, runsAsService, serviceStopsShort, uncountStart, watchReleases, type ServerBuild } from './selfupdate.js';
import { codeComponentsOf, componentsKept, keepComponent, optionTyped, serverComponentsOf, serverPartFolder, type ComponentsKept, type ServerFeature } from '@kuraa-writer/server';
import { lineReport, newReaderKey, readerSeed, ReportInbox, reportLine, REPORTS_KEPT_DAYS } from '@kuraa-writer/server-reports/inbox';
import { ACCOUNT_KEYS, Accounts, DEFAULT_KEEP_REMOVED_DAYS, DEVICE_MEMORY_LEAST, DEVICE_MEMORY_MOST, LockHeld, newAccountsRecoveryKey, defaultServerData, joinServer, listServer, ownerServer, pairServer, peopleServer, readAddress, removeFromServer, retireServerKey, serverKey, startAfresh, startServer, statusServer, unadminServer, PEER_PORT, SERVER_PORT, SERVER_STOP_MS, startingSettings, type ServerSettings, type SettingKey } from '@kuraa-writer/server';

export interface ServerCliOptions {
  /** How it is called, in what it says: `kuraa-server` (default), or `kuraa server` released. */
  name?: string;
  /** Update itself (a release, installed, run by its service with --auto-update). */
  autoUpdate?: boolean;
  /** What this release is, and where it was unpacked: none, run from the repository. */
  released?: { here: string; build: ServerBuild };
}

const say = (m: string) => console.log(`[kuraa-server] ${m}`);
/** A workspace it holds as listed: its name, or whose settings it is (0830), which has none of its own. */
const heldName = (w: { name: string; settingsOf?: string }) => (w.settingsOf === undefined ? w.name : `${w.settingsOf || 'someone'}’s settings`);

/** The reports inbox, a component of the server's (0936, 1001 §5). */
const REPORTS = 'server-reports';

/** A report as text to read (0936): what it is, what was said, the page's console, then each log. */
export function reportText(r: Report): string {
  const lines = [
    `Made ${r.made} (${r.why === 'asked' ? 'sent by its person' : r.why === 'daily' ? 'the day’s' : 'after Kuraa stopped unexpectedly'})`,
    `Device: ${r.device.name}, Kuraa ${r.device.release ?? 'from the repository'}, ${r.device.platform}, ${r.device.system}`,
    `Workspaces: ${r.workspaces.map((w) => `${w.name} (${w.id})`).join(', ') || 'none'}`,
    ...(r.health ?? []),
    ...(r.what ? ['', 'What happened:', r.what] : []),
    '', `The page's console (${r.console.length} lines):`, ...r.console,
    ...(r.joins?.length ? ['', `Joins that failed (${r.joins.length}):`, ...r.joins] : []),
  ];
  for (const l of r.logs) lines.push('', `==== ${l.name} ====`, l.text);
  return `${lines.join('\n')}\n`;
}

/** A sealed report opened with a key's seed; null where it is not that key's, or no report. */
async function opened(seed: Buffer | null, sealed: Buffer | null): Promise<Report | null> {
  const packed = seed && sealed ? openReport(seed, sealed) : null;
  return packed ? unpackReport(packed) : null;
}

/** A report in the list of those kept. */
const reportLineOf = (id: string, r: Report | null, unopened: string) =>
  `${id}  ${r ? `${r.device.name}, ${r.device.release ?? 'from the repository'}, ${r.why}${r.what ? `: ${r.what.split('\n')[0]!.slice(0, 60)}` : ''}` : unopened}`;

/** Written whole to standard output, into a pipe too, before the command ends. */
const written = (text: string) => new Promise<void>((done, failed) => process.stdout.write(text, (e) => (e ? failed(e) : done())));

/** A component `components` lists: one of the server's own, or (`code`) one that runs code where the server is started to. */
interface Listed {
  id: string;
  manifest: ServerFeature['manifest'];
  code: boolean;
}

/** A component as `components` says it (1001; 1000 M1): its id, whether one of the server's own is on and why, what it is, its options. */
function showComponent(c: Listed, kept: ComponentsKept): void {
  const id = c.id;
  const on = kept.on[id] ?? c.manifest.onByDefault ?? false;
  const state = c.code ? '(runs code, where the server starts with --engine)' : `${on ? 'on' : 'off'}${kept.on[id] === undefined ? ' (as it comes)' : ''}`;
  console.log(`${id}  ${state}  ${c.manifest.label ?? ''}${c.manifest.description ? `: ${c.manifest.description}` : ''}`);
  const set = kept.options[id] ?? {};
  const required = new Set(c.manifest.options?.required ?? []);
  for (const [name, p] of Object.entries(c.manifest.options?.properties ?? {})) {
    const v = set[name];
    const shown = p.program ? `(given only as the server starts: --option ${id}.${name}=…)` : v !== undefined ? JSON.stringify(v) : p.default !== undefined ? `${JSON.stringify(p.default)} (its default)` : required.has(name) ? '(not set: needed)' : '(not set)';
    console.log(`    ${name}=${shown}${p.secret ? ' (a file holding a secret)' : ''}${p.description ? `  ${p.description}` : ''}`);
  }
  for (const name of Object.keys(set).filter((n) => !(n in (c.manifest.options?.properties ?? {})))) console.log(`    ${name}=${JSON.stringify(set[name])} (not one of its options: left out)`);
}

function fail(m: string, code = 1): never {
  for (const line of m.split('\n')) console.error(`[kuraa-server] ${line}`);
  process.exit(code);
}

/** Its commands, besides running it (each has a topic in help.ts). */
export const SERVER_COMMANDS = ['join', 'list', 'status', 'remove', 'key', 'new-key', 'pair', 'people', 'accounts', 'owner', 'unadmin', 'reports', 'components'];

/** A whole number flag of at least `min`, if given: refused at once rather than failing later. */
function whole(flag: string, value: string | undefined, min = 1): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) fail(`--${flag} takes a whole number of at least ${min}, not "${value}"`, 2);
  return n;
}

/** Run the server's command line on `argv` (what follows the program, and `server` where released). */
export async function runServerCli(argv: string[], o: ServerCliOptions = {}): Promise<void> {
  const name = o.name ?? (o.released ? 'kuraa server' : 'kuraa-server');
  // Its help (help.ts): `help`, `help <command>`, `<command> --help`. A release answers `kuraa server --help`
  // before this, with every command of the program; from the repository (pnpm server), here.
  const topics = serverTopics(name, '');
  const wanted = helpWanted(argv);
  if (wanted) {
    const h = helpFor(wanted, name, topics, { intro: [`${name}: Kuraa as a server, always on and headless, holding workspaces for their members. With no command it runs; its commands ask the one running.`] });
    (h.ok ? process.stdout : process.stderr).write(h.text);
    process.exit(h.ok ? 0 : 2);
  }
  // What it writes (its workspaces' files, git's), for whoever runs it alone (0099).
  process.umask(0o077);
  const { values, positionals } = parse(argv, name, topics);
  const data = values.data ?? defaultServerData();
  const [command, ...rest] = positionals;
  /** A command typed without what it needs: what it needs, and where to read more. */
  function usage(m: string): never {
    return fail(`${m}\n${name} help ${command} says more.`, 2);
  }
  /**
   * A secret given by its flag (--token, --smtp) or its file's (--token-file, --smtp-file: out of the list of processes,
   * security audit of 2026-12-20, L-3): the flag still taken, and said to be seen; undefined where neither is given.
   */
  async function secretFlag(flag: 'token' | 'smtp', instead: string): Promise<string | undefined> {
    const given = values[flag];
    const file = values[`${flag}-file`];
    if (given !== undefined && file !== undefined) fail(`--${flag} or --${flag}-file, not both`, 2);
    if (given !== undefined) {
      console.error(`[kuraa-server] ${seenOnCommandLine(`--${flag}`, instead)}`);
      return given;
    }
    return file === undefined ? undefined : readSecretFile(file, `--${flag}-file`).catch((e: Error) => fail(e.message, 2));
  }

  try {
    if (command === 'join') {
      // `-`: the link from standard input, so it is not on the command line, where others on this computer see it.
      const link = rest[0] === '-' ? (await readStdin()).trim() : rest[0];
      if (link && rest[0] !== '-') say(seenOnCommandLine('The invite link', `${name} join - (the link on standard input)`));
      if (!link) usage(`${name} join <invite link>: the workspace’s owner makes one (Workspace settings › People › Add a server…)`);
      if (!/^kuraa-invite:|^https?:\/\//.test(link!)) say(`that does not look like an invite link (they begin kuraa-invite:): trying it all the same`);
      say('joining…');
      // How it is going, as it changes: each step; while copying, each tenth of each of git's stages.
      let last = '';
      const w = await joinServer(link, data, {
        progress: (p) => {
          const m = p.copied ? /^([A-Za-z ]+):\s+(\d+)%/.exec(p.copied) : null;
          const mark = `${p.step} ${m ? `${m[1]} ${Math.floor(Number(m[2]) / 10)}` : ''}`;
          if (mark === last) return;
          last = mark;
          if (p.step === 'waiting') say('waiting for another join on this server to finish…');
          else if (p.step === 'looking') say(`looking for a device of the workspace…${p.slowNetwork ? ' (this network makes connecting slow: it may take a minute or two)' : ''}`);
          else if (p.step === 'letting-in') say('found a device of the workspace; being let in…');
          else if (p.step === 'copying') say(`copying the workspace${p.from ? ` from ${p.from}` : ''}${p.copied ? `: ${p.copied}` : '…'}`);
          else if (p.step === 'opening') say('opening it…');
        },
      });
      say(`holding ${w.name} (${w.id}) in ${w.path}`);
      say(w.in ? 'the workspace has taken this server in' : 'the workspace will take this server in once its join reaches a device of it');
      process.exit(0);
    }
    if (command === 'list') {
      const list = await listServer(data);
      if (!list.length) say(`no workspaces yet: ${name} join <invite link>`);
      const state = (w: (typeof list)[number]) => (w.error ? `(not open: ${w.error})` : w.opening ? 'opening…' : w.out === 'blocked' ? 'blocked by its owner: deleting its copy' : w.out === 'removed' ? 'taken out by its owner: its copy kept a while, then deleted' : w.out === 'retired' ? 'its key given up (new-key): kept until new-key finishes' : w.in ? 'in' : 'not taken in yet');
      for (const w of list) console.log(`${w.id}  ${heldName(w)}  ${state(w)}`);
      process.exit(0);
    }
    if (command === 'remove') {
      const id = rest[0];
      if (!id) usage(`${name} remove <id>: the workspace's id, as ${name} list says it`);
      await removeFromServer(id, data);
      say(`let go of ${id}: its copy here is gone. The server is still in the workspace until its owner takes it out (Workspace settings › People › the server › Remove from workspace…).`);
      process.exit(0);
    }
    if (command === 'key') {
      console.log((await serverKey(data)).publicKey.toString('hex'));
      process.exit(0);
    }
    // Reports of what went wrong (0936): taken while on, kept 30 days, read here.
    // A reader's own key (1108): made on their computer, where what the server hands out sealed is opened.
    if (command === 'reports' && (rest[0] === 'new-key' || rest[0] === 'open')) {
      const [what, file, id] = rest;
      if (!file) usage(`${name} reports ${what} <file>: where your key ${what === 'open' ? 'is' : 'goes'}, on your own computer`);
      if (what === 'new-key') {
        await written(`${await newReaderKey(resolve(file!))}\n`);
        console.error(`[kuraa-server] your key is in ${resolve(file!)}: keep a copy, as nothing else opens reports sealed to it. Above is its public half, for the server: ${name} reports key -`);
        process.exit(0);
      }
      const seed = await readerSeed(resolve(file!));
      let found = false;
      for await (const line of createInterface({ input: process.stdin })) {
        const sealed = lineReport(line);
        if (!sealed || (id && sealed.id !== id)) continue;
        const r = await opened(seed, sealed.sealed);
        found = true;
        if (!id) await written(`${reportLineOf(sealed.id, r, '(does not open with this key)')}\n`);
        else if (!r) fail(`report ${id} does not open with this key`);
        else await written(reportText(r));
      }
      if (id && !found) fail(`no report ${id} came: ${name} reports sealed ${id}, on the server, gives it`);
      process.exit(0);
    }
    if (command === 'reports') {
      // The inbox is a component of the server's (1001 §5): its store in its folder, whether it takes them its option. Its
      // folder carried there first, where this server has not started since (0754).
      const folder = resolve(data);
      await carryServer({ data: folder, server: true, log: say });
      const inbox = new ReportInbox(serverPartFolder(folder, REPORTS));
      const open = async (id: string) => opened(...(await Promise.all([inbox.seed(), inbox.sealed(id)])));
      const [what, id] = rest;
      if (what === 'on') {
        await keepComponent(folder, REPORTS, { options: { takes: true } });
        say(`reports are taken now, at its web side's /reports (a server running without --web-domain takes none); in the app, Settings › You › Error logging › Send to: this server's address`);
        if (componentsKept(folder).on[REPORTS] === false) say(`its reports inbox is turned off, though: ${name} components ${REPORTS} on, then start the server again`);
      } else if (what === 'off') {
        await keepComponent(folder, REPORTS, { options: { takes: false } });
        say('no reports are taken from now on; those kept are still read here');
      } else if (what === 'key') {
        const key = id === '-' ? (await readStdin()).trim() : id;
        if (!key) usage(`${name} reports key <key> (or -, the key on standard input): made on your own computer by ${name} reports new-key <file>`);
        await inbox.useReader(key!);
        say(`reports are sealed to that key from now on, and open only with it: ${name} reports sealed, given to ${name} reports open <file> on your computer; those from before still open here`);
      } else if (what === 'sealed') {
        const ids = id ? [id] : (await inbox.list()).map((k) => k.id);
        for (const one of ids) {
          const sealed = await inbox.sealed(one);
          if (sealed) await written(reportLine(one, sealed));
          else if (id) fail(`no report ${id}`);
        }
      } else if (what === 'remove') {
        if (!id) usage(`${name} reports remove <id>`);
        if (!(await inbox.remove(id!))) fail(`no report ${id}`);
      } else if (what) {
        const r = await open(what);
        if (!r) fail(`no report ${what} that opens here (${name} reports lists them)`);
        await written(reportText(r!));
      } else {
        await inbox.sweep();
        const [all, reader] = await Promise.all([inbox.list(), inbox.reader()]);
        say(`${componentsKept(folder).options[REPORTS]?.takes === true ? 'reports are taken' : `reports are not taken (${name} reports on)`}; ${all.length} kept (each for ${REPORTS_KEPT_DAYS} days)`);
        for (const k of all) console.log(reportLineOf(k.id, await open(k.id), reader ? '(opens with its reader’s own key)' : '(does not open)'));
      }
      process.exit(0);
    }
    // Its own components (1001): listed with their options; one turned on or off, its options set.
    if (command === 'components') {
      const own: Listed[] = [
        ...serverComponentsOf().map((c) => ({ id: c.feature.id, manifest: c.manifest, code: false })),
        // And what runs code, for its options alone (1000 M1): R's images.
        ...codeComponentsOf().map((manifest) => ({ id: manifest.id, manifest, code: true })),
      ];
      const [id, ...said] = rest;
      if (id) {
        const c = own.find((x) => x.id === id);
        if (!c) fail(`no component of the server's is ${id} (${name} components lists them)`, 2);
        const props = c!.manifest.options?.properties ?? {};
        const change: Parameters<typeof keepComponent>[2] = {};
        for (const w of said) {
          if (c!.code && (w === 'on' || w === 'off' || w === 'default')) fail(`${id} runs code only where the server starts with it (--engine, --env): only its options are set here`, 2);
          if (w === 'on' || w === 'off' || w === 'default') change.on = w === 'default' ? null : w === 'on';
          else if (/^[a-z][A-Za-z0-9]*=/.test(w)) {
            const at = w.indexOf('=');
            const option = w.slice(0, at);
            const text = w.slice(at + 1);
            if (props[option]?.program) fail(`${id}: ${option} is given only as the server starts (--option ${id}.${option}=…)`, 2);
            try {
              (change.options ??= {})[option] = text === '' ? (props[option] ? null : optionTyped(option, undefined, text)) : optionTyped(option, props[option], text);
            } catch (e) {
              fail(`${id}: ${(e as Error).message}`, 2);
            }
          } else usage(`${name} components ${id} on | off | default | <option>=<value>: not "${w}"`);
        }
        if (change.on === undefined && !change.options) {
          showComponent(c!, componentsKept(data));
          process.exit(0);
        }
        showComponent(c!, await keepComponent(resolve(data), id!, change));
        if (c!.code) say('in effect as the server next starts; --option on its command line wins');
        else say(`${change.on !== undefined ? 'on or off as the server next starts; ' : ''}its part reads its options as it works: some in effect at once, the rest as the server next starts`);
        process.exit(0);
      }
      const kept = componentsKept(resolve(data));
      for (const c of own) showComponent(c, kept);
      process.exit(0);
    }
    // Your servers (0442, 0456): paired with a person, its owner where it has none, else an admin, who then hands it
    // workspaces from the app.
    if (command === 'pair') {
      say('announcing the words on the network (a minute at most)…');
      const { code, until } = await pairServer(data, { owner: !!values.owner, taken: () => say('the words were typed: waiting for the app to claim its role…') });
      say(`in the Kuraa app, choose Settings › You › Your servers › Pair a server…, and type: ${code}`);
      say(`(the words last ten minutes, and allow three tries; whoever types them becomes ${values.owner ? 'this server’s owner' : 'its owner if it has none, else one of its admins'})`);
      const end = await until;
      if (end === 'paired') say(`paired: workspaces can now be handed to this server from the app (${name} people lists its owner and admins)`);
      else fail(end === 'expired' ? 'no one typed the words in time: run it again' : end === 'refused' ? 'the words were typed wrong too many times: run it again for new ones' : end === 'unclaimed' ? 'the words were typed, but the app never reached this server to claim its role, so no one was paired: run it again' : 'the pairing was called off');
      process.exit(0);
    }
    // Its owner and admins (0451): listed; an admin made the owner; anyone taken off.
    if (command === 'people') {
      const { owner, admins } = await peopleServer(data);
      if (!owner && !admins.length) say(`no one paired: run from here alone (${name} pair makes words for its owner)`);
      if (owner) console.log(`${owner.id}  ${owner.name}  owner`);
      for (const a of admins) console.log(`${a.id}  ${a.name}  admin`);
      process.exit(0);
    }
    if (command === 'accounts' && rest[0] === 'new-recovery-key') {
      // A recovery key for the accounts (0709), written where its owner says, outside the data folder.
      if (!rest[1]) fail(`${name} accounts new-recovery-key <file>: where to keep it, outside the data folder and what backs it up`);
      const at = await newAccountsRecoveryKey(data, rest[1]!);
      say(`a recovery key for the accounts written to ${at}: start the server with --accounts-recovery-key-file ${at}, keep a copy apart from its backups, and leave the file out of them`);
      process.exit(0);
    }
    if (command === 'accounts') {
      // The accounts kept here (0611), for whoever runs the server: never their keys or passkeys.
      const accounts = new Accounts({ file: join(data, 'accounts.json'), mail: async () => undefined, serverKey: '', name: '', origin: '' });
      const list = await accounts.list();
      if (!list.length) say('no accounts here (--accounts keeps them)');
      const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
      for (const a of list) console.log(`${a.email}  ${a.name}  ${a.person.slice(0, 8)}  ${many(a.devices, 'device')}  ${many(a.passkeys, 'passkey')}  since ${new Date(a.made).toISOString().slice(0, 10)}`);
      process.exit(0);
    }
    if (command === 'owner' || command === 'unadmin') {
      const id = rest[0];
      if (!id) usage(`${name} ${command} <id>: their identity's id (or its first 8 characters or more), as ${name} people says it`);
      const full = command === 'owner' ? await ownerServer(id, data) : await unadminServer(id, data);
      say(command === 'owner' ? `${full.slice(0, 8)} is now the owner; the owner before is an admin` : `${full.slice(0, 8)} no longer has a role here`);
      process.exit(0);
    }
    if (command === 'status') {
      // How it stands (0112): what it runs, since when, how it updates; each workspace's members, latest work and size.
      const st = await statusServer(data);
      const ago = (ms: number) => { const m = Math.round((Date.now() - ms) / 60_000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
      const size = (b: number | null) => (b === null ? '?' : b < 1024 ** 3 ? `${Math.round(b / 1024 ** 2)} MB` : `${(b / 1024 ** 3).toFixed(1)} GB`);
      console.log(`kuraa ${st.version ?? '(from the repository)'}, process ${st.pid}, running since ${new Date(st.started).toISOString()} (${ago(st.started)})`);
      console.log(`updates: ${st.updates === 'off' ? 'not updating itself (kuraa update)' : 'updating itself to each release'}`);
      console.log(`key: ${st.key}`);
      if (st.git) console.log(`git: ${st.git}`);
      for (const f of st.setAside) console.log(`set aside, as it could not be told for a workspace: ${f}`);
      if (!st.workspaces.length) console.log(`no workspaces yet: ${name} join <invite link>`);
      for (const w of st.workspaces) {
        const state = w.out === 'blocked' ? 'blocked by its owner: deleting its copy' : w.out === 'removed' ? 'taken out by its owner: its copy kept a while, then deleted' : w.out === 'retired' ? 'its key given up (new-key): kept until new-key finishes' : w.in ? 'in' : w.opening ? 'opening' : w.error ? `could not open: ${w.error}` : 'waiting to be let in, by a member’s device';
        console.log(`${w.id}  ${heldName(w)}  ${state}; members' devices online ${w.online} of ${w.devices}; work last brought in ${w.lastBrought ? ago(w.lastBrought) : 'not since it started'}; ${size(w.bytes)}`);
      }
      process.exit(0);
    }
    if (command === 'new-key') {
      // A new key (0112): its key given up first, while it runs, in every workspace it holds; then, stopped, started afresh.
      const running = await readAddress(data).then(() => true, () => false);
      if (running) {
        const done = await retireServerKey(data);
        for (const w of done) say(`${w.name}: ${w.dropped ? `its key blocked here${w.heardBy ? `, heard by ${w.heardBy} member device${w.heardBy === 1 ? '' : 's'} at once` : ', heard by the members as they connect'}` : `not blocked (${w.error ?? 'not open'}): ask its owner to block this server`}`);
        say(`now stop the server (as a service: systemctl --user stop kuraa), and run ${name} new-key again`);
        process.exit(0);
      }
      const held = await startAfresh(data, { force: values.force });
      say(`the old key is put aside in ${join(data, 'keys-retired')}, and every workspace's copy deleted: the server makes a new key when it starts`);
      if (held.length) say(`ask each workspace's owner for a new link for a server (People › Add a server…), then ${name} join it: ${held.join(', ')}`);
      process.exit(0);
    }
    if (command !== undefined) {
      // The nearest command, if one is near; a host's command given to the server, said whose it is.
      const near = closest(command, [...SERVER_COMMANDS, 'help']);
      const hosts = ['invite', 'invites', 'devices', 'person', 'relay', 'fork', 'rules', 'signing-key'];
      fail([
        `No command "${command}".${near ? ` Did you mean ${name} ${near}?` : ''}`,
        ...(hosts.includes(command) ? [o.released ? `${command} is the host's: kuraa ${command} (kuraa help ${command}).` : `${command} is the host's: pnpm host ${command} (pnpm host help ${command}).`] : []),
        `Its commands: ${SERVER_COMMANDS.join(', ')}; with none, it runs. ${name} help says what each does.`,
      ].join('\n'), 2);
    }
  } catch (e) {
    fail((e as Error).message);
  }

  // Stopping, from the moment it starts (0099): a signal while it opens its workspaces saves what it can rather than
  // cutting git off mid-write; and never waiting for ever: its server devices sealed, then its hub closed, within
  // SERVER_STOP_MS (stopping.ts), under the service's own limit.
  let server: Awaited<ReturnType<typeof startServer>> | null = null;
  let starting: Promise<unknown> = Promise.resolve();
  let stopping = 0;
  const stop = (why: string) => {
    if (stopping) {
      if (Date.now() - stopping > 1000) {
        say(`${why} again: exiting without waiting`);
        process.exit(1);
      }
      return;
    }
    stopping = Date.now();
    say(`${why}: stopping, saving everything`);
    setTimeout(() => {
      say(`stopping took more than ${SERVER_STOP_MS / 60_000} minutes: exiting without waiting`);
      process.exit(1);
    }, SERVER_STOP_MS).unref();
    void starting.catch(() => undefined).then(() => server?.close()).then(() => process.exit(0), (e: Error) => fail(`stopping failed: ${e.message}`));
  };
  // Restarting (to update, or asked from the app: 0638) waits for a join under way (an hour at most): else it would be
  // cut off, half done (0099). Its service starts it again.
  const whenIdle = (fn: () => void, since = Date.now()) => {
    if (!server || !server.hub.hub.joinsUnderWay || Date.now() - since > 3600_000) return fn();
    setTimeout(() => whenIdle(fn, since), 5000).unref();
  };
  const restart = () => whenIdle(() => stop('asked to restart, from the app'));
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  // An error nothing caught (lastresort.ts): one thrown, and it stops, to be started again by its service; promises no
  // one waited on, said and borne, up to twenty a minute.
  lastResort({ log: (m) => console.error(`[kuraa-server] ${m}`), save: async () => server?.hub.hub.saveAll(), stop: () => stop('an unexpected error'), stopOnException: true });

  const peerPort = whole('peer-port', values['peer-port'], 0) ?? PEER_PORT;
  const dhtPort = whole('dht-port', values['dht-port'], 0) ?? PEER_PORT;
  const port = whole('port', values.port, 0) ?? SERVER_PORT;
  // Its web side (0170), where asked for: the web client it came with (from the repository, the one built in apps/web).
  const staticDir = values.static ?? (o.released ? join(o.released.here, 'web') : resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist'));
  const webFlags = ['tls-cert', 'tls-key', 'behind-proxy', 'web-port', 'web-host', 'http-port', 'web-origin', 'trust-proxy', 'acme-email', 'acme-staging', 'name', 'source', 'static', 'device-memory', 'push-key', 'push-key-id', 'push-team', 'push-topic', 'accounts', 'account-domains', 'accounts-by-invitation', 'accounts-keep-workspaces', 'accounts-key-file', 'accounts-recovery-key-file', 'smtp', 'smtp-file', 'mail-from'] as const;
  if (values.source !== undefined && !/^https?:\/\/[^\s/]+/i.test(values.source)) fail(`--source takes a web address (https://…), not ${values.source}`, 2);
  const pushFlags = ['push-key', 'push-key-id', 'push-team'] as const;
  if (pushFlags.some((f) => values[f] !== undefined) && !pushFlags.every((f) => values[f] !== undefined)) fail('The wake relay takes --push-key, --push-key-id and --push-team together', 2);
  if (!values['web-domain'] && webFlags.some((f) => values[f] !== undefined)) fail(`--${webFlags.find((f) => values[f] !== undefined)} is for the web side: give --web-domain too`, 2);
  // Accounts (0611): mail proves an address, so they take an SMTP server; its address, password and all, from KURAA_SMTP
  // or a file only its user may read (--smtp-file) where it is not given (a flag's is seen by anyone listing this
  // computer's processes: still taken, and said).
  const smtp = (await secretFlag('smtp', 'KURAA_SMTP, or --smtp-file <file>,')) ?? process.env.KURAA_SMTP;
  if (values.accounts && (!smtp || !values['mail-from'])) fail('Accounts send mail: --accounts takes --smtp-file (or KURAA_SMTP) and --mail-from', 2);
  const forAccounts = (['account-domains', 'accounts-by-invitation', 'accounts-keep-workspaces', 'accounts-key-file', 'accounts-recovery-key-file', 'smtp', 'smtp-file', 'mail-from'] as const).find((f) => values[f] !== undefined);
  if (!values.accounts && forAccounts) fail(`--${forAccounts} is for accounts: give --accounts too`, 2);
  // What its owner set from the app (0638), kept in its folder: a flag given here wins, and the app shows that setting
  // as fixed. Accounts given here (--accounts) bring their mail with them, so all four are the command line's.
  const kept = startingSettings(data, { web: !!values['web-domain'], log: say });
  const flagUpdates = !!(o.autoUpdate || values['auto-update'] || values['auto-update-all']);
  const fixed: SettingKey[] = [
    ...(values.name ? ['name' as const] : []),
    ...(values.accounts ? ACCOUNT_KEYS : []),
    ...(values['device-memory'] !== undefined ? ['deviceMemory' as const] : []),
    ...(values['keep-removed-days'] !== undefined ? ['keepRemovedDays' as const] : []),
    // Updating itself is the other way about: its service gives --auto-update to every start, and the app may turn it
    // off there (and on again). Where it was not installed so, it is not offered: a launcher not told counts no failed
    // starts, and would not go back to the release before.
    ...(!flagUpdates || !o.released ? ['autoUpdate' as const] : []),
    ...(values['look-for-updates'] === false ? ['lookForUpdates' as const] : []),
  ];
  const called = values.name ?? kept.name;
  const accounts = values.accounts
    ? { smtp, mailFrom: values['mail-from'], domains: (values['account-domains'] ?? []).flatMap((d) => d.split(',')).map((d) => d.trim()).filter(Boolean), byInvitation: !!values['accounts-by-invitation'], keepWorkspaces: !!values['accounts-keep-workspaces'] }
    : kept.accounts ? { smtp: kept.smtp, mailFrom: kept.mailFrom, domains: kept.accountDomains ?? [], byInvitation: !!kept.accountsByInvitation, keepWorkspaces: !!kept.accountsKeepWorkspaces } : null;
  // Where the key the accounts' keys are sealed with is kept (0702): a start's choice, never a setting.
  if (accounts && values['accounts-key-file']) Object.assign(accounts, { keyFile: values['accounts-key-file'] });
  // And the server's recovery key for them (0709), outside the data folder: a start's choice too.
  if (accounts && values['accounts-recovery-key-file']) Object.assign(accounts, { recoveryKeyFile: values['accounts-recovery-key-file'] });
  const deviceMemory = values['device-memory'] !== undefined ? whole('device-memory', values['device-memory'], DEVICE_MEMORY_LEAST) : kept.deviceMemory;
  if (deviceMemory !== undefined && deviceMemory > DEVICE_MEMORY_MOST) fail(`--device-memory takes at most ${DEVICE_MEMORY_MOST} (MiB), not ${deviceMemory}`, 2);
  const keepRemovedDays = values['keep-removed-days'] !== undefined ? whole('keep-removed-days', values['keep-removed-days'], 0) ?? DEFAULT_KEEP_REMOVED_DAYS : kept.keepRemovedDays;
  // Not looking on its own (1147), it does not update itself either.
  const looks = values['look-for-updates'] !== false && kept.lookForUpdates !== false;
  const updates = flagUpdates && !!o.released && kept.autoUpdate !== false && looks;
  if (flagUpdates && o.released && kept.autoUpdate === false) say('--auto-update: turned off from the app (its settings), so it does not update itself');
  else if (flagUpdates && o.released && !looks) say('--auto-update: it does not look for updates, so it does not update itself');
  const applied: ServerSettings = {
    ...(called ? { name: called } : {}),
    ...(accounts ? { accounts: true, mailFrom: accounts.mailFrom, smtp: accounts.smtp, ...(accounts.domains.length ? { accountDomains: accounts.domains } : {}), ...(accounts.byInvitation ? { accountsByInvitation: true } : {}), ...(accounts.keepWorkspaces ? { accountsKeepWorkspaces: true } : {}) } : {}),
    ...(kept.devicesFor ? { devicesFor: kept.devicesFor } : {}),
    ...(deviceMemory !== undefined ? { deviceMemory } : {}),
    ...(keepRemovedDays !== undefined ? { keepRemovedDays } : {}),
    ...(looks ? {} : { lookForUpdates: false }),
    autoUpdate: updates,
  };
  const releases = o.released ? watchReleases({ ...o.released, log: say, looks }) : null;
  // eslint-disable-next-line kuraa/read-not-absent -- refused: nothing started
  if (values['web-domain'] && !existsSync(join(staticDir, 'auth.html'))) fail(`No web client with a sign-in page in ${staticDir}: build it (pnpm web:build), or name one with --static`, 2);
  // Its access code: an empty one (KURAA_TOKEN= left empty in the service's file) is refused, as it would let anyone in.
  const token = (await secretFlag('token', 'KURAA_TOKEN, or --token-file <file>,')) ?? process.env.KURAA_TOKEN;
  if (token !== undefined && !token.trim()) fail(EMPTY_TOKEN, 2);
  const web = values['web-domain']
    ? {
        domain: values['web-domain'],
        staticDir,
        ...(values['tls-cert'] ? { tlsCert: values['tls-cert'] } : {}),
        ...(values['tls-key'] ? { tlsKey: values['tls-key'] } : {}),
        ...(values['behind-proxy'] ? { behindProxy: true } : {}),
        ...(values['web-port'] !== undefined ? { port: whole('web-port', values['web-port'], 0) } : {}),
        ...(values['web-host'] ? { host: values['web-host'] } : {}),
        ...(values['http-port'] !== undefined ? { httpPort: whole('http-port', values['http-port'], 1) } : {}),
        ...(values['web-origin'] ? { origin: values['web-origin'] } : {}),
        ...(values['trust-proxy'] ? { trustProxy: values['trust-proxy'] } : {}),
        ...(values['acme-email'] ? { email: values['acme-email'] } : {}),
        ...(values['acme-staging'] ? { staging: true } : {}),
        ...(called ? { name: called } : {}),
        ...(values.source ? { source: values.source } : {}),
        ...(kept.devicesFor ? { devicesFor: kept.devicesFor } : {}),
        ...(deviceMemory !== undefined ? { deviceMemory } : {}),
        ...(accounts ? { accounts } : {}),
      }
    : undefined;
  // The wake relay's flags (0400), read as its component's options (1001 §4: server-push's), which they win over.
  const push = values['push-key'] ? { keyFile: resolve(values['push-key']), keyId: values['push-key-id']!, team: values['push-team']!, ...(values['push-topic'] ? { topic: values['push-topic'] } : {}) } : null;
  say(`starting: its folder ${resolve(data)}${web ? `, its web side at ${web.domain}` : ''}…`);
  const started = startServer({
    ...(push ? { componentOptions: { 'server-push': push } } : {}),
    data,
    host: values.host,
    port,
    // As a service, its access code is the service's (KURAA_TOKEN), the same across restarts; never printed.
    token,
    publicAddress: values['public-address'],
    peerPort,
    dhtPort,
    serveDht: values['serve-dht'],
    bootstrap: values.bootstrap,
    relays: values.relay,
    log: say,
    ...(keepRemovedDays !== undefined ? { keepRemovedDays } : {}),
    ...(called ? { name: called } : {}),
    version: o.released?.build.version ?? null,
    updates: updates ? 'on' : 'off',
    // A newer release said to its owner and admins in the app, and taken from there by its owner (0951).
    ...(releases ? { releases } : {}),
    // Its settings, as the app shows and changes them (0638); where a service starts it again, how it restarts.
    settings: { fixed, applied, released: !!o.released, ...(runsAsService() ? { restart: () => restart() } : {}) },
    ...(web ? { web } : {}),
    // Rendering for the members' devices, without code (0368, step 4).
    ...(values['render-for'] === undefined ? {} : { renderFor: values['render-for'] === 'members' ? 'members' as const : fail(`--render-for takes members, not "${values['render-for']}"`) }),
    // Running code for the members' devices (0368): --engine r (and --env podman), whom for with --run-for.
    ...(values.engine?.some((e) => e !== 'none') ? {
      runCode: {
        engines: values.engine.filter((e) => e !== 'none'),
        ...(values.env ? { environment: values.env } : {}),
        ...(values['run-for'] ? { for: values['run-for'] === 'own' ? 'own' as const : values['run-for'] === 'members' ? 'members' as const : fail(`--run-for takes members or own, not "${values['run-for']}"`) } : {}),
        ...(values['max-run'] !== undefined ? { maxRunMinutes: Number(values['max-run']) >= 0 ? Number(values['max-run']) : fail(`--max-run takes a number of minutes, not "${values['max-run']}"`) } : {}),
        ...(values.podman ? { podman: values.podman } : {}),
        ...(values.option?.length ? { options: values.option } : {}),
      },
    } : {}),
  });
  starting = started;
  server = await started.catch((e: Error) => {
    // Another server holds the folder (0121): not this version's failing, so not counted against it by the launcher.
    if (e instanceof LockHeld && o.released) uncountStart(o.released.here);
    // Why, and what to do about it where that is known: which flag names a port that is taken, or needs leave.
    const tip = startTip(e, { '--port': String(port), '--peer-port': String(peerPort), ...(web ? { '--web-port': String(web.port ?? (web.behindProxy ? 4323 : 443)), '--http-port': String(web.httpPort ?? 80) } : {}) });
    return fail(`could not start: ${e.message}${tip ? `\n${tip}` : ''}`);
  });

  say(`${o.released ? `kuraa ${o.released.build.version}, ` : ''}${runsAsService() ? 'as a service' : 'by hand'}`);
  say(`key:        ${server.key}`);
  say(`data:       ${server.data}`);
  say(`api:        ${server.hub.url}  (for ${name} join and list)`);
  if (server.web) say(`sign in at:  ${server.web.origin}  (people in its workspaces, from a browser; listening at ${server.web.url})`);
  else say('no --web-domain: headless, no one signs in from a browser');
  say(`ports:      TCP ${peerPort || 'any'} (members' connections), UDP ${dhtPort || 'any'} (its DHT node)`);
  if (values['public-address']) say(`reached at: ${values['public-address']}`);
  else say('no --public-address: members are not told where it is, and reach it through the DHT, as any device');
  say(`bring a workspace here: ${name} join <invite link for a server>`);
  say(`git:        ${gitInUse()}`);
  // Said, not refused (0151): a server that would not start for its git would, updating itself, be put back a release.
  const problem = gitWarning();
  if (problem) say(`warning: ${problem}`);
  // Its service written by an older release, which would cut off a stop (1000 B4): said each start, never rewritten here.
  const short = runsAsService() ? serviceStopsShort() : null;
  if (short) say(`warning: ${short}`);
  // How it stands, once an hour: whoever reads its log sees it working, and how, without asking (status says it at once).
  const up = server;
  setInterval(() => void up.summary().then(say, (e: Error) => say(`how it stands could not be said: ${e.message}`)), 3600_000).unref();
  say(`ready${runsAsService() ? '' : ': Ctrl+C stops it, saving everything'}. It says each member device that connects and goes, and how it stands once an hour (${name} status, at any time).`);

  // Save everything, then exit (for its service to start it again, after an update). A signal often comes twice
  // at once (the terminal and a supervisor): repeats are let go; a second a moment later exits at once.
  if (flagUpdates && !o.released) say('--auto-update: this server runs from the repository; update it with git pull');
  if (updates && o.released) autoUpdate({ ...o.released, log: say, restart: () => whenIdle(() => stop('update')), newer: (fn) => void onNewerVersion(fn), newerRelease: (fn) => void onNewerRelease(fn) });
}

/** All of standard input, as text. */
async function readStdin(): Promise<string> {
  const parts: Buffer[] = [];
  for await (const chunk of process.stdin) parts.push(chunk as Buffer);
  return Buffer.concat(parts).toString('utf8');
}

function parse(argv: string[], name: string, topics: HelpTopic[]) {
  // A command's word, for what an option typed wrong is checked against (`join --dat`: join's).
  const command = argv[0] && !argv[0].startsWith('-') && SERVER_COMMANDS.includes(argv[0]) ? argv[0] : '';
  return parseOrExplain({
    args: argv,
    allowPositionals: true,
    allowNegative: true,
    options: {
      data: { type: 'string' },
      'public-address': { type: 'string' },
      'peer-port': { type: 'string' },
      'dht-port': { type: 'string' },
      'serve-dht': { type: 'boolean' },
      bootstrap: { type: 'string', multiple: true },
      relay: { type: 'string', multiple: true },
      port: { type: 'string' },
      host: { type: 'string' },
      token: { type: 'string' },
      'token-file': { type: 'string' },
      'auto-update': { type: 'boolean' },
      // The same, since 0284: a service written before it still starts.
      'auto-update-all': { type: 'boolean' },
      force: { type: 'boolean' },
      // server pair --owner (0451).
      owner: { type: 'boolean' },
      'keep-removed-days': { type: 'string' },
      'look-for-updates': { type: 'boolean' },
      'web-domain': { type: 'string' },
      'tls-cert': { type: 'string' },
      'tls-key': { type: 'string' },
      'behind-proxy': { type: 'boolean' },
      'web-port': { type: 'string' },
      'web-host': { type: 'string' },
      'http-port': { type: 'string' },
      'web-origin': { type: 'string' },
      'trust-proxy': { type: 'string', multiple: true },
      'acme-email': { type: 'string' },
      'acme-staging': { type: 'boolean' },
      name: { type: 'string' },
      source: { type: 'string' },
      static: { type: 'string' },
      'device-memory': { type: 'string' },
      'push-key': { type: 'string' },
      'push-key-id': { type: 'string' },
      'push-team': { type: 'string' },
      'push-topic': { type: 'string' },
      'accounts-by-invitation': { type: 'boolean' },
      'accounts-keep-workspaces': { type: 'boolean' },
      'accounts-key-file': { type: 'string' },
      'accounts-recovery-key-file': { type: 'string' },
      accounts: { type: 'boolean' },
      'account-domains': { type: 'string', multiple: true },
      smtp: { type: 'string' },
      'smtp-file': { type: 'string' },
      'mail-from': { type: 'string' },
      engine: { type: 'string', multiple: true },
      env: { type: 'string' },
      'run-for': { type: 'string' },
      'max-run': { type: 'string' },
      'render-for': { type: 'string' },
      option: { type: 'string', multiple: true },
      podman: { type: 'string' },
    },
  }, { program: name, command, topics, say: (m) => { for (const line of m.split('\n')) console.error(`[kuraa-server] ${line}`); } });
}
