// Kuraa's own components released on their own (0944 §3): one built alone, as a component from elsewhere is (the
// template's build, dev/tools/component-template/build.mjs: its halves bundled, what Kuraa shares left out), its
// package.json as it would be published, and the whole put in one zip file whose bytes are the same each time it is
// built from the same sources, so its hash in the catalogue names it. The host unpacks it as it unpacks any zip of a
// component (component-sources.ts' unpackZip).
//
//   pnpm component-release <id>            origin's main's version of it released (its version set in its package.json
//                                          with the change, and merged): refused where that version is out already; its
//                                          tag component/<id>@<version> pushed, which starts the workflow Component
//                                          (.github/workflows/component.yml): it tests the component (1034:
//                                          component-tests.ts), builds it there, puts its zip on GitHub Pages and the next catalogue beside it, signed with the catalogue
//                                          environment's CATALOGUE_SIGNING_KEY. Each week it renews the catalogue; a
//                                          version is withdrawn by running it by hand (gh workflow run component.yml)
//   pnpm component-release <id> --dry [--out <folder>]   the zip built and checked, and its catalogue entry said
//   pnpm component-release --new-key       a catalogue key made (the owner's, once): its secret half written to
//                                          ~/.tauri/kuraa-catalogue.key, its public half said
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { ed25519 } from '@noble/curves/ed25519.js';
import { zipSync, type Zippable } from 'fflate';
import { checkComponent, declaredIn } from '../tools/component-test/src/index.js';
import { CATALOGUE_BASE, CATALOGUE_URL, catalogueSchema, readCatalogue, type Catalogue, type CatalogueComponent, type CatalogueVersion } from '../../core/host/src/catalogue.js';
import table from '../../core/host/shared-modules.json' with { type: 'json' };
import { packageDir, workspacePackages } from './package-folders.mjs';

export interface Manifest { id: string; label?: string; description?: string; host?: string; page?: string; runtimes?: string[]; requires?: { [p: string]: string }; uses?: { [p: string]: string } }
export interface Package { name: string; version: string; kuraa?: Manifest; dependencies?: { [name: string]: string }; optionalDependencies?: { [name: string]: string }; peerDependencies?: { [name: string]: string } }

const TEMPLATE = join(import.meta.dirname, '../tools/component-template/build.mjs');
type BuildComponent = (root: string, o: { outDir: string; host?: string; page?: string }) => Promise<void>;

/** A package of Kuraa's own by its folder's name. */
const read = (dir: string) => JSON.parse(readFileSync(join(packageDir(dir), 'package.json'), 'utf8')) as Package;

/** Kuraa's own components with code (a host or a page half), from components/: each its folder, package and manifest. */
export function ownComponents(): { dir: string; at: string; pkg: Package; m: Manifest }[] {
  return workspacePackages()
    .filter((p) => p.at.startsWith('components/'))
    .flatMap((p) => {
      const pkg = JSON.parse(readFileSync(join(p.dir, 'package.json'), 'utf8')) as Package;
      return pkg.kuraa && (pkg.kuraa.host || pkg.kuraa.page) ? [{ dir: p.name, at: p.dir, pkg, m: pkg.kuraa }] : [];
    });
}

const modules = table.modules as { name: string; host?: boolean; page?: boolean; range?: string }[];
const packageOf = (spec: string) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!);
/** A kit (0403, 0434): feature-kit and the kits of points, each `…-kit` of Kuraa's own. */
const isKit = (name: string) => /^@kuraa-writer\/[a-z]+-kit$/.test(name);

/**
 * Its peers as a component from elsewhere names them: each package it depends on, or names as a peer already (a host
 * half alone names feature-kit so, as run-kit does), that the host or the page shares, at the range the table says;
 * a kit `>=` its major (0434 §3: its points say where it runs, not the kit's number); else at its own version's major
 * (a component's contract). And the package of each point its manifest names, though it imports nothing from it: a
 * service asked for by its name alone (Document sets, of Document details, which needs Search, which needs sets).
 */
export function peers(pkg: Package): { [name: string]: string } {
  const out: { [name: string]: string } = {};
  const names = new Set(Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }));
  for (const point of Object.keys({ ...pkg.kuraa?.uses, ...pkg.kuraa?.requires })) {
    const declared = declaredIn(point);
    if (declared && !declared.some((name) => names.has(name))) names.add(declared[0]!);
  }
  for (const name of names) {
    if (!modules.some((m) => packageOf(m.name) === name)) continue;
    const own = name.startsWith('@kuraa-writer/') ? read(name.slice('@kuraa-writer/'.length)).version : null;
    out[name] = modules.find((m) => packageOf(m.name) === name && m.range)?.range ?? (isKit(name) ? `>=${own!.split('.')[0]}.0.0` : `^${own}`);
  }
  return out;
}

