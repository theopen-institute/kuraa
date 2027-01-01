// A server (docs/decisions/0099-servers.md): a host that is always on, in the
// workspaces shared with it as itself, with no person. What a server may do in a
// workspace (in by the owner's link for a server, reading, never writing) is in
// the host's peer layer, which every device keeps; this is what running one is:
//
// - its own signing key (`signing.json` in its folder), one for all its
//   workspaces, never a person's: a server's join signed by a key someone vouched
//   for counts for nothing, so it is not the computer's own key;
// - a hub of its workspaces (`workspaces/`), each host with no person, none made
//   here: each comes by a link for a server (join);
// - no code run;
// - headless: its own port answers only what `kuraa-server join` and `list` ask
//   (the hub's serverApi); with a web side (0170: web.ts), people in its
//   workspaces sign in from a browser, each to a server device of their own (serverDevices.ts),
//   a computer of theirs on the server;
// - where it is reached (`server.json`: its address and access code, readable by
//   whoever runs it alone), for those commands to ask it.
import { randomBytes } from 'node:crypto';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { ServerPart } from './hub-server.js';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, rename, rm, statfs } from 'node:fs/promises';
import { request } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { homedir, hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { nodeFeatures, nodeManifests, serverFeatures as ownServerFeatures, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } from '@kuraa-writer/own-components/node';
import { standardLanguages } from '@kuraa-writer/language-en';
import { carryServer, isLoopback, optionFlags, keepServerRelayKey, keptKey, lockForProcess, meetingPoint, processAlive, serverAdds, setUpdatesItself, signHex, startHub, writeAtomic, writePrivate, type PeerOptions, type RunningHub, type SecretPair } from '@kuraa-writer/host';
import { ServerDevices } from './serverDevices.js';
import { Paired, type ServerReleases } from './paired.js';
import { ServerMeeting } from './meeting.js';
import { SettingsKept } from './settingsKept.js';
import { GivenWorkspaces } from './given.js';
import { ForPeople } from './forPeople.js';
import { addressOf, HUB_WORKSPACES, SERVER_OWN, type CoreInput, type CoreInputOptional, type CoreReply, type CoreRoute, type HeldWorkspace, type HeldWorkspaceStatus, type JoinStatus, type KeyRetired } from '@kuraa-writer/core-routes';
import type { PeopleShown } from './people.js';
export type { PeopleShown } from './people.js';
export type { ServerReleases } from './paired.js';
export { ServerDevices, type ServerDeviceEntry, type Passkey, type Session } from './serverDevices.js';
export { Web } from './web.js';
import { fromAcme, fromFiles, type Certificates } from './tls.js';
import { Web } from './web.js';
import { Accounts, accountKeysSealed } from './accounts.js';
import { accountsKey, accountsKeyFile, accountsRecoveryKey } from './accountsKey.js';
import { SETTING_KEYS, ServerSettingsFile, componentsKept, mayHaveDevice, type DevicesFor, type ServerSettings, type SettingKey } from './settings.js';
import { codeOptionsKept } from './codeComponents.js';
import { ServerParts, serverFeatures, type ServerComponents, type ServerFeature } from './serverParts.js';
import { smtpMailer, type Mailer } from './mail.js';

export { Accounts, emailOf, type AccountShown } from './accounts.js';
export type { Mail, Mailer } from './mail.js';
// What the program (apps/kuraa, 0838) asks of the role beside the above: the settings its command line reads and
// names, a recovery key for the accounts made, and a server device's process, which the released program runs.
export { ACCOUNT_KEYS, DEFAULT_KEEP_REMOVED_DAYS, DEVICE_MEMORY_LEAST, DEVICE_MEMORY_MOST, startingSettings, type DevicesFor, type ServerSettings, type SettingKey } from './settings.js';
export { newAccountsRecoveryKey } from './accountsKey.js';
export { runServerDeviceProcess, SERVER_DEVICE_COMMAND } from './serverDeviceProcess.js';
export { SERVER_DEVICE_STOP_MS, SERVER_STOP_MS } from './stopping.js';
export { ServerParts, serverPartFolder, type ServerComponents, type ServerFeature } from './serverParts.js';
export { codeComponentsOf } from './codeComponents.js';
export { keepComponent, componentsKept, type ComponentsKept } from './settings.js';
export { optionProblem, optionsFor, optionTyped, type OptionValue } from '@kuraa-writer/host';

/** Where a server keeps everything, unless told: its key, its workspaces, how it is reached. */
export const defaultServerData = () => join(homedir(), '.kuraa', 'server-data');

/** The port a server's own API (for kuraa-server join and list) listens on, unless told: beside a host's 4321. */
export const SERVER_PORT = 4322;

/**
 * Where members reach a server, unless told (0099): TCP for their connections,
 * UDP for its DHT node, the same number. KURA on a phone's keys; unassigned by
 * IANA for both, as are its neighbours.
 */
export const PEER_PORT = 5872;

/**
 * Code run on a server (0221 step 9, 0368): the engines turned on (`r`), where code runs (`podman`; the only one loaded
 * if none), whom for (`members` by default once on), the longest a run may take, in minutes, folders of more
 * components (engines among them), and their options (1000 M1: `--option <component>.<option>=<value>`, as
 * `env-podman.podman=/opt/podman/bin/podman`). Its server devices run their own person's code with the same (0073, step 4b).
 */
export interface RunCode {
  engines: string[];
  environment?: string;
  for?: 'own' | 'members';
  maxRunMinutes?: number;
  /** The Podman program: the same as `options` naming `env-podman.podman=…`. */
  podman?: string;
  components?: string[];
  /** The options of the components that run code (1000 M1), each `<component>.<option>=<value>`, checked as its hub starts. */
  options?: string[];
}

/** A server's code components' options (1000 M1), from what runs code there: `podman` one of them. */
export const runCodeOptions = (r: RunCode | undefined): string[] => (r ? optionFlags({ option: r.options, podman: r.podman }) : []);

export interface ServerOptions {
  /** Its folder (default ~/.kuraa/server-data). */
  data?: string;
  /** Its own API (join, list: no app, 0099): where it listens (default 127.0.0.1, port 4322) and with which access code (default: a new one). */
  host?: string;
  port?: number;
  token?: string;
  /**
   * Where members reach it (0053): over TCP on `peerPort`, at `publicAddress`
   * (`host` or `host:port`), told to members and put in invite links; its DHT
   * node on `dhtPort`, for members to start from; `serveDht: false`, never the
   * public DHT. And DHT nodes and relays of a private network. Both ports are
   * PEER_PORT (5872) unless told; 0, any free one.
   */
  publicAddress?: string;
  peerPort?: number;
  dhtPort?: number;
  serveDht?: boolean;
  bootstrap?: PeerOptions['bootstrap'];
  relays?: string[];
  /**
   * Dial this computer's own addresses where a member's word names them (PeerOptions.dialThisComputer, 0977): tests,
   * and servers and devices on one computer that reach each other so. Its server devices too. Refused otherwise.
   */
  dialThisComputer?: boolean;
  log?: (m: string) => void;
  /** How long it keeps its copy of a workspace it was taken out of, in days (0121: a week by default). */
  keepRemovedDays?: number;
  /** What it is called to people (`--name`, or set from the app: 0638): its pairing words, its sign-in page, the app. */
  name?: string;
  /**
   * Its settings as its owner changes them from the app (0638, settings.ts): which its command line gave (and so are
   * fixed there), what it started with, and how it restarts where a service starts it again. None: shown, not changed.
   */
  settings?: { fixed: SettingKey[]; applied: ServerSettings; released: boolean; restart?: () => void };
  /** The release it runs, and how it updates itself: said in server.json, for `server status` (0112). */
  version?: string | null;
  /** Its releases (0951), where it runs an installed one: a newer one said to its owner and admins, taken by its owner. */
  releases?: ServerReleases;
  /** Whether it updates itself to each release (--auto-update): in server.json, and said to its members in hellos (0293). */
  updates?: 'off' | 'on';
  /** Its web side (0170): people in its workspaces sign in from a browser. None: headless (0099). */
  web?: WebSideOptions;
  /**
   * Running code for the members' devices (0221 step 9, 0368): the engines turned on (`r`), where code runs (`podman`;
   * the only one loaded if none), whom for (`members` by default once on), and the longest a run may take, in minutes.
   * None: no code runs here, as before.
   */
  runCode?: RunCode;
  /** Renders made for the members' devices that run no code (0368, step 4): none unless `members`, as a server has no person. */
  renderFor?: 'members';
  /**
   * Components given beside Kuraa's own (1001): host halves and their manifests. Those whose manifest says
   * `"scope": "server"` have their part for the server made here, where its settings turn them on; no other is used.
   */
  components?: ServerComponents;
  /**
   * Its components' options given on its command line, by id (1001 §4: the wake relay's --push-key, --push-key-id,
   * --push-team, --push-topic, server-push's): they win over those kept with its settings.
   */
  componentOptions?: { [id: string]: FeatureSettings };
}

/** The port the web side listens on behind a proxy, unless told: beside the server's own API (4322). */
export const WEB_PROXIED_PORT = 4323;

/** A server's web side (0170), as whoever runs it chooses. */
export interface WebSideOptions {
  /** The domain people reach it at (`--web-domain`): what passkeys are made for. */
  domain: string;
  /** Certificates of its own (`--tls-cert`, `--tls-key`); with neither, and not behind a proxy, from Let's Encrypt. */
  tlsCert?: string;
  tlsKey?: string;
  /** Plain HTTP on this computer, behind a proxy that does HTTPS (`--behind-proxy`). */
  behindProxy?: boolean;
  /** Where it listens: 443 on every address; behind a proxy, 4323 on this computer alone. */
  port?: number;
  host?: string;
  /** Let's Encrypt's port (80): it asks there, and anything else there is sent to HTTPS. */
  httpPort?: number;
  /** Where its pages are, as a browser sees them, when not `https://<domain>` (with its port): a proxy's elsewhere, or `http://localhost:<port>`. */
  origin?: string;
  /** The proxy's addresses, whose word for the client's address is taken (default: this computer). */
  trustProxy?: string[];
  /** The built web client (released: web/ beside the program). */
  staticDir: string;
  /** For Let's Encrypt: an address it writes to before a certificate ends; its staging service, to try it out. */
  email?: string;
  staging?: boolean;
  /** What the server is called to people (default: the domain). */
  name?: string;
  /** Where the source of a changed Kuraa is (1154), in place of Kuraa's own repository on its pages. */
  source?: string;
  /**
   * Who may use it as one of their devices (0950), besides people with accounts: anyone in a workspace it holds (the
   * default), its owner and admins alone, or no one. From its settings.
   */
  devicesFor?: DevicesFor;
  /** The memory each server device's process may take for its JavaScript, in MiB (`--device-memory`; 0795: default defaultDeviceMemory). */
  deviceMemory?: number;
  /**
   * Accounts (0611: `--accounts`): people may keep their identity here, in the server's control, and sign in with a
   * passkey made on its page (0643). Mail by SMTP (`--smtp`, `--mail-from`), or a test's mailer; addresses only at `domains`
   * (`--account-domains`), or any.
   */
  accounts?: { smtp?: string; mailFrom?: string; domains?: string[]; mailer?: Mailer; /** Only those its owner invites (0642). */ byInvitation?: boolean; /** Their workspaces kept here too (0697). */ keepWorkspaces?: boolean; /** Where the key the accounts' keys are sealed with is kept (0702): apart from the data folder. */ keyFile?: string; /** The server's recovery key for them (0709), outside the data folder. */ recoveryKeyFile?: string };
  /** Tests: how soon a server device stops unused, and its hosts' timings. */
  serverDeviceIdleMs?: number;
  serverDeviceTimings?: Record<string, number>;
}

/** Where a web side's pages are, as a browser sees them (0170). */
export function webOrigin(w: WebSideOptions, port: number): string {
  if (w.origin) return new URL(w.origin).origin;
  if (w.behindProxy) return w.domain === 'localhost' ? `http://localhost:${port}` : `https://${w.domain}`;
  return `https://${w.domain}${port === 443 ? '' : `:${port}`}`;
}

export interface RunningServer {
  hub: RunningHub;
  /** Its web side, if it has one (0170): where people sign in, and their server devices. */
  web?: { origin: string; url: string; serverDevices: ServerDevices; web: Web };
  /** Its signing key, hex: what workspaces know it by. */
  key: string;
  /** Its folder. */
  data: string;
  /** Let go of the copies of workspaces it is out of, as it does each minute (hub-server.ts); `now` for a test's later. */
  sweep(now?: number): Promise<void>;
  /** How it stands, in a line for its log (hub-server.ts): its command line says it once an hour. */
  summary(): Promise<string>;
  close(): Promise<void>;
}

/** How a running server is reached, as it wrote it in its folder. */
export interface ServerAddress {
  url: string;
  token: string;
  key: string;
  pid: number;
  /** The release it runs (none: from the repository), and how it updates itself (0112). */
  version?: string | null;
  updates?: 'off' | 'on';
}

/** Whether this computer can listen on IPv6 (a container or a VPS may have it turned off, and '::' then fails). */
export function hasIpv6(): Promise<boolean> {
  return new Promise((done) => {
    const probe = createTcpServer();
    probe.once('error', () => done(false));
    probe.listen({ host: '::', port: 0, ipv6Only: true }, () => probe.close(() => done(true)));
  });
}

/** A server's signing key: made the first time, in its folder, and kept (0099: one for all its workspaces). */
export function serverKey(data = defaultServerData()): Promise<SecretPair> {
  return keptKey(join(resolve(data), 'signing.json'));
}

/**
 * A server's own components (1001): those whose manifest says `"scope": "server"`, Kuraa's own and those given, each with
 * its manifest; why each other one is not used said in the log.
 */
export function serverComponentsOf(given?: ServerComponents, log?: (m: string) => void): ServerFeature[] {
  return serverFeatures({
    features: [...ownServerFeatures, ...(given?.features ?? [])],
    manifests: [...standardManifests, ...nodeManifests, ...(given?.manifests ?? [])],
  }, log);
}

/** Start a server: a hub of its workspaces as no person, with its own key (0099). */
export async function startServer(o: ServerOptions = {}): Promise<RunningServer> {
  const data = resolve(o.data ?? defaultServerData());
  // Its folder, and all it holds, for whoever runs it alone (0099): the workspaces it holds, private ones included.
  await mkdir(data, { recursive: true, mode: 0o700 });
  await chmod(data, 0o700);
  // One server to a folder (0099): a second, started by hand beside the service, would open the same workspaces as
  // the same devices, and write over the first's files.
  const unlock = await lockFolder(data);
  const signing = await serverKey(data);
  const key = signing.publicKey.toString('hex');
  // Its relay keeps its key (0850): its members name it in invite links and their answers, so a device joining gets
  // through it. Before any workspace's device starts, as they share the process's relay.
  const relayKey = await keepServerRelayKey(join(data, 'relay.json'));
  o.log?.(`relay: devices joining its workspaces get through it, by its key ${relayKey.slice(0, 8)}…`);
  // Where its web side will be, said to the members (0268: where its pages published are).
  let webAt: string | undefined;
  try {
    webAt = o.web ? webOrigin(o.web, o.web.port ?? (o.web.behindProxy ? WEB_PROXIED_PORT : 443)) : undefined;
  } catch {
    webAt = undefined;
  }
  // What it is called (0645): its `--name` or the name set in its settings, else its domain or address. Its pairing words,
  // its sign-in page and the app say it, and its device in each workspace takes it too (0856), so People there names the
  // server as Your servers does, not by the computer's name.
  const pairedName = o.name ?? o.web?.name ?? o.web?.domain ?? o.publicAddress ?? hostname().replace(/\.local$/, '');
  const peers: PeerOptions = Object.fromEntries(Object.entries({
    signing,
    person: null,
    deviceName: pairedName,
    // No local network to find devices on (a VPS): members reach it by its address or the DHT (0099).
    lan: false,
    // A workspace's whole history, copied as it joins, may be large: not cut off at a desktop's 2 GiB.
    maxFetchBytes: 64 * 1024 ** 3,
    // Every member of every workspace, and strangers: more than a device's 64 (0112).
    maxPeers: 1024,
    publicAddress: o.publicAddress,
    peerPort: o.peerPort ?? PEER_PORT,
    dhtPort: o.dhtPort ?? PEER_PORT,
    serveDht: o.serveDht,
    webOrigin: webAt,
    bootstrap: o.bootstrap,
    relays: o.relays,
    dialThisComputer: o.dialThisComputer,
    // Each member device said as it connects and goes: a server's log is how whoever runs it sees it working.
    sayConnections: true,
  }).filter(([, v]) => v !== undefined));
  // The settings' stores it carries, sealed, each as its person's (0830): given back to their recovery key at the meeting point.
  const settingsKept = new SettingsKept({ data, ...(o.log ? { log: o.log } : {}) });
  // The meeting point, made below once the server runs: told as a store is carried, to wait for its person too.
  let meeting: ServerMeeting | null = null;
  // Read before its hub starts, whose part asks it (0963); its folder let go of where it cannot be read (0832).
  await settingsKept.start().catch(async (e: Error) => {
    await unlock();
    throw e;
  });
  // Its own part of the hub (0311): its routes, and letting go of what it is out of; a settings' store at once (0963).
  const part = new ServerPart({
    ...(o.keepRemovedDays !== undefined ? { keepRemovedMs: o.keepRemovedDays * 24 * 3600_000 } : {}),
    settingsOf: (workspace) => settingsKept.whose(workspace),
    letGoOf: async (workspace) => {
      await settingsKept.forget(workspace);
      void meeting?.refresh().catch(() => undefined);
    },
    // Someone let in, or a workspace joined (1126): waited for at its meeting place from then on.
    peopleChanged: () => void meeting?.refresh().catch(() => undefined),
  });
  // Updating itself to each release (--auto-update, 0284): said in its hellos from the first, so a device about to
  // update to a release that changes the protocol does not hold it back for this server, which follows (0293).
  const updatesItself = o.updates === 'on';
  if (updatesItself) await setUpdatesItself(true);
  // Its own components (1001): those whose manifest says "scope": "server", Kuraa's own and those given, their parts made
  // below where its settings turn them on; given to no workspace's host, as they have no part there (Kuraa's own are a
  // group apart, serverFeatures, and a host loads none).
  const forServer = serverComponentsOf(o.components, o.log);
  let hub: RunningHub;
  try {
    hub = await startHub({
    server: part,
    // Each workspace's device key, apart from its folder: a join tried again is the same device (0099).
    deviceKeyFor: (workspace) => {
      if (!/^[0-9a-f]{16,64}$/.test(workspace)) throw new Error('Not a workspace id');
      return keptKey(join(data, 'devices', `${workspace}.json`));
    },
    // Let go of once its device is out of the workspace (0933): invited back, it joins as a new device, which the
    // members' firewalls do not refuse.
    forgetDeviceKey: async (workspace) => {
      if (!/^[0-9a-f]{16,64}$/.test(workspace)) throw new Error('Not a workspace id');
      await rm(join(data, 'devices', `${workspace}.json`), { force: true });
    },
    root: join(data, 'workspaces'),
    // Its device in a workspace it joins is called as the server is (0856), from the join's first record on; a
    // workspace it holds already takes the name as it opens (peers' deviceName, above).
    deviceName: pairedName,
    host: o.host ?? '127.0.0.1',
    port: o.port ?? SERVER_PORT,
    token: o.token,
    // Formats and features to read with; code run for the members' devices only where its operator turned it on (0368).
    // No backup either: backups are a person's, kept in their settings with their credentials (0059, 0115, 0422); a
    // server has no person, so the hub keeps none here (manageOnline). (A server device is a person's, and keeps theirs: 0382,
    // serverDevices.ts.)
    // What runs code given its components' options (1000 M1), where its operator turned it on.
    componentOptions: runCodeOptions(o.runCode),
    keptComponentOptions: () => codeOptionsKept(data),
    hosts: {
      // Kuraa's formats (0634: the host has none of its own), their services and manifests.
      types: standardTypes,
      formatServices: standardFormatServices,
      features: [...standardFeatures, ...nodeFeatures],
      manifests: [...standardManifests, ...nodeManifests, ...standardFormatManifests],
      languages: standardLanguages,
      run: {
        engines: o.runCode?.engines ?? [],
        renderFor: o.renderFor ?? 'nobody',
        // Code run for the members' devices where its operator turned it on (0368): sandboxed only (a server never takes
        // --allow-unsandboxed), for the members (a server has no person, so "its own" devices are none).
        ...(o.runCode ? {
          ...(o.runCode.environment ? { environment: o.runCode.environment } : {}),
          runFor: o.runCode.for ?? 'members',
          ...(o.runCode.maxRunMinutes !== undefined ? { maxRunMs: o.runCode.maxRunMinutes * 60_000 } : {}),
          ...(o.runCode.components ? { components: o.runCode.components } : {}),
        } : {}),
      },
    },
    peers,
    log: o.log,
    });
  } catch (e) {
    if (updatesItself) await setUpdatesItself(false);
    await unlock();
    throw e;
  }
  // Its people (0442, 0451, 0456): its owner and admins, who hand it workspaces from their own computers. Not started
  // (no DHT): said, and the server goes on, taking workspaces by `server join` as before; `server pair` tries again,
  // and offers no words while it is not listening.
  // Its own folder carried to how this version keeps it (0754, 1001: what its own components keep, into their folders),
  // before its settings and its components' parts read it.
  await carryServer({ data, server: true, log: (m) => o.log?.(`carries: ${m}`) });
  // Its settings (0638): shown to its owner and admins, changed by its owner, in effect as it next starts.
  const settings = new ServerSettingsFile({
    data,
    fixed: o.settings?.fixed ?? [...SETTING_KEYS],
    applied: o.settings?.applied ?? {},
    web: !!o.web,
    // Whether its accounts have a recovery key (0709): given at its start, outside the data folder; said beside them in the app.
    accountsRecovery: !!(o.web?.accounts?.recoveryKeyFile || process.env.KURAA_ACCOUNTS_RECOVERY_KEY || process.env.KURAA_ACCOUNTS_RECOVERY_KEY_FILE),
    released: o.settings?.released ?? false,
    ...(o.settings?.restart ? { restart: o.settings.restart } : {}),
    log: o.log,
  });
  // Where it takes reports (0936), from its component (1001 §5: server-reports, its option `takes`, off until turned on by
  // `server reports on` or its settings in the app): its web side's origin, while it runs and takes them; said to its
  // owner and admins, and to its accounts' people where its owner says.
  const reportsAt = async (): Promise<string | null> => (webAt && parts.options('server-reports')?.takes === true ? webAt : null);
  // Its accounts (0611), where its web side keeps them: made below, asked of by its owner and admins (0642).
  let accounts: Accounts | null = null;
  // The workspaces it gives its accounts' people (0698), with them; and what it sets for them (0699).
  let given: GivenWorkspaces | null = null;
  let forPeople: ForPeople | null = null;
  /** The workspaces it holds, with whose each is where one of its accounts' people handed it over (0697). */
  const withWhose = async (held: HeldWorkspaceStatus[]) => {
    const kept = (await forPeople?.keptBy()) ?? {};
    const names = new Map((await accounts?.list())?.map((a) => [a.person, a.name || a.email]));
    return held.map((w) => {
      const whose = w.workspace ? names.get(kept[w.workspace] ?? '') : undefined;
      return whose ? { ...w, whose } : w;
    });
  };
  /** A release newer than the one it runs, and where its notes are (0951). */
  const newerRelease = () => {
    const newer = o.releases?.newer() ?? null;
    return { newer, notes: (newer && o.releases?.notes?.(newer)) || null };
  };
  // Its own components (1001): their parts made below, once its people's requests are listened for.
  const parts = new ServerParts({ data, address: webAt ?? null, on: componentsKept(data).on, kept: () => componentsKept(data).options, ...(o.componentOptions ? { given: o.componentOptions } : {}), ...(o.log ? { log: o.log } : {}) });
  const paired = new Paired({
    keepSettings: async (person, workspace) => {
      await settingsKept.keep(person, workspace);
      void meeting?.refresh().catch(() => undefined);
    },
    settings,
    ...(o.releases ? { releases: o.releases } : {}),
    accounts: () => accounts,
    given: () => given,
    forPeople: () => forPeople,
    reportsAt,
    // Its own components' requests (1001 §3), while their parts run.
    parts: () => parts,
    // Of the workspaces named (their own ids), those it holds and is in, and the room they take (0699's limits).
    heldOf: async (ids) => {
      const want = new Set(ids);
      const here = new Set(hub.hub.list().filter((w) => w.workspace && want.has(w.workspace)).map((w) => w.id));
      const held = (await part.status()).filter((w) => here.has(w.id) && w.in);
      return { count: held.length, bytes: held.reduce((n, w) => n + (w.bytes ?? 0), 0) };
    },
    // With whose each is, of its accounts' people, where one handed it over (0697).
    about: async () => ({
      release: o.version ?? null,
      started: part.started,
      service: !!o.settings?.restart,
      disk: await statfs(data).then((f) => ({ free: f.bavail * f.bsize, total: f.blocks * f.bsize }), () => null),
      workspaces: await withWhose(await part.status()),
      ...newerRelease(),
      placed: o.releases?.placed() ?? null,
      canUpdate: !!o.releases && !o.releases.cannot(),
    }),
    // Its folder too (0783): a server holds its copies alone, and a folder left would be taken up again at its next
    // start as a join cut short.
    leave: async (workspace) => {
      const dir = hub.hub.list().find((w) => w.id === workspace)?.path;
      await hub.hub.remove(workspace);
      if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch((e: Error) => o.log?.(`[${workspace}] let go of; could not delete its folder: ${e.message}`));
    },
    data,
    signing,
    name: pairedName,
    ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}),
    // Its DHT node as its workspaces make it (node.ts): the listener may make it first.
    dht: { port: o.dhtPort ?? PEER_PORT, ...(o.serveDht === false ? { ephemeral: true } : {}) },
    join: (link) => hub.hub.joining.join(link),
    keyRevoked: (key) => hub.hub.nodes.keyRevoked(key),
    // Made one of its people's devices (0702): their server device, with a one-time link for a passkey on its web side.
    devices: () => serverDevices && site ? {
      // Who may (0950), as its owner lets them: the one rule (mayHaveDevice), as one is made.
      may: (person, role) => mayHaveDevice(o.web?.devicesFor, 'make', { role: () => !!role, account: async () => false, member: async () => (await hub.hub.nodes.workspacesOf(person)).length > 0 }),
      keyFor: async (person) => ({ key: await serverDevices!.deviceKey(person), box: await serverDevices!.deviceBox(person), ...serverDevices!.deviceXwing(person) }),
      make: async (person, vouched, you, xwing) => site!.deviceLink(await serverDevices!.makeDevice(person.id, vouched, you, xwing)),
      vaultFor: (person, box) => serverDevices!.vaultFor(person, box),
      openFor: (person, vault) => serverDevices!.openFor(person, vault),
    } : null,
    release: o.version ?? null,
    log: o.log,
  });
  part.use((req, res, url) => paired.api(req, res, url));
  await paired.start().catch((e: Error) => o.log?.(`pairings: not listening for workspaces handed over (${e.message}); tried again at the next server pair, and server join still works`));
  // Its own components' parts (1001), made once as it starts, where its settings turn them on (read as it starts: a
  // change takes effect at the next), before its web side answers for them.
  await parts.open(forServer);
  // The web side (0170): server devices, certificates, then the listener. Not started: the server stops, saying why.
  let web: RunningServer['web'];
  let certs: Certificates | null = null;
  let serverDevices: ServerDevices | null = null;
  let site: Web | null = null;
  let mail: { close(): void } | null = null;
  if (o.web) {
    const w = o.web;
    try {
      if (!/^[a-z0-9.-]+$/i.test(w.domain)) throw new Error(`--web-domain takes a domain name (docs.example.org), not "${w.domain}"`);
      if (!!w.tlsCert !== !!w.tlsKey) throw new Error('--tls-cert and --tls-key go together');
      if (w.behindProxy && w.tlsCert) throw new Error('Behind a proxy, the proxy has the certificates: --behind-proxy, or --tls-cert and --tls-key, not both');
      const port = w.port ?? (w.behindProxy ? WEB_PROXIED_PORT : 443);
      // Every address, IPv6's and IPv4's ('::'), where this computer has IPv6; else IPv4's alone, not a start that fails.
      const host = w.host ?? (w.behindProxy ? '127.0.0.1' : (await hasIpv6()) ? '::' : '0.0.0.0');
      if (!w.host && !w.behindProxy && host === '0.0.0.0') o.log?.('web: this computer has no IPv6: listening on IPv4 alone');
      if (w.behindProxy && !isLoopback(host) && !w.trustProxy?.length) throw new Error('Behind a proxy on another computer, name it with --trust-proxy');
      const origin = webOrigin(w, port);
      const name = w.name ?? w.domain;
      // What it sets for the people using it (0699): for every server device here (0950), and its accounts' people's apps.
      forPeople = new ForPeople({ file: join(data, 'for-people.json'), log: o.log, changed: () => given?.changed(), reportsAt });
      serverDevices = new ServerDevices({ data, server: hub.hub.nodes, ...(o.runCode ? { runCode: o.runCode } : {}), staticDir: w.staticDir, name, peers: { bootstrap: o.bootstrap, relays: o.relays, ...(o.dialThisComputer ? { dialThisComputer: true } : {}) }, idleMs: w.serverDeviceIdleMs, timings: w.serverDeviceTimings, ...(w.deviceMemory ? { deviceMemory: w.deviceMemory } : {}),
        // This server, as each server device's person's Your servers shows it (0539): as its pairing words name it, and their role.
        // With what its owner sets for the people using it (0699, 0950), laid over their settings there.
        here: async (person) => ({ name: pairedName, key: signing.publicKey.toString('hex'), role: paired.people.roleOf(person), ...(forPeople ? { sets: await forPeople.forYou() } : {}) }),
        // Who may use theirs (0950): the one rule (mayHaveDevice), as one is used.
        mayUse: (person) => mayHaveDevice(w.devicesFor, 'use', { role: () => !!paired.people.roleOf(person), account: async () => !!accounts && (await accounts.holds(person)), member: async () => (await hub.hub.nodes.workspacesOf(person)).length > 0 }),
        // An account's person's passkeys are their account's (0713: one store), made below where accounts are on.
        // Accounts that cannot be read (their key missing: Accounts says why) stop no one else signing in.
        // Accounts on and not to be read: thrown, never taken for none (0832), which read a server device as one nothing
        // opens any more (its passkeys its account's) and removed it, keys, sessions and copies.
        passkeysOf: async (person) => (accounts ? accounts.passkeyStore(person).catch((e: Error) => {
          o.log?.(`server devices: the accounts could not be read for a person's passkeys: ${e.message}`);
          throw e;
        }) : null),
        log: o.log });
      await serverDevices.start();
      // Accounts off, where they were on: their people's passkeys given back to their server devices, to sign in by (0713).
      if (!w.accounts) await serverDevices.giveBackPasskeys(join(data, 'accounts.json')).catch((e: Error) => o.log?.(`server devices: accounts' passkeys not given back to their server devices: ${e.message}`));
      if (!w.behindProxy) {
        certs = w.tlsCert ? await fromFiles(w.tlsCert, w.tlsKey!, o.log) : await fromAcme({ data, domain: w.domain, httpHost: host, httpPort: w.httpPort ?? 80, origin, email: w.email, staging: w.staging, log: o.log });
      }
      // Accounts (0611), where whoever runs it offers them: mail is how an address is proved, so none without it.
      if (w.accounts) {
        const a = w.accounts;
        let send = a.mailer;
        if (!send) {
          if (!a.smtp || !a.mailFrom) throw new Error('Accounts send mail: --accounts takes --smtp and --mail-from');
          const smtp = await smtpMailer(a.smtp, a.mailFrom, o.log);
          mail = smtp;
          send = smtp.send;
        }
        // Their workspaces kept here too (0697): said to the app with where this server listens for them.
        const at = (await serverAdds()).addKeyPair(signing.secretKey).publicKey.toString('hex');
        const keepsAt = a.keepWorkspaces ? at : undefined;
        // The key their identities' keys are sealed with at rest (0702, M2), kept apart from the data folder: made with
        // the first account; where accounts are kept already and it is missing, they are not opened (Accounts says so).
        const sealKeyFile = accountsKeyFile(data, a.keyFile);
        const sealKey = await accountsKey(sealKeyFile, !(await accountKeysSealed(join(data, 'accounts.json'))));
        // Its recovery key (0709), outside the data folder: with it, a passcode mailed restores an account; without, it signs in only.
        const recovery = await accountsRecoveryKey(data, a.recoveryKeyFile);
        if (!recovery) o.log?.(`web: accounts have no recovery key here: a passkey added by a passcode mailed signs in only, and every passkey needs a PRF; to let mail restore an account, give --accounts-recovery-key-file (the command “accounts new-recovery-key <file>” makes one), kept outside the data folder and its backups`);
        const serverDevicesHere = serverDevices;
        accounts = new Accounts({
          sealKey, sealKeyFile, recoveryKey: recovery?.key ?? null,
          // A passkey removed from an account, which its server device signs in by too (0713): the sessions it signed in ended.
          passkeyRemoved: async (person, id) => serverDevicesHere?.passkeyGone(person, id),
          // An account deleted, its server device opened by it no more (0709), its passkeys kept there (0713).
          accountGone: async (person, passkeys) => serverDevicesHere?.accountGone(person, passkeys),
          // An identity moved here whose person has a server device here: its passkeys the account's (0713).
          accountMade: async (person) => void (await serverDevicesHere?.joinPasskeys(person)),
          // Its own device for a person: what their own key is never sealed to (1041, decision 3).
          serverDeviceKey: async (person) => serverDevicesHere?.deviceKey(person),
          file: join(data, 'accounts.json'), mail: send, serverKey: key, name, origin, domains: a.domains, ...(a.byInvitation ? { byInvitation: true } : {}), ...(keepsAt ? { keepsAt } : {}), at, log: o.log,
        });
        const kept = accounts;
        // Passkeys given back to a server device's folder while accounts were off here (giveBackPasskeys), joined to its
        // person's account's again.
        await serverDevices.joinPasskeys().catch((e: Error) => o.log?.(`server devices: passkeys not joined to their accounts' (tried again at the next start): ${e.message}`));
        given = new GivenWorkspaces({
          file: join(data, 'given.json'), log: o.log,
          // Those with an account here a workspace is newly given, told by mail (0698), unless they are in it already.
          told: (g) => void kept.tellGiven(g, async (person) => (await hub.hub.nodes.workspacesOf(person)).some((w) => w.workspace === g.workspace))
            .catch((e: Error) => o.log?.(`accounts: not told of a workspace given: ${e.message}`)),
        });
        o.log?.(`web: accounts are on${a.domains?.length ? `, for addresses at ${a.domains.join(', ')}` : ''}${a.byInvitation ? ', by invitation alone' : ''}${keepsAt ? ', their workspaces kept here too' : ''}: identities kept here, in its control`);
      }
      site = new Web({ accounts, given, forPeople, parts, domain: w.domain, origin, host, port, tls: certs?.current ?? null, trustProxy: w.trustProxy, staticDir: w.staticDir, serverDevices, server: hub.hub.nodes, serverKey: key, sign: (m) => signHex('device', signing, m), listenAt: (await serverAdds()).addKeyPair(signing.secretKey).publicKey.toString('hex'), meetAt: (await meetingPoint()).meetKeyPair(signing.secretKey).publicKey.toString('hex'), name, ...(w.source ? { source: w.source } : {}), log: o.log });
      const at = await site.start();
      certs?.onChange((tls) => site!.setTls(tls));
      web = { origin, url: `${certs ? 'https' : 'http'}://${isLoopback(host) || host === '::' || host === '0.0.0.0' ? 'localhost' : host}:${at.port}`, serverDevices, web: site };
    } catch (e) {
      await site?.close().catch(() => undefined);
      await parts.close();
      mail?.close();
      await certs?.close().catch(() => undefined);
      await serverDevices?.close().catch(() => undefined);
      await paired.close().catch(() => undefined);
      await hub.close().catch(() => undefined);
      await unlock();
      throw e;
    }
  }
  // The meeting point (0806, step 2): waiting for its people, for a device of theirs with nothing but their recovery key.
  // Not started (no DHT): said, and the server goes on.
  meeting = new ServerMeeting({
    signing, name: () => pairedName, hub: hub.hub.nodes, log: o.log,
    ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}),
    dht: { port: o.dhtPort ?? PEER_PORT, ...(o.serveDht === false ? { ephemeral: true } : {}) },
    people: () => [...paired.people.everyone(), ...(serverDevices?.list() ?? []).map((e) => ({ id: e.person, name: e.name })), ...settingsKept.people()],
    youOf: async (person) => serverDevices?.youSourceOf(person) ?? null,
    settingsOf: (person) => settingsKept.of(person),
  });
  await meeting.start().catch((e: Error) => o.log?.(`meeting point: not waiting for its people (${e.message}); a device of theirs with only their recovery key will not find this server until it starts again`));
  const address: ServerAddress = { url: hub.url, token: hub.token, key, pid: process.pid, version: o.version ?? null, updates: o.updates ?? 'off' };
  const file = join(data, 'server.json');
  // Readable only by whoever runs it: it holds the access code. Written whole (a command reading it meanwhile finds
  // the old or the new), and as soon as the API listens. Not written (a full disk): the server goes on, and says so.
  try {
    await writePrivate(file, JSON.stringify(address, null, 1));
  } catch (e) {
    o.log?.(`could not write ${file} (${(e as Error).message}): kuraa server join and list cannot find this server until it can`);
  }
  return {
    hub, key, data, ...(web ? { web } : {}),
    sweep: (now) => part.sweep(now),
    summary: () => part.summary(),
    close: async () => {
      try {
        // The web side first: no one signed in, every server device stopped (each its edits written and committed), then the server.
        await site?.close().catch(() => undefined);
        // Its components' parts (1001), each waited for no longer than the limit: nothing asks them now.
        await parts.close();
        mail?.close();
        await certs?.close().catch(() => undefined);
        await serverDevices?.close().catch(() => undefined);
        await meeting?.close().catch(() => undefined);
        await paired.close().catch(() => undefined);
        await settingsKept.close().catch(() => undefined);
        await hub.close();
      } finally {
        if (updatesItself) await setUpdatesItself(false);
        // Only its own: another started since in the same folder keeps its.
        const now = await readAddress(data).catch(() => null);
        if (now?.pid === process.pid && now.url === hub.url) await rm(file, { force: true });
        await unlock();
      }
    },
  };
}

