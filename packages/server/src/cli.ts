// A server's command line (docs/decisions/0099-servers.md): the program in its server role, always on,
// in workspaces as itself, with no person. From the repository, `pnpm server` (main.ts); released,
// `kuraa-host server` (release.ts), which a service runs, updating itself.
//
// server [options]                     run the server
//   [--data <folder>]                  where it keeps its key, its workspaces and how it is reached
//                                      (default ~/.kuraa/server-data)
//   [--public-address host[:port]]     where members reach it over TCP: told to them, and put in invite links
//   [--peer-port 5872]                 take members' connections over TCP on this port (for networks that block UDP)
//   [--dht-port 5872] [--no-serve-dht] its DHT node on this UDP port, for members to start from; never the public DHT
//                                      (open TCP and UDP 5872 in the firewall; 0 for either: any free port)
//   [--bootstrap host:port]... [--relay <key>]...   a private network's DHT nodes; relays
//   [--port 4322] [--host 127.0.0.1] [--token T]   its own API, for join and list
//   [--web-domain docs.example.org]    its web side (0170): people in its workspaces sign in from a browser,
//                                      each to a seat of their own; without it, headless
//     [--tls-cert <file> --tls-key <file>]   certificates of its own (read again when they change); with
//                                      neither, from Let's Encrypt ([--acme-email a@b] [--acme-staging];
//                                      it asks on port 80, [--http-port 80])
//     [--behind-proxy]                 plain HTTP on this computer, behind a proxy that does HTTPS
//                                      ([--trust-proxy <address>]... for one on another computer)
//     [--web-port 443] [--web-host ::]  where it listens (behind a proxy: 4323, on 127.0.0.1)
//     [--web-origin https://…]         where its pages are, if not https://<web-domain> (a proxy's port)
//     [--name <name>]                  what it is called to people (default: the domain)
//     [--static <folder>]              the web client (default: the one it came with)
//     [--no-seat-backups]              seats keep no personal backups (0382: by default each person's seat
//                                      may, to https addresses, with tokens they give it)
//     [--no-seat-credentials]          seats keep none of their people's credentials (0385, 0427: by default
//                                      each person may pair their reMarkable in their seat, and enter what a
//                                      feature lets a seat keep, kept in its folder); `--no-seat-devices`, its
//                                      name before, is still taken
//     [--push-key <file.p8> --push-key-id <id> --push-team <team> [--push-topic org.kuraa.ios]]
//                                      the wake relay (0400), for whoever holds the app's push key: phones
//                                      woken by the devices they sync with (/push/)
//   [--engine r [--env podman]]        run code for the members' devices (0368), sandboxed only; for every
//                                      member ([--run-for members], the default) or none of them (own: a
//                                      server has no person); [--max-run 60] the longest a run may take,
//                                      in minutes (0: none); [--podman <path>] the Podman to use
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
// server pair [--data <folder>]        pair it with a person (0442): three words to type in the app (Settings ›
//                                      You › Your servers), who then hands it workspaces from any computer of theirs
// server paired [--data <folder>]      its pairings: each by id, when made, when last used and by which computer
// server unpair <id> [--data <folder>] end a pairing
// server pair --owner | --admin        (0451) words that make whoever types them in the app the server's owner
//                                      (the owner before stays an admin), or an admin: they hand it workspaces
//                                      from the app, and the owner says there who the admins are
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
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { EMPTY_TOKEN, gitInUse, gitWarning, lastResort, onNewerRelease, onNewerVersion } from '@kuraa-writer/host';
import { autoUpdate, runsAsService, uncountStart, type ServerBuild } from './selfupdate.js';
import { LockHeld, defaultServerData, joinServer, listServer, ownerServer, pairServer, pairedServer, peopleServer, readAddress, removeFromServer, retireServerKey, serverKey, startAfresh, startServer, statusServer, unadminServer, unpairServer, PEER_PORT, SERVER_PORT } from './index.js';

