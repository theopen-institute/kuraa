// Pins what the app pulls when code first runs (0136): the base images of the R
// engine and of TinyTeX's installer, each by the digest of its multi-architecture
// index (so arm64 and amd64 both take it). Each pin is in a pins.json beside the
// code that uses it; without one, whatever a registry published under a name
// next would be taken silently.
//
// Updating them is a step taken on purpose: this asks each registry what the
// names point to now, checks what it is handed (a digest is the SHA-256 of the
// index it names, which lists both architectures), and says what would change;
// --write writes it. Then build an image with it (the Podman tests do) before
// committing.
//
//   node scripts/pin-images.mjs            what each pin is, and what it would be now
//   node scripts/pin-images.mjs --write    pin to what the names point to now
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv, exit, stderr, stdout } from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const fetch = globalThis.fetch;

const ROOT = join(import.meta.dirname, '..');
/** The files with pins: each pins `image`, an image name with its digest. */
export const PIN_FILES = ['packages/engine-r/src/pins.json', 'packages/tool-tinytex/src/pins.json'];

const INDEX_TYPES = ['application/vnd.oci.image.index.v1+json', 'application/vnd.docker.distribution.manifest.list.v2+json'];
/** Architectures an image must have: Macs with Apple chips (Podman's machine is arm64), and Intel and most servers. */
const ARCHITECTURES = ['amd64', 'arm64'];

/** An image name, `registry/repository:tag[@sha256:…]`, in its parts. */
export function parseImage(ref) {
  const at = ref.indexOf('@');
  const name = at < 0 ? ref : ref.slice(0, at);
  const digest = at < 0 ? null : ref.slice(at + 1);
  const slash = name.indexOf('/');
  const colon = name.lastIndexOf(':');
  if (slash < 0 || colon < name.lastIndexOf('/')) throw new Error(`${ref}: an image here is named with its registry and tag (docker.io/rocker/tidyverse:4.5).`);
  return { registry: name.slice(0, slash), repository: name.slice(slash + 1, colon), tag: name.slice(colon + 1), name, digest };
}

/** A registry's manifest, asking for a token as its challenge says (Docker Hub, ghcr.io and quay.io all do). */
async function manifest(registry, repository, reference) {
  const host = registry === 'docker.io' ? 'registry-1.docker.io' : registry;
  const url = `https://${host}/v2/${repository}/manifests/${reference}`;
  const headers = { accept: INDEX_TYPES.join(', ') };
  let res = await fetch(url, { headers });
  if (res.status === 401) {
    const challenge = res.headers.get('www-authenticate') ?? '';
    const params = Object.fromEntries([...challenge.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    if (!challenge.startsWith('Bearer') || !params.realm) throw new Error(`${url}: ${res.status}, and no token to ask for`);
    const tokenUrl = new URL(params.realm);
    if (params.service) tokenUrl.searchParams.set('service', params.service);
    tokenUrl.searchParams.set('scope', params.scope ?? `repository:${repository}:pull`);
    const token = await fetch(tokenUrl);
    if (!token.ok) throw new Error(`${tokenUrl}: ${token.status}`);
    const body = await token.json();
    res = await fetch(url, { headers: { ...headers, authorization: `Bearer ${body.token ?? body.access_token}` } });
  }
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return { bytes: Buffer.from(await res.arrayBuffer()), said: res.headers.get('docker-content-digest') };
}

/** What an image's name (its tag) points to now: its index's digest, checked to be that index's and to list both architectures. */
export async function currentDigest(ref) {
  const { registry, repository, tag, name } = parseImage(ref);
  const { bytes, said } = await manifest(registry, repository, tag);
  const digest = `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
  if (said && said !== digest) throw new Error(`${name}: the registry says ${said}, but what it sent is ${digest}`);
  const index = JSON.parse(bytes.toString('utf8'));
  if (!INDEX_TYPES.includes(index.mediaType)) throw new Error(`${name} is not a multi-architecture index (${index.mediaType}): pin one that is`);
  const has = new Set(index.manifests.filter((m) => m.platform?.os === 'linux').map((m) => m.platform.architecture));
  const missing = ARCHITECTURES.filter((a) => !has.has(a));
  if (missing.length) throw new Error(`${name} has no image for ${missing.join(', ')}`);
  return digest;
}

async function main() {
  const write = argv.includes('--write');
  let changed = 0;
  for (const file of PIN_FILES) {
    const path = join(ROOT, file);
    const pins = JSON.parse(readFileSync(path, 'utf8'));
    if (pins.image) {
      const { name, digest } = parseImage(pins.image);
      const now = await currentDigest(pins.image);
      if (now === digest) stdout.write(`${file}: ${name} is pinned to ${digest}, what it is now\n`);
      else {
        stdout.write(`${file}: ${name} is pinned to ${digest ?? 'nothing'}; now ${now}\n`);
        pins.image = `${name}@${now}`;
        changed++;
      }
    }
    if (write) writeFileSync(path, `${JSON.stringify(pins, null, 2)}\n`);
  }
  if (changed && !write) stdout.write('node scripts/pin-images.mjs --write pins them to that.\n');
}

if (argv[1] && realpathSync(argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((e) => {
    stderr.write(`${e.message}\n`);
    exit(1);
  });
}