/** The folders this process holds (lockFolder). */
const heldHere = new Set<string>();

/** Another server holds the folder (0121): a refusal, not a version that failed to start (apps/kuraa's selfupdate.ts counts none). */
export class LockHeld extends Error {}

/**
 * Hold a server's folder alone (0099): `server.lock`, made only if there is none, naming this process and when the
 * computer started (0121; the host's processLock.ts, which your settings' store shares); one naming a process that has
 * gone (stopped hard, or before a restart of the computer) is taken over. Refused if another server runs from it.
 * Returns how to let it go.
 */
async function lockFolder(data: string): Promise<() => Promise<void>> {
  const file = join(data, 'server.lock');
  // This process's own: a lock naming it is held, not left over, where it holds it (a second server in one process).
  if (heldHere.has(file)) throw new Error(`Another server is running from ${data} (this process)`);
  heldHere.add(file);
  const took = await lockForProcess(file, { mode: 0o600 }).catch((e: unknown) => ({ failed: e }));
  if (!('release' in took)) {
    heldHere.delete(file);
    if ('failed' in took) throw took.failed;
    throw new LockHeld(`Another server is running from ${data} (process ${took.heldBy}): stop it first (as a service: systemctl --user stop kuraa)`);
  }
  return async () => {
    heldHere.delete(file);
    await took.release();
  };
}

