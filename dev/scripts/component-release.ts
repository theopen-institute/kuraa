// Kuraa's own components released on their own (0931 §3): one built alone, as a component from elsewhere is (the
// template's build, dev/tools/component-template/build.mjs: its halves bundled, what Kuraa shares left out), its
// package.json as it would be published, and the whole put in one zip file whose bytes are the same each time it is
// built from the same sources, so its hash in the catalogue names it. The host unpacks it as it unpacks any zip of a
// component (component-sources.ts' unpackZip).
//
//   pnpm component-release <id> --dry [--out <folder>]   the zip built and checked, and its catalogue entry said
//   pnpm component-release --new-key                      a catalogue key made (the owner's, once): its secret half
//                                                          written to ~/.tauri/kuraa-catalogue.key, its public half said
//
// Releasing for real (the version set, tagged, published, a new catalogue signed) is a later step of 0931.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { ed25519 } from '@noble/curves/ed25519.js';
import { zipSync, type Zippable } from 'fflate';
import { checkComponent } from '../tools/component-test/src/index.js';
import { catalogueSchema, type Catalogue, type CatalogueComponent, type CatalogueVersion } from '../../core/host/src/catalogue.js';
import table from '../../core/host/shared-modules.json' with { type: 'json' };
import { packageDir, workspacePackages } from './package-folders.mjs';

export interface Manifest { id: string; host?: string; page?: string; runtimes?: string[]; requires?: { [p: string]: string } }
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
 * (a component's contract).
 */
export function peers(pkg: Package): { [name: string]: string } {
  const out: { [name: string]: string } = {};
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies })) {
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

/** How long a catalogue is good for after it is made (0931 §2): past it, hosts fetch nothing new by it. */
export const CATALOGUE_DAYS = 30;

/**
 * The next catalogue (0931 §2): the last one (none, the first time) with one version of one component added, its serial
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
  return catalogueSchema.parse({
    catalogue: 1,
    serial: (last?.serial ?? 0) + 1,
    issued: now.toISOString(),
    expires: new Date(now.getTime() + CATALOGUE_DAYS * 86_400_000).toISOString(),
    components,
  });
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
 * repository nor in the app's own data (~/.kuraa); the release workflow signs with its copy, a secret of the `release`
 * environment. */
export const KEY_FILE = join(homedir(), '.tauri', 'kuraa-catalogue.key');

function newKey(): void {
  if (existsSync(KEY_FILE)) throw new Error(`${KEY_FILE} is there already: a second key would not replace it`);
  const secret = ed25519.utils.randomSecretKey();
  mkdirSync(join(KEY_FILE, '..'), { recursive: true, mode: 0o700 });
  writeFileSync(KEY_FILE, Buffer.from(secret).toString('base64') + '\n', { mode: 0o600 });
  console.log(`The catalogue key is in ${KEY_FILE}. Give the release workflow its copy:\n  gh secret set CATALOGUE_SIGNING_KEY --env release < ${KEY_FILE}`);
  console.log(`Its public half, for CATALOGUE_KEYS in core/host/src/catalogue.ts:\n${publicKeyOf(secret)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  try {
    if (args.includes('--new-key')) newKey();
    else {
      const id = args.find((a) => !a.startsWith('--'));
      const outAt = args.indexOf('--out');
      if (!id || !args.includes('--dry')) {
        console.error('pnpm component-release <id> --dry [--out <folder>]   (releasing for real is a later step of 0931)\npnpm component-release --new-key');
        process.exit(2);
      }
      const out = outAt >= 0 ? args[outAt + 1]! : join(import.meta.dirname, '../../dist/components');
      const b = await buildArchive(id, out);
      console.log(`${b.file}: ${(b.size / 1024).toFixed(0)} KB, sha256 ${b.sha256}`);
      console.log(JSON.stringify({ version: b.version, package: b.package, manifest: b.manifest, archive: { url: `https://…/${id}-${b.version}.zip`, size: b.size, sha256: b.sha256 } }, null, 2));
      if (statSync(b.file).size !== b.size) throw new Error('the zip written is not the zip built');
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