export interface ServerCliOptions {
  /** How it is called, in what it says: `kuraa-server` (default), or `kuraa-host server` released. */
  name?: string;
  /** Update itself (a release, installed, run by its service with --auto-update). */
  autoUpdate?: boolean;
  /** What this release is, and where it was unpacked: none, run from the repository. */
  released?: { here: string; build: ServerBuild };
}

const say = (m: string) => console.log(`[kuraa-server] ${m}`);

function fail(m: string, code = 1): never {
  console.error(`[kuraa-server] ${m}`);
  process.exit(code);
}

/** A whole number flag of at least `min`, if given: refused at once rather than failing later. */
function whole(flag: string, value: string | undefined, min = 1): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) fail(`--${flag} takes a whole number of at least ${min}, not "${value}"`, 2);
  return n;
}

/** Run the server's command line on `argv` (what follows the program, and `server` where released). */
export async function runServerCli(argv: string[], o: ServerCliOptions = {}): Promise<void> {
  const name = o.name ?? (o.released ? 'kuraa-host server' : 'kuraa-server');
  // What it writes (its workspaces' files, git's), for whoever runs it alone (0099).
  process.umask(0o077);
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (e) {
    fail(`${(e as Error).message}: ${name} [--data <folder>] [--public-address host[:port]] [--peer-port N] …, or ${name} join <link>, list, key`, 2);
  }
  const { values, positionals } = parsed;
  const data = values.data ?? defaultServerData();
  const [command, ...rest] = positionals;

  try {
    if (command === 'join') {
      // `-`: the link from standard input, so it is not on the command line, where others on this computer see it.
      const link = rest[0] === '-' ? (await readStdin()).trim() : rest[0];
      if (!link) fail(`${name} join <invite link>: the workspace’s owner makes one (Workspace settings › People › Add a server…)`, 2);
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
      for (const w of list) console.log(`${w.id}  ${w.name}  ${state(w)}`);
      process.exit(0);
    }
    if (command === 'remove') {
      const id = rest[0];
      if (!id) fail(`${name} remove <id>: the workspace's id, as ${name} list says it`, 2);
      await removeFromServer(id, data);
      say(`let go of ${id}: its copy here is gone. The server is still in the workspace until its owner takes it out (Workspace settings › People › the server › Remove from workspace…).`);
      process.exit(0);
    }
    if (command === 'key') {
      console.log((await serverKey(data)).publicKey.toString('hex'));
      process.exit(0);
    }
    // Your servers (0442): paired with a person, who then hands it workspaces from the app; listed; ended.
    if (command === 'pair') {
      // With --owner or --admin (0451): words for a role, not a pairing.
      if (values.owner && values.admin) fail(`${name} pair --owner or --admin, not both`, 2);
      const role = values.owner ? 'owner' : values.admin ? 'admin' : undefined;
      const { code, until } = await pairServer(data, role);
      say(`in the Kuraa app, choose Settings › You › Your servers › Pair a server…, and type: ${code}`);
      say(`(the words last ten minutes, and allow three tries${role === 'owner' ? '; whoever types them becomes this server’s owner' : role === 'admin' ? '; whoever types them becomes one of its admins' : ''})`);
      const end = await until;
      if (end === 'paired' && role) say(`taken: the app now asks the server for the role (${name} people lists its owner and admins)`);
      else if (end === 'paired') say(`paired: workspaces can now be handed to this server from the app (${name} paired lists its pairings)`);
      else fail(end === 'expired' ? 'no one typed the words in time: run it again' : end === 'refused' ? 'the words were typed wrong too many times: run it again for new ones' : 'the pairing was called off');
      process.exit(0);
    }
    if (command === 'paired') {
      const list = await pairedServer(data);
      if (!list.length) say(`not paired with anyone: ${name} pair`);
      for (const p of list) console.log(`${p.id}  paired ${new Date(p.at).toISOString()}${p.used ? `; last used ${new Date(p.used).toISOString()}${p.by ? ` by ${p.by}` : ''}` : '; not used yet'}`);
      process.exit(0);
    }
    if (command === 'unpair') {
      const id = rest[0];
      if (!id) fail(`${name} unpair <id>: the pairing's id, as ${name} paired says it`, 2);
      await unpairServer(id, data);
      say(`ended ${id}: workspaces can no longer be handed to this server with it`);
      process.exit(0);
    }
    // Its owner and admins (0451): listed; an admin made the owner; anyone taken off.
    if (command === 'people') {
      const { owner, admins } = await peopleServer(data);
      if (!owner && !admins.length) say(`no owner or admins: ${name} pair --owner makes words for the owner`);
      if (owner) console.log(`${owner.id}  ${owner.name}  owner`);
      for (const a of admins) console.log(`${a.id}  ${a.name}  admin`);
      process.exit(0);
    }
    if (command === 'owner' || command === 'unadmin') {
      const id = rest[0];
      if (!id) fail(`${name} ${command} <id>: their identity's id (or its first 8 characters or more), as ${name} people says it`, 2);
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
      console.log(`updates: ${st.updates === 'off' ? 'not updating itself (kuraa-host update)' : 'updating itself to each release'}`);
      console.log(`key: ${st.key}`);
      if (st.git) console.log(`git: ${st.git}`);
      if (!st.workspaces.length) console.log(`no workspaces yet: ${name} join <invite link>`);
      for (const w of st.workspaces) {
        const state = w.out === 'blocked' ? 'blocked by its owner: deleting its copy' : w.out === 'removed' ? 'taken out by its owner: its copy kept a while, then deleted' : w.out === 'retired' ? 'its key given up (new-key): kept until new-key finishes' : w.in ? 'in' : 'not taken in yet';
        console.log(`${w.id}  ${w.name}  ${state}; members' devices online ${w.online} of ${w.devices}; work last brought in ${w.lastBrought ? ago(w.lastBrought) : 'not since it started'}; ${size(w.bytes)}`);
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
    if (command !== undefined) fail(`No command ${command}: ${name}, ${name} join <link>, list, status, remove <id>, key, new-key, pair [--owner|--admin], paired, unpair <id>, people, owner <id>, unadmin <id>`, 2);
  } catch (e) {
    fail((e as Error).message);
  }

  // Stopping, from the moment it starts (0099): a signal while it opens its workspaces saves what it can rather than
  // cutting git off mid-write; and never waiting for ever, under the service's own limit.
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
      say('stopping took more than a minute: exiting without waiting');
      process.exit(1);
    }, 60_000).unref();
    void starting.catch(() => undefined).then(() => server?.close()).then(() => process.exit(0), (e: Error) => fail(`stopping failed: ${e.message}`));
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  // An error nothing caught (lastresort.ts): one thrown, and it stops, to be started again by its service; promises no
  // one waited on, said and borne, up to twenty a minute.
  lastResort({ log: (m) => console.error(`[kuraa-server] ${m}`), save: async () => server?.hub.hub.saveAll(), stop: () => stop('an unexpected error'), stopOnException: true });

  const peerPort = whole('peer-port', values['peer-port'], 0) ?? PEER_PORT;
  const dhtPort = whole('dht-port', values['dht-port'], 0) ?? PEER_PORT;
  const port = whole('port', values.port, 0) ?? SERVER_PORT;
  // Its web side (0170), where asked for: the web client it came with (from the repository, the one built in apps/web).
  const staticDir = values.static ?? (o.released ? join(o.released.here, 'web') : resolve(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/dist'));
  const webFlags = ['tls-cert', 'tls-key', 'behind-proxy', 'web-port', 'web-host', 'http-port', 'web-origin', 'trust-proxy', 'acme-email', 'acme-staging', 'name', 'static', 'no-seat-backups', 'no-seat-credentials', 'no-seat-devices', 'push-key', 'push-key-id', 'push-team', 'push-topic'] as const;
  const pushFlags = ['push-key', 'push-key-id', 'push-team'] as const;
  if (pushFlags.some((f) => values[f] !== undefined) && !pushFlags.every((f) => values[f] !== undefined)) fail('The wake relay takes --push-key, --push-key-id and --push-team together', 2);
  if (!values['web-domain'] && webFlags.some((f) => values[f] !== undefined)) fail(`--${webFlags.find((f) => values[f] !== undefined)} is for the web side: give --web-domain too`, 2);
  if (values['web-domain'] && !existsSync(join(staticDir, 'auth.html'))) fail(`No web client with a sign-in page in ${staticDir}: build it (pnpm web:build), or name one with --static`, 2);
  // Its access code: an empty one (KURAA_TOKEN= left empty in the service's file) is refused, as it would let anyone in.
  const token = values.token ?? process.env.KURAA_TOKEN;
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
        ...(values.name ? { name: values.name } : {}),
        ...(values['no-seat-backups'] ? { seatBackups: false } : {}),
        ...(values['no-seat-credentials'] || values['no-seat-devices'] ? { seatCredentials: false } : {}),
        ...(values['push-key'] ? { push: { keyFile: values['push-key'], keyId: values['push-key-id']!, team: values['push-team']!, topic: values['push-topic'] ?? 'org.kuraa.ios' } } : {}),
      }
    : undefined;
  const started = startServer({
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
    ...(values['keep-removed-days'] !== undefined ? { keepRemovedDays: whole('keep-removed-days', values['keep-removed-days'], 0) ?? 7 } : {}),
    version: o.released?.build.version ?? null,
    updates: !(o.autoUpdate || values['auto-update'] || values['auto-update-all']) || !o.released ? 'off' : 'on',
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
      },
    } : {}),
  });
  starting = started;
  server = await started.catch((e: Error) => {
    // Another server holds the folder (0121): not this version's failing, so not counted against it by the launcher.
    if (e instanceof LockHeld && o.released) uncountStart(o.released.here);
    return fail(e.message);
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

  // Save everything, then exit (for its service to start it again, after an update). A signal often comes twice
  // at once (the terminal and a supervisor): repeats are let go; a second a moment later exits at once.
  if (o.autoUpdate || values['auto-update'] || values['auto-update-all']) {
    if (!o.released) say('--auto-update: this server runs from the repository; update it with git pull');
    else {
      // Restarting to update waits for a join under way (an hour at most): else it would be cut off, half done (0099).
      const running = server;
      const whenIdle = (fn: () => void, since = Date.now()) => {
        if (!running.hub.hub.joinsUnderWay || Date.now() - since > 3600_000) return fn();
        setTimeout(() => whenIdle(fn, since), 5000).unref();
      };
      autoUpdate({ ...o.released, log: say, restart: () => whenIdle(() => stop('update')), newer: (fn) => void onNewerVersion(fn), newerRelease: (fn) => void onNewerRelease(fn) });
    }
  }
}

/** All of standard input, as text. */
async function readStdin(): Promise<string> {
  const parts: Buffer[] = [];
  for await (const chunk of process.stdin) parts.push(chunk as Buffer);
  return Buffer.concat(parts).toString('utf8');
}

function parse(argv: string[]) {
  return parseArgs({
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
      'auto-update': { type: 'boolean' },
      // The same, since 0284: a service written before it still starts.
      'auto-update-all': { type: 'boolean' },
      force: { type: 'boolean' },
      // server pair --owner | --admin (0451).
      owner: { type: 'boolean' },
      admin: { type: 'boolean' },
      'keep-removed-days': { type: 'string' },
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
      static: { type: 'string' },
      'no-seat-backups': { type: 'boolean' },
      'no-seat-credentials': { type: 'boolean' },
      // Its name before 0427 (seats kept devices' pairings alone), still taken, so a server started with it starts.
      'no-seat-devices': { type: 'boolean' },
      'push-key': { type: 'string' },
      'push-key-id': { type: 'string' },
      'push-team': { type: 'string' },
      'push-topic': { type: 'string' },
      engine: { type: 'string', multiple: true },
      env: { type: 'string' },
      'run-for': { type: 'string' },
      'max-run': { type: 'string' },
      'render-for': { type: 'string' },
      podman: { type: 'string' },
    },
  });
}