/**
 * How the server in a folder is reached, as it wrote it when it started. `waitMs`:
 * how long to wait for one that is starting (a restart takes a moment, its file
 * gone meanwhile).
 */
export async function readAddress(data = defaultServerData(), o: { waitMs?: number } = {}): Promise<ServerAddress> {
  const file = join(resolve(data), 'server.json');
  const until = Date.now() + (o.waitMs ?? 0);
  for (;;) {
    let text: string | null = null;
    try {
      text = await readFile(file, 'utf8');
      // eslint-disable-next-line kuraa/read-not-absent -- retried
    } catch { /* not running, or starting */ }
    if (text !== null) {
      const a = JSON.parse(text) as Partial<ServerAddress>;
      if (typeof a.url !== 'string' || typeof a.token !== 'string' || typeof a.key !== 'string') throw new Error(`${file} is damaged: start the server again`);
      // Left by a server stopped hard (its process gone): not one running; one may be starting.
      if (typeof a.pid !== 'number' || processAlive(a.pid)) return a as ServerAddress;
    }
    if (Date.now() >= until) throw new Error(`No server is running from ${resolve(data)}: start it (as a service: systemctl --user start kuraa; by hand: kuraa server, or pnpm server)`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** How long a command waits for a server that is starting, or restarting. */
const STARTING_MS = 20_000;

/**
 * Ask the running server: its API, with its access code; the answer, or why not.
 * Over node:http, with no time limit of its own (a join copying a large workspace
 * takes as long as it takes: fetch's would give up after five minutes). A server
 * not answering yet (restarting) is asked again, for a while.
 */
function ask<T>(a: ServerAddress, path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
  const until = Date.now() + STARTING_MS;
  const once = () => new Promise<T>((done, fail) => {
    const body = o.body === undefined ? undefined : JSON.stringify(o.body);
    const req = request(a.url + path, { method: o.method ?? 'GET', headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json', ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, (res) => {
      const parts: Buffer[] = [];
      res.on('data', (d: Buffer) => parts.push(d));
      res.on('end', () => {
        let answer: T & { error?: string };
        try {
          answer = JSON.parse(Buffer.concat(parts).toString('utf8')) as T & { error?: string };
        } catch {
          answer = {} as T & { error?: string };
        }
        if ((res.statusCode ?? 500) >= 400) fail(new Error(answer.error ?? `The server answered ${res.statusCode}`));
        else done(answer);
      });
      res.on('error', fail);
    });
    req.on('error', (e: NodeJS.ErrnoException) => fail(Object.assign(new Error(`The server at ${a.url} does not answer: is it running?`), { code: e.code })));
    req.end(body);
  });
  const attempt = async (): Promise<T> => {
    try {
      return await once();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ECONNREFUSED' && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 500));
        return attempt();
      }
      throw e;
    }
  };
  return attempt();
}

/**
 * A route of the running server asked as its definition says (0831 R10e: core-routes' SERVER_OWN and the hub's
 * HUB_WORKSPACES): its params filled in, its query and body sent, its answer as the definition says.
 */
function call<D extends CoreRoute>(a: ServerAddress, def: D, ...[input]: CoreInputOptional<D> extends true ? [CoreInput<D>?] : [CoreInput<D>]): Promise<CoreReply<D>> {
  const given = (input ?? {}) as { params?: Readonly<Record<string, string>>; query?: unknown; body?: unknown };
  return ask<CoreReply<D>>(a, addressOf(def, given), { method: def.method, body: given.body });
}

/** A workspace the server holds, and whether the workspace has taken it in yet (its join reached the policy there). */
export type ServerWorkspace = HeldWorkspace;

/** How a join is going, as the server says it (its steps, and how far a copy is). */
export type JoinStep = JoinStatus;

/**
 * Bring a workspace onto the running server, by an invite link for a server
 * (0099). `progress`: how it is going, each time that changes (asked every
 * second, while the join itself is asked once, and waited for however long).
 */
export async function joinServer(link: string, data = defaultServerData(), o: { progress?: (s: JoinStep) => void } = {}): Promise<ServerWorkspace> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  const id = randomBytes(12).toString('base64url');
  let said = '';
  let polling = true;
  const poll = async () => {
    while (polling) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!polling) return;
      const now = await call(a, HUB_WORKSPACES.join, { params: { id } }).catch(() => null);
      const text = JSON.stringify(now);
      if (now && polling && text !== said) {
        said = text;
        o.progress?.(now);
      }
    }
  };
  const watching = o.progress ? poll() : Promise.resolve();
  try {
    const { workspace } = await call(a, HUB_WORKSPACES.add, { body: { kind: 'join', invitation: link, progress: id } });
    const held = (await listing(a)).find((w) => w.id === workspace.id);
    if (!held) throw new Error('The server joined, but does not list the workspace: see its log');
    return held;
  } finally {
    polling = false;
    await watching;
  }
}

