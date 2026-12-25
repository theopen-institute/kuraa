// Starts a released Kuraa with one of Kuraa's components at the version here in place of the one it carries (1034), for
// the browser tests: what a component released on its own (0944) meets, as `pnpm component-tests <id> --in <version>`
// asks (KURAA_E2E_RELEASED, KURAA_E2E_COMPONENT).
//
// The app is its release's own code, as the desktop app downloads it (update-<version>-<platform>.code.tar.br: 0280),
// started as the shell starts it, with nothing of this checkout in it. One thing in it is changed: the catalogue key it
// trusts, which becomes one made here, as Kuraa's own signs in the workflow Component alone. The component is built and
// zipped as its release would be, listed in a catalogue signed with that key, and put where the app keeps what it has
// fetched: the app chooses it, or not, as it would on anyone's computer.
//
// The specs are written for a host with one workspace, at `/api/…` (serve.ts); an app's are at `/w/<id>/api/…`. So it is
// reached through a server here that passes everything on, those requests to its one workspace.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage } from 'node:http';
import { connect } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress } from 'node:zlib';
import { ed25519 } from '@noble/curves/ed25519.js';
import { CATALOGUE_BASE, CATALOGUE_KEYS } from '../../../core/host/src/catalogue.js';
import { fetchVersion } from '../../../core/host/src/catalogue-fetched.js';
import { CATALOGUE_DIR } from '../../../core/host/src/catalogue-store.js';
import { createPerson, readPerson } from '../../../core/host/src/peers/person.js';
import { buildArchive, nextCatalogue, publicKeyOf, writeCatalogue } from '../../scripts/component-release.js';
import { E2E } from './env.js';
import { freshWorkspace } from './workspace.js';

const VERSION = process.env.KURAA_E2E_RELEASED!;
const ID = process.env.KURAA_E2E_COMPONENT!;
const PLATFORM = `${({ darwin: 'mac', win32: 'windows', linux: 'linux' } as { [os: string]: string })[process.platform]}-${process.arch}`;
const say = (m: string) => console.log(`[released] ${m}`);

/** The release's code, downloaded once and kept (a release's files never change): a folder of its own for each run. */
async function releasedCode(into: string): Promise<void> {
  const name = `update-${VERSION}-${PLATFORM}.code.tar.br`;
  const cache = process.env.KURAA_RELEASED_CACHE || join(homedir(), '.cache', 'kuraa-released');
  const kept = join(cache, name);
  if (!existsSync(kept)) {
    mkdirSync(cache, { recursive: true });
    const r = await fetch(`https://github.com/theopen-institute/kuraa/releases/download/v${VERSION}/${name}`);
    if (!r.ok || !r.body) throw new Error(`${name} could not be downloaded: ${r.status}`);
    const part = `${kept}.${process.pid}`;
    await pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(part));
    renameSync(part, kept);
  }
  mkdirSync(into, { recursive: true });
  const tar = spawn('tar', ['-x', '-C', into], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise<void>((ok, no) => tar.on('error', no).on('close', (code) => (code ? no(new Error(`${name} could not be unpacked`)) : ok())));
  await Promise.all([pipeline(Readable.from([readFileSync(kept)]), createBrotliDecompress(), tar.stdin), done]);
}

/** The key the app trusts made ours: said in its code once for each key it carries, each of one length. */
function trusting(code: string, key: string): void {
  const main = join(code, 'kuraa-desktop-main.mjs');
  const was = readFileSync(main, 'utf8');
  const kuraas = CATALOGUE_KEYS.find((k) => was.includes(k));
  if (!kuraas) throw new Error(`Kuraa ${VERSION} carries none of the catalogue keys known here: it takes no component of the catalogue`);
  writeFileSync(main, was.replaceAll(kuraas, key));
}

const base = mkdtempSync(join(tmpdir(), 'kuraa-released-'));
const code = join(base, 'code');
const data = join(base, 'data');
const components = join(data, 'components');
const home = join(base, 'home');
mkdirSync(home, { recursive: true });
const secret = ed25519.utils.randomSecretKey();
const [built] = await Promise.all([buildArchive(ID, join(base, 'built')), releasedCode(code)]);
trusting(code, publicKeyOf(secret));

// The component as the app fetched it: its catalogue, and its archive checked against that and unpacked.
const listed = { version: built.version, package: built.package, manifest: { ...built.manifest }, writes: [], archive: { url: `${CATALOGUE_BASE}${ID}/${ID}-${built.version}.zip`, size: built.size, sha256: built.sha256 }, withdrawn: false };
writeCatalogue(nextCatalogue(null, { id: ID, label: built.manifest.label ?? ID, description: '', author: { name: 'Kuraa' } }, listed), join(components, CATALOGUE_DIR), secret);
await fetchVersion(components, ID, listed, async () => new Response(readFileSync(built.file)));