/**
 * One of Kuraa's components built into `out` as it is published: its halves in dist/ by the template's build, and its
 * package.json naming them, its shared libraries and kits its peers.
 */
export async function buildPublished(at: string, pkg: Package, out: string): Promise<void> {
  const m = pkg.kuraa!;
  const { buildComponent } = (await import(pathToFileURL(TEMPLATE).href)) as { buildComponent: BuildComponent };
  await buildComponent(at, { outDir: join(out, 'dist'), ...(m.host ? { host: m.host } : {}), ...(m.page ? { page: m.page } : {}) });
  // Its package as it would be published: what a library it bundles asks for only where it is there its optional
  // dependencies (pdf.js's `@napi-rs/canvas`, in Node).
  const kuraa = { ...m, ...(m.host ? { host: './dist/host.js' } : {}), ...(m.page ? { page: './dist/client.js' } : {}) };
  const published = { name: pkg.name, version: pkg.version, type: 'module', kuraa, peerDependencies: peers(pkg), ...(pkg.optionalDependencies ? { optionalDependencies: pkg.optionalDependencies } : {}) };
  writeFileSync(join(out, 'package.json'), JSON.stringify(published, null, 2) + '\n');
}

/** Every file under `dir`, its path with `/`, in order. */
function filesIn(dir: string, under = dir): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((d) => (d.isDirectory() ? filesIn(join(dir, d.name), under) : d.isFile() ? [relative(under, join(dir, d.name)).split(sep).join('/')] : []));
}

/**
 * A folder as a zip file whose bytes depend on its files alone: in the order of their paths, each at one time (noon on
 * 1 January 1980 by the clock where it is made, which a zip keeps as those very numbers wherever it is made), each
 * compressed alike.
 */
