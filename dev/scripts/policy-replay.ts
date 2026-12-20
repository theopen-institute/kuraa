// Usage: tsx dev/scripts/policy-replay.ts [--against <git ref>] [<git dir or records.json>...]
//
// Reads the policy of real workspaces, from their records as they are, with this checkout's code; and, with --against,
// with another version's (a release tag: the one devices run now), saying where the two read the same records
// differently: who is in, in what role, and which operations count (0.34.2). Before a release that changes how the
// policy is read (who.ts, judging.ts, policyOrder.ts, checkpoints.ts, kel.ts, records.ts), run it against the last
// release on the workspaces at hand (this Mac's, and copies of a server's or a phone's records): 0.34.0 shipped a reading
// that took Mateo out of App Testing, which this would have said. Exits 1 where a workspace is read differently.
//
// With no paths, every workspace of this Mac's people (~/.kuraa/people/*/repositories/*.git and their You). Read-only:
// the records are read as a file, never through the store (which sets a damaged one aside).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const at = args.indexOf('--against');
const against = at >= 0 ? args.splice(at, 2)[1] : undefined;
if (at >= 0 && !against) throw new Error('usage: policy-replay [--against <git ref>] [<git dir or records.json>...]');

interface Reader {
  readRecord(v: unknown): unknown;
  recordOrder(records: unknown[], workspace: string, pin: string | null): { order: unknown[]; chain?: unknown[]; tail?: unknown[]; final?: string[] };
  /** `final`: the handovers the chain made final (0942); a version from before takes none. */
  policyInOrder(order: unknown[], workspace: string, pin: string | null, final?: string[]): { groups: Map<string, Map<string, string>>; counted?: Set<string>; owner?: string | null; passedOver?: Map<string, string> };
}

async function readerAt(src: string): Promise<Reader> {
  const peers = join(src, 'peers');
  const [records, order, who] = await Promise.all([import(join(peers, 'records.ts')), import(join(peers, 'policyOrder.ts')), import(join(peers, 'who.ts'))]);
  return { readRecord: records.readRecord, recordOrder: order.recordOrder, policyInOrder: who.policyInOrder };
}

/** Another version's code, where its packages resolve as this checkout's: under core/host, so its node_modules serve. */
function sourceOf(ref: string): { src: string; drop: () => void } {
  const sha = execFileSync('git', ['-C', repo, 'rev-parse', '--short', ref], { encoding: 'utf8' }).trim();
  const dir = mkdtempSync(join(repo, 'core/host/.replay-'));
  execFileSync('sh', ['-c', `git -C "${repo}" archive ${sha} core/host/src | tar -x -C "${dir}"`]);
  return { src: join(dir, 'core/host/src'), drop: () => rmSync(dir, { recursive: true, force: true }) };
}

/** The workspaces: their git dirs, each with its records (kuraa/records.json). */
function workspaces(paths: string[]): string[] {
  if (paths.length) return paths.map((p) => (basename(p) === 'records.json' ? dirname(dirname(p)) : p));
  const people = join(homedir(), '.kuraa/people');
  const out: string[] = [];
  for (const person of existsSync(people) ? readdirSync(people) : []) {
    const repos = join(people, person, 'repositories');
    for (const r of existsSync(repos) ? readdirSync(repos) : []) out.push(join(repos, r));
    out.push(join(people, person, 'you/.git'));
  }
  return out.filter((d) => existsSync(join(d, 'kuraa/records.json')) && statSync(join(d, 'kuraa/records.json')).size > 2);
}

const config = (dir: string, key: string) => {
  try {
    return execFileSync('git', ['--git-dir', dir, 'config', '--get', key], { encoding: 'utf8' }).trim() || null;
  } catch {
    return null;
  }
};

/** `chain`, `tail`: how many checkpoints the chain read holds, and how many records wait to be placed (0931: a chain read shorter is an order unsettled). */
interface Reading { members: Map<string, string>; owner: string | null; counted: Set<string>; passedOver: Map<string, number>; chain: number; tail: number }

function readWith(r: Reader, raw: unknown[], workspace: string, pin: string | null): Reading {
  const records = raw.map((v) => r.readRecord(v)).filter((x) => !!x);
  const read = r.recordOrder(records, workspace, pin);
  const p = r.policyInOrder(read.order, workspace, pin, read.final);
  const passedOver = new Map<string, number>();
  for (const why of p.passedOver?.values() ?? []) passedOver.set(why, (passedOver.get(why) ?? 0) + 1);
  return { members: new Map(p.groups.get('workspace') ?? []), owner: p.owner ?? null, counted: p.counted ?? new Set(), passedOver, chain: read.chain?.length ?? 0, tail: read.tail?.length ?? 0 };
}