freshWorkspace();
if (!(await readPerson())) await createPerson('E2E');
// The access code the specs give, as the app keeps it from one start to the next (0244).
writeFileSync(join(data, 'hub-address.json'), JSON.stringify({ token: E2E.token }));

const tag = randomBytes(32).toString('hex');
const app = spawn(process.execPath, [join(code, 'kuraa-desktop.mjs')], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: {
    ...process.env, KURAA_SHELL_TAG: tag, KURAA_APP_VERSION: VERSION, KURAA_USER_DATA: data, KURAA_LOGS: join(base, 'logs'), KURAA_CATALOGUE_URL: 'off',
    // Its workspaces' folder and all else it would keep at home: none of whoever runs the tests.
    HOME: home, USERPROFILE: home,
    KURAA_TIMINGS: JSON.stringify({ flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 }),
  },
});
const started = new Promise<{ url: string; token: string }>((ok, no) => {
  app.on('exit', (c) => no(new Error(`Kuraa ${VERSION} stopped as it started (${c})`)));
  createInterface({ input: app.stdout }).on('line', (line) => {
    // Its lines to the shell: with the shell's tag (0966), and without in a release before that.
    const told = [`@kuraa ${tag} `, '@kuraa '].find((x) => line.startsWith(x));
    if (!told) return void console.log(line);
    const m = JSON.parse(line.slice(told.length)) as { id?: number; ok?: { url: string; token: string }; error?: string };
    if (m.id !== 1) return;
    if (m.ok) ok(m.ok);
    else no(new Error(`Kuraa ${VERSION} did not start: ${m.error}`));
  });
});
app.stdin.write(`${JSON.stringify({ id: 1, op: 'start' })}\n`);
const hub = await started;
if (hub.token !== E2E.token) throw new Error('the app did not take the access code it was given');

const asked = async (path: string, body?: object) => {
  const r = await fetch(`${hub.url}${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!r.ok) throw new Error(`${path} answered ${r.status}: ${await r.text()}`);
  return r.json() as Promise<unknown>;
};

// `--ask`: only whether this app takes the component, by what it says itself. Exits 0 where it runs it, 3 where it refuses it.
if (process.argv.includes('--ask')) {
  const { catalogue: c } = (await asked('/hub/api/settings')) as { catalogue: { inUse: Record<string, { version: string }>; offered: Record<string, { problem?: string }>; failed: Record<string, Record<string, string>> } };
  const runs = c.inUse[ID]?.version === built.version;
  const failed = c.failed[ID]?.[built.version];
  say(`Kuraa ${VERSION} ${runs ? 'runs' : failed ? 'could not load' : 'does not take'} ${ID} ${built.version}${runs ? '' : `: ${failed ?? c.offered[ID]?.problem ?? 'it carries that version, or a newer one, itself'}`}`);
  app.removeAllListeners('exit');
  app.on('exit', () => {
    rmSync(base, { recursive: true, force: true });
    process.exit(runs ? 0 : failed ? 1 : 3);
  });
  app.stdin.end();
  await new Promise(() => undefined);
}

const { workspace } = (await asked('/hub/api/workspaces/open', { path: E2E.dir, init: false })) as { workspace: { id: string } };

const mine = (url = '/') => (/^\/(api|git)\b/.test(url) ? `/w/${workspace.id}${url}` : url);
const to = { host: '127.0.0.1', port: Number(new URL(hub.url).port) };
const server = createServer((req, res) => {
  const on = request({ ...to, method: req.method, path: mine(req.url), headers: req.headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  on.on('error', () => res.destroy());
  res.on('close', () => on.destroy());
  req.pipe(on);
});
// A room's socket: its request as it came, then both ways as they are.
server.on('upgrade', (req: IncomingMessage, socket, head) => {
  const on = connect(to, () => {
    const headers = req.rawHeaders.flatMap((h, i) => (i % 2 ? [] : [`${h}: ${req.rawHeaders[i + 1]}`]));
    on.write(`${req.method} ${mine(req.url)} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
    on.write(head);
    socket.pipe(on).pipe(socket);
  });
  on.on('error', () => socket.destroy());
  socket.on('error', () => on.destroy());
});
server.listen(E2E.port, '127.0.0.1', () => say(`Kuraa ${VERSION} with ${ID} ${built.version} at ${E2E.url}`));

let stopping = false;
app.on('exit', (c) => {
  if (!stopping) say(`Kuraa ${VERSION} stopped (${c})`);
  rmSync(base, { recursive: true, force: true });
  process.exit(stopping ? 0 : 1);
});
const stop = () => {
  stopping = true;
  app.stdin.end();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