/** What the running server holds (GET /hub/api/server): each workspace, and whether it has taken the server in. */
const listing = async (a: ServerAddress) => (await call(a, SERVER_OWN.held)).workspaces;

/** Let go of a workspace the running server holds (its copy here taken away): `id` as `list` says it. */
export async function removeFromServer(id: string, data = defaultServerData()): Promise<void> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  await call(a, HUB_WORKSPACES.remove, { params: { id }, query: {} });
}

/** How the running server stands (0112): its release, since when it runs, and each workspace's members, latest work and size. */
export interface ServerStatus {
  key: string;
  pid: number;
  version: string | null;
  updates: 'off' | 'on';
  started: number;
  /** The git it runs, as `git --version` says it (0151); null from a server that does not say. */
  git: string | null;
  workspaces: HeldWorkspaceStatus[];
  /** The folders a start of it set aside, as it could not tell them for workspaces (0832). */
  setAside: string[];
}

export async function statusServer(data = defaultServerData()): Promise<ServerStatus> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  const s = await call(a, SERVER_OWN.status);
  return { key: a.key, pid: a.pid, version: a.version ?? null, updates: !a.updates || a.updates === 'off' ? 'off' : 'on', started: s.started, git: s.git ?? null, workspaces: s.workspaces, setAside: s.setAside ?? [] };
}