export function zipFolder(dir: string): Uint8Array {
  const mtime = new Date(1980, 0, 1, 12, 0, 0);
  const files: Zippable = {};
  for (const path of filesIn(dir)) files[path] = [readFileSync(join(dir, path)), { mtime, level: 9 }];
  return zipSync(files, { mtime });
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** A component's built archive: its file, its size and hash, and what its catalogue entry holds of it but its address. */
export interface Built {
  file: string;
  size: number;
  sha256: string;
  version: string;
  package: string;
  manifest: Manifest;
}

/**
 * One of Kuraa's components built alone and put in its zip file, in `outDir` as `<id>-<version>.zip`; checked first as
 * one from elsewhere is (kuraa-component check), so that what is released is what any host would add.
 */
export async function buildArchive(id: string, outDir: string): Promise<Built> {
  const own = ownComponents().find((c) => c.m.id === id);
  if (!own) throw new Error(`${id} is none of Kuraa's components with code (${ownComponents().map((c) => c.m.id).join(', ')})`);
  const staged = mkdtempSync(join(tmpdir(), `kuraa-release-${id}-`));
  try {
    await buildPublished(own.at, own.pkg, staged);
    // Its peers found beside it for the check, as the host would give them (sealed.test.ts says why); taken away again
    // before it is zipped.
    const link = join(staged, 'node_modules');
    if (own.m.host) symlinkSync(join(own.at, 'node_modules'), link, 'dir');
    const problems = await checkComponent(staged, { sources: false });
    if (own.m.host) unlinkSync(link);
    if (problems.length) throw new Error(`${id} built is not a component any host would add:\n- ${problems.join('\n- ')}`);
    const bytes = zipFolder(staged);
    mkdirSync(outDir, { recursive: true });
    const file = join(outDir, `${id}-${own.pkg.version}.zip`);
    writeFileSync(file, bytes);
    const built = JSON.parse(readFileSync(join(staged, 'package.json'), 'utf8')) as Package;
    return { file, size: bytes.length, sha256: sha256(bytes), version: own.pkg.version, package: own.pkg.name, manifest: built.kuraa! };
  } finally {
    rmSync(staged, { recursive: true, force: true });
  }
}

/** The signature of a catalogue's bytes, base64, by a catalogue key's secret half (32 bytes): what the host checks. */
export function signCatalogue(bytes: Uint8Array, secretKey: Uint8Array): string {
  return Buffer.from(ed25519.sign(bytes, secretKey)).toString('base64');
}

/** A catalogue key's public half from its secret half, base64: what the host's CATALOGUE_KEYS holds. */
export const publicKeyOf = (secretKey: Uint8Array): string => Buffer.from(ed25519.getPublicKey(secretKey)).toString('base64');

/** How long a catalogue is good for after it is made (0944 §2): past it, hosts fetch nothing new by it. */
export const CATALOGUE_DAYS = 30;

/**
 * The next catalogue (0944 §2): the last one (none, the first time) with one version of one component added, its serial
 * one higher, made now and good for CATALOGUE_DAYS. A version listed already is refused: a version, once listed, names
 * one archive for good.
 */
export function nextCatalogue(last: Catalogue | null, component: Omit<CatalogueComponent, 'versions'>, version: CatalogueVersion, now = new Date()): Catalogue {
  const components = (last?.components ?? []).map((c) => ({ ...c, versions: [...c.versions] }));
  let entry = components.find((c) => c.id === component.id);
  if (!entry) components.push((entry = { ...component, versions: [] }));
  else Object.assign(entry, component, { versions: entry.versions });
  if (entry.versions.some((v) => v.version === version.version)) throw new Error(`${component.id} ${version.version} is listed already: release it as another version`);
  entry.versions.push(version);
  components.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return catalogueAfter(last, components, now);
}

/** The catalogue after `last` holding `components`: its serial one higher, made now, good for CATALOGUE_DAYS. */
function catalogueAfter(last: Catalogue | null, components: CatalogueComponent[], now: Date): Catalogue {
  return catalogueSchema.parse({
    catalogue: 1,
    serial: (last?.serial ?? 0) + 1,
    issued: now.toISOString(),
    expires: new Date(now.getTime() + CATALOGUE_DAYS * 86_400_000).toISOString(),
    components,
  });
}

/**
 * The catalogue made again as it is, its serial one higher and good for another CATALOGUE_DAYS (0944 §2): the
 * workflow's each week, so that one with no release in a month does not lapse.
 */
export const renewedCatalogue = (last: Catalogue, now = new Date()): Catalogue => catalogueAfter(last, last.components, now);

/**
 * The catalogue with a version taken back (0944 §2, §4): no host fetches it, and one running it goes back to the version
 * before. Refused where it is not listed, or taken back already.
 */
export function withdrawnFrom(last: Catalogue, id: string, version: string, now = new Date()): Catalogue {
  const v = last.components.find((c) => c.id === id)?.versions.find((x) => x.version === version);
  if (!v) throw new Error(`${id} ${version} is not listed`);
  if (v.withdrawn) throw new Error(`${id} ${version} is withdrawn already`);
  return catalogueAfter(last, last.components.map((c) => (c.id !== id ? c : { ...c, versions: c.versions.map((x) => (x.version === version ? { ...x, withdrawn: true } : x)) })), now);
}

/** A catalogue's bytes, as published and signed: its JSON, two spaces, a line at its end. */
export const catalogueBytes = (c: Catalogue): Uint8Array => new TextEncoder().encode(JSON.stringify(c, null, 2) + '\n');

/** A catalogue written into `dir`, signed: catalogue.json and catalogue.json.sig, as a host fetches them. */
export function writeCatalogue(c: Catalogue, dir: string, secretKey: Uint8Array): void {
  const bytes = catalogueBytes(c);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'catalogue.json'), bytes);
  writeFileSync(join(dir, 'catalogue.json.sig'), signCatalogue(bytes, secretKey) + '\n');
}

/** Where the owner keeps the catalogue key: beside the release's other keys (the updater's, ~/.tauri), never in the
 * repository nor in the app's own data (~/.kuraa); the workflow Component signs with its copy, a secret of its `catalogue`
 * environment. */
export const KEY_FILE = join(homedir(), '.tauri', 'kuraa-catalogue.key');

function newKey(): void {
  if (existsSync(KEY_FILE)) throw new Error(`${KEY_FILE} is there already: a second key would not replace it`);
  const secret = ed25519.utils.randomSecretKey();
  mkdirSync(join(KEY_FILE, '..'), { recursive: true, mode: 0o700 });
  writeFileSync(KEY_FILE, Buffer.from(secret).toString('base64') + '\n', { mode: 0o600 });
  console.log(`The catalogue key is in ${KEY_FILE}. Give the workflow Component its copy:\n  gh secret set CATALOGUE_SIGNING_KEY --env catalogue < ${KEY_FILE}`);
  console.log(`Its public half, for CATALOGUE_KEYS in core/host/src/catalogue.ts:\n${publicKeyOf(secret)}`);
}

const ROOT = join(import.meta.dirname, '../..');
const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const fail = (m: string): never => {
  throw new Error(m);
};

/** Who Kuraa's own components are by, in the catalogue. */
const KURAA = { name: 'Kuraa', url: 'https://github.com/theopen-institute/kuraa' };