const here = await readerAt(join(repo, 'core/host/src'));
const other = against ? sourceOf(against) : null;
let differ = 0;
try {
  const there = other ? await readerAt(other.src) : null;
  for (const dir of workspaces(args)) {
    const raw = JSON.parse(readFileSync(join(dir, 'kuraa/records.json'), 'utf8')) as unknown[];
    const pin = config(dir, 'kuraa.genesis');
    const workspace = config(dir, 'kuraa.workspace') ?? '';
    const names = new Map<string, string>();
    for (const v of raw as { kind?: string; person?: string; name?: string }[]) if (v.kind === 'vouch' && v.person && v.name) names.set(v.person, v.name);
    const name = (id: string) => `${names.get(id) ?? '?'} (${id.slice(0, 8)})`;
    let now: Reading;
    try {
      now = readWith(here, raw, workspace, pin);
    } catch (e) {
      console.log(`\n${dir}: could not be read: ${(e as Error).message}`);
      continue;
    }
    const roles = (m: Map<string, string>) => [...m].map(([w, role]) => `${name(w)} ${role}`).join(', ') || 'no one';
    console.log(`\n${dir}\n  ${raw.length} records, pin ${pin?.slice(0, 8) ?? 'none'}; owner ${now.owner ? name(now.owner) : 'none'}; ${now.chain} checkpoints, ${now.tail} waiting\n  in: ${roles(now.members)}`);
    // The handovers on record (0979): an identity's own act, or a device's key's alone, as made before.
    const handovers = (raw as { kind?: string; op?: { t?: string; personKey?: string } }[]).filter((v) => v.kind === 'policy' && v.op?.t === 'owner');
    if (handovers.length) console.log(`  handovers: ${handovers.length}, ${handovers.filter((v) => !v.op!.personKey).length} by a device's key alone`);
    if (now.passedOver.size) console.log(`  passed over: ${[...now.passedOver].map(([why, n]) => `${n} ${why}`).join(', ')}`);
    if (!there) continue;
    let was: Reading;
    try {
      was = readWith(there, raw, workspace, pin);
    } catch (e) {
      console.log(`  ${against}: could not read it: ${(e as Error).message}`);
      continue;
    }
    const joined = [...now.members.keys()].filter((w) => !was.members.has(w));
    const left = [...was.members.keys()].filter((w) => !now.members.has(w));
    const roleChanged = [...now.members].filter(([w, role]) => was.members.has(w) && was.members.get(w) !== role);
    const counts = [...now.counted].filter((id) => !was.counted.has(id));
    const countsNoMore = [...was.counted].filter((id) => !now.counted.has(id));
    if (!joined.length && !left.length && !roleChanged.length && !counts.length && !countsNoMore.length && now.owner === was.owner && now.chain === was.chain && now.tail === was.tail) {
      console.log(`  as ${against} reads it`);
      continue;
    }
    differ++;
    console.log(`  READ DIFFERENTLY from ${against}:`);
    if (now.owner !== was.owner) console.log(`    owner: ${was.owner ? name(was.owner) : 'none'} → ${now.owner ? name(now.owner) : 'none'}`);
    if (now.chain !== was.chain || now.tail !== was.tail) console.log(`    the chain: ${was.chain} checkpoints, ${was.tail} waiting → ${now.chain} checkpoints, ${now.tail} waiting`);
    if (joined.length) console.log(`    in now: ${joined.map(name).join(', ')}`);
    if (left.length) console.log(`    out now: ${left.map(name).join(', ')}`);
    for (const [w, role] of roleChanged) console.log(`    ${name(w)}: ${was.members.get(w)} → ${role}`);
    if (counts.length) console.log(`    operations counting now: ${counts.map((id) => id.slice(0, 8)).join(' ')}`);
    if (countsNoMore.length) console.log(`    operations no longer counting: ${countsNoMore.map((id) => id.slice(0, 8)).join(' ')}`);
  }
} finally {
  other?.drop();
}
if (against) console.log(`\n${differ ? `${differ} read differently from ${against}` : `all read as ${against} reads them`}`);
process.exitCode = differ ? 1 : 0;