/**
 * Give up the running server's key (0112), its first step: in every workspace it
 * holds, it blocks its own key, so no owner need. Noted in its folder, for the
 * second step (startAfresh) to know it was.
 */
export async function retireServerKey(data = defaultServerData()): Promise<KeyRetired[]> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  const { workspaces } = await call(a, SERVER_OWN.retireKey, { body: {} });
  // What the second step goes by (0121): its key, and the workspaces where its drop did not count, or no member heard it.
  const note = { key: a.key, failed: workspaces.filter((w) => !w.dropped).map((w) => w.name), unheard: workspaces.filter((w) => w.dropped && !w.heardBy).map((w) => w.name) };
  await writeAtomic(join(resolve(data), 'retired-key'), `${JSON.stringify(note)}\n`, { mode: 0o600 });
  return workspaces;
}

/**
 * Its second step, the server stopped (0112): the old key put aside
 * (keys-retired/), and every workspace's copy and device key deleted, with its
 * server devices (0453, L5), so the next start makes a new key and holds nothing; each workspace's owner then
 * invites it again. `force`: though its key was not given up first (the old
 * key is then blocked only where an owner blocks it). Returns the workspaces it
 * held, by name.
 */
export async function startAfresh(data = defaultServerData(), o: { force?: boolean } = {}): Promise<string[]> {
  const dir = resolve(data);
  // A server's folder (0121), not another given by mistake: its key, or its workspaces.
  // eslint-disable-next-line kuraa/read-not-absent -- refused: nothing changed
  if (!existsSync(join(dir, 'signing.json')) && !existsSync(join(dir, 'workspaces')) && !existsSync(join(dir, 'devices'))) throw new Error(`${dir} is not a server's folder`);
  const unlock = await lockFolder(dir);
  try {
    // Its key as it is: read, never made (serverKey would make one where there is none).
    // eslint-disable-next-line kuraa/read-not-absent -- only what is shown
    const key = existsSync(join(dir, 'signing.json')) ? (await serverKey(dir)).publicKey.toString('hex') : null;
    // eslint-disable-next-line kuraa/read-not-absent -- refused without --force
    const note = await readFile(join(dir, 'retired-key'), 'utf8').then((t) => JSON.parse(t) as { key?: string; failed?: string[]; unheard?: string[] }, () => null);
    if (!o.force) {
      if (!key || note?.key !== key) throw new Error('This server has not given up its key in its workspaces: start it, run new-key while it runs, then again once it is stopped (or --force, and ask each owner to block it)');
      if (note.failed?.length) throw new Error(`Its key was not blocked in ${note.failed.join(', ')}: start it, and run new-key again while it runs (or --force, and ask those owners to block it)`);
      if (note.unheard?.length) throw new Error(`No member was online to hear its key was given up in ${note.unheard.join(', ')}: start it, wait until one is, and run new-key again while it runs (or --force: its owner then blocks it)`);
    }
    const registry = join(dir, 'workspaces', '.kuraa-workspaces.json');
    // eslint-disable-next-line kuraa/read-not-absent -- only the names said once removed
    const held = await readFile(registry, 'utf8').then((t) => (JSON.parse(t) as { name?: string }[]).map((w) => String(w.name ?? '')), () => [] as string[]);
    // The copies first, the key last (0121): stopped halfway, the next start is still the old server, which holds less.
    await rm(join(dir, 'workspaces'), { recursive: true, force: true });
    await rm(join(dir, 'devices'), { recursive: true, force: true });
    // Its server devices too, their keys, sessions and passkeys with them (0453, L5): a server given a new key because its
    // computer may be in other hands starts with no one signed in. Its owner and admins (people.json, 0456) stay: their
    // identities are no secret, and the first to pair again must not take it.
    await rm(join(dir, 'server-devices'), { recursive: true, force: true });
    if (key) {
      const aside = join(dir, 'keys-retired');
      await mkdir(aside, { recursive: true, mode: 0o700 });
      await rename(join(dir, 'signing.json'), join(aside, `signing-${key.slice(0, 8)}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
    }
    await rm(join(dir, 'retired-key'), { force: true });
    return held;
  } finally {
    await unlock();
  }
}

/**
 * Pair the running server with a person (0442, 0456): four words to type in the app (Settings › You › Your servers),
 * for ten minutes, making whoever types them its owner where it has none, else an admin; with `owner`, the owner.
 * `until`: how the offer ended, once it has (paired, expired, refused: too many wrong tries, cancelled).
 */
/**
 * Pairing words from the running server (0442, 0456), once it has announced them (a minute at most, or why not): how the
 * offer ends, `until`, once the app has claimed its role (`paired`), not merely taken the words; `taken` called as they
 * are.
 */
export async function pairServer(data = defaultServerData(), o: { owner?: boolean; taken?: () => void } = {}): Promise<{ code: string; expires: number; until: Promise<string> }> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  const { id, code, expires } = await call(a, SERVER_OWN.pair, { body: o.owner ? { role: 'owner' } : {} });
  const until = (async () => {
    let taken = false;
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      const s = await call(a, SERVER_OWN.offer, { params: { id } });
      if (s.taken && !taken) {
        taken = true;
        o.taken?.();
      }
      if (s.state !== 'waiting') return s.state;
    }
  })();
  return { code, expires, until };
}

/** The running server's owner and admins (0451). */
export async function peopleServer(data = defaultServerData()): Promise<PeopleShown> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  return call(a, SERVER_OWN.people);
}

/** An admin of the running server made its owner (0451), by id or a part of it; the owner before stays an admin. Its full id. */
export async function ownerServer(id: string, data = defaultServerData()): Promise<string> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  return (await call(a, SERVER_OWN.makeOwner, { params: { id }, body: {} })).id;
}

/** Someone with a role on the running server taken off (0451): an admin, or the owner. Its full id. */
export async function unadminServer(id: string, data = defaultServerData()): Promise<string> {
  const a = await readAddress(data, { waitMs: STARTING_MS });
  return (await call(a, SERVER_OWN.remove, { params: { id } })).id;
}

/** The workspaces the running server holds. */
export async function listServer(data = defaultServerData()): Promise<ServerWorkspace[]> {
  return listing(await readAddress(data, { waitMs: STARTING_MS }));
}