/** A release's tag (0944 §3): `component/<id>@<version>`. */
export const tagOf = (id: string, version: string) => `component/${id}@${version}`;
export function fromTag(tag: string): { id: string; version: string } {
  const m = /^(?:refs\/tags\/)?component\/([a-z][a-z0-9.-]*)@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(tag) ?? fail(`${tag} is no component's release tag (component/<id>@<version>)`);
  return { id: m[1]!, version: m[2]! };
}

/** The page point's version from which a page starts a component's newer version in place of the one it had (1034). */
const REPLACES = 2;

/**
 * Why a component may not go out on its own by what it asks of the app (1034): one with a page part has to ask for a page
 * that starts it in the carried one's place (`kuraa.page` 6.2), as before that a page went on with neither; null where it does.
 */
export function pageProblem(m: Pick<Manifest, 'id' | 'page' | 'requires'>): string | null {
  const asked = m.requires?.['kuraa.page'];
  if (!m.page || !asked) return null;
  const [major, minor] = asked.split('.').map(Number) as [number, number];
  return major > 6 || (major === 6 && minor >= REPLACES) ? null : `${m.id} requires "kuraa.page" ${asked}: an app of before 6.${REPLACES} would take it and lose its page. Set "kuraa.page": "6.${REPLACES}" in its package.json, merge it and push main`;
}

/** A run of the workflow Component, as GitHub says it. */
export interface Run { id: number; head_sha: string; status: string; conclusion: string | null; created_at: string; html_url: string }

/**
 * What to do where a version's tag is there already, by its last run of the workflow (1034): a tag is pushed before its
 * tests, so one whose tests failed was released to no one, and its version is still to be had. Moved to a newer commit
 * (null); else why not.
 */
export function tagProblem(tag: string, commit: string, runs: readonly Run[]): string | null {
  const r = [...runs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  if (!r || r.conclusion === 'success') return `${tag} is released already: set a newer version in its package.json with the change, merge it and push main`;
  if (r.status !== 'completed') return `${tag} is being tested now: ${r.html_url}`;
  if (r.head_sha === commit) return `${tag} failed its tests on this same commit: ${r.html_url}\n  What was flaky runs again with: gh run rerun ${r.id} --failed\n  What was not needs its fix merged and main pushed, then this again.`;
  return null;
}

function runsOf(tag: string): Run[] {
  const repo = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1] ?? fail('origin is not on GitHub');
  return (JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/workflows/component.yml/runs?event=push&branch=${encodeURIComponent(tag)}&per_page=20`], { encoding: 'utf8' })) as { workflow_runs: Run[] }).workflow_runs;
}

/** The catalogue published, unchecked (none before the first release): only to say early that a version is listed. */
async function published(): Promise<Catalogue | null> {
  const r = await fetch(CATALOGUE_URL).catch(() => null);
  return r?.ok ? ((await r.json()) as Catalogue) : null;
}

/**
 * A component released (0944 §3), from this computer: at origin's main, the version its package.json says there; refused
 * where that version is listed already, or its tag is there and was not one that failed (tagProblem). Its tag pushed; the
 * workflow Component tests it (1034, component-tests.ts), and builds and publishes it once all of that has passed.
 */
export async function release(id: string): Promise<void> {
  const own = ownComponents().find((c) => c.m.id === id) ?? fail(`${id} is none of Kuraa's components with code`);
  git('fetch', '--quiet', '--tags', '--force', 'origin', 'main');
  const commit = git('rev-parse', 'origin/main');
  const folder = relative(ROOT, own.at).split(sep).join('/');
  const { version, kuraa } = JSON.parse(git('show', `${commit}:${folder}/package.json`)) as Package;
  const page = kuraa && pageProblem(kuraa);
  if (page) fail(page);
  const tag = tagOf(id, version);
  if ((await published())?.components.find((c) => c.id === id)?.versions.some((v) => v.version === version)) fail(`${id} ${version} is listed already: set a newer version in ${folder}/package.json with the change, merge it and push main`);
  const there = git('tag', '--list', tag) !== '';
  if (there) {
    const problem = tagProblem(tag, commit, runsOf(tag));
    if (problem) fail(problem);
  }
  git('tag', ...(there ? ['--force'] : []), tag, commit);
  git('push', ...(there ? ['--force'] : []), 'origin', `refs/tags/${tag}`);
  console.log(`${tag} pushed, at ${commit.slice(0, 9)}: the workflow Component tests it, then builds it and publishes the catalogue (gh run watch).`);
}

/** The catalogue key's secret half, from the workflow's secret (base64). */
function secretKey(): Uint8Array {
  const said = process.env.CATALOGUE_SIGNING_KEY?.trim() || fail('CATALOGUE_SIGNING_KEY is not set: the catalogue environment’s secret (pnpm component-release --new-key)');
  const key = new Uint8Array(Buffer.from(said, 'base64'));
  if (key.length !== 32) fail('CATALOGUE_SIGNING_KEY is not a catalogue key (32 bytes, base64)');
  return key;
}

/** The catalogue in a folder (components/ of the Pages checkout), checked against the key's own public half; null before the first. */
function lastIn(dir: string, key: Uint8Array): Catalogue | null {
  const at = join(dir, 'catalogue.json');
  if (!existsSync(at)) return null;
  return readCatalogue(readFileSync(at), readFileSync(`${at}.sig`, 'utf8'), { keys: [publicKeyOf(key)] }).catalogue;
}

/**
 * The workflow's part (0944 §3), in its checkout of the Pages branch (`pages`): the tagged component built into
 * components/<id>/, and the next catalogue written beside it, signed.
 */
export async function publish(tag: string, pages: string): Promise<void> {
  const { id, version } = fromTag(tag);
  const own = ownComponents().find((c) => c.m.id === id) ?? fail(`${id} is none of Kuraa's components with code`);
  if (own.pkg.version !== version) fail(`${tag} says ${version}, and ${id}'s package.json ${own.pkg.version} at that commit`);
  const key = secretKey();
  const dir = join(pages, 'components');
  const last = lastIn(dir, key);
  const b = await buildArchive(id, join(dir, id));
  const entry: CatalogueVersion = { version, package: b.package, manifest: { ...b.manifest }, writes: [], archive: { url: `${CATALOGUE_BASE}${id}/${basename(b.file)}`, size: b.size, sha256: b.sha256 }, withdrawn: false };
  const c = nextCatalogue(last, { id, label: own.m.label ?? id, description: own.m.description ?? '', author: KURAA }, entry);
  writeCatalogue(c, dir, key);
  console.log(`${id} ${version} in the catalogue, serial ${c.serial}: ${entry.archive.url} (${(b.size / 1024).toFixed(0)} KB)`);
}

/** The workflow's other parts: the catalogue renewed (each week), or a version withdrawn (asked for by hand). */
function remake(pages: string, change: (last: Catalogue) => Catalogue, o: { noneIsFine?: boolean } = {}): void {
  const key = secretKey();
  const dir = join(pages, 'components');
  const last = lastIn(dir, key);
  if (!last && o.noneIsFine) return void console.log('There is no catalogue yet: nothing to renew.');
  if (!last) fail('there is no catalogue yet: nothing to withdraw');
  const c = change(last!);
  writeCatalogue(c, dir, key);
  console.log(`The catalogue made again, serial ${c.serial}, good until ${c.expires}.`);
}

const USAGE = `pnpm component-release <id>                       origin's main's version of it released: its tag pushed, tested and published there
pnpm component-release <id> --dry [--out <folder>]  its zip built and checked, its catalogue entry said
pnpm component-release --new-key                    the catalogue key made (the owner's, once)
In the workflow Component, in a checkout of the Pages branch:
  --publish <tag> --pages <folder>   --renew --pages <folder>   --withdraw <id> <version> --pages <folder>`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  try {
    const pages = after('--pages');
    if (args.includes('--new-key')) newKey();
    else if (args.includes('--publish')) await publish(after('--publish') ?? fail(USAGE), pages ?? fail(USAGE));
    else if (args.includes('--renew')) remake(pages ?? fail(USAGE), (last) => renewedCatalogue(last), { noneIsFine: true });
    else if (args.includes('--withdraw')) {
      const [id, version] = args.slice(args.indexOf('--withdraw') + 1);
      remake(pages ?? fail(USAGE), (last) => withdrawnFrom(last, id ?? fail(USAGE), version ?? fail(USAGE)));
    } else {
      const id = args.find((a) => !a.startsWith('--')) ?? fail(USAGE);
      if (!args.includes('--dry')) await release(id);
      else {
        const b = await buildArchive(id, after('--out') ?? join(ROOT, 'dist/components'));
        if (statSync(b.file).size !== b.size) fail('the zip written is not the zip built');
        console.log(`${b.file}: ${(b.size / 1024).toFixed(0)} KB, sha256 ${b.sha256}`);
        console.log(JSON.stringify({ version: b.version, package: b.package, manifest: b.manifest, archive: { url: `${CATALOGUE_BASE}${id}/${basename(b.file)}`, size: b.size, sha256: b.sha256 } }, null, 2));
      }
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
