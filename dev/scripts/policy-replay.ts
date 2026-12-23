// Usage: tsx dev/scripts/policy-replay.ts [--against <git ref>] [<git dir or records.json>...]
//
// Reads the policy of real workspaces, from their records as they are, with this checkout's code; and, with --against,
// with another version's (a release tag: the one devices run now), saying where the two read the same records
// differently: who is in, in what role, which operations count (0.34.2), and of everyone and every key out, which commits
// still count, in the workspace's own history and in the spaces' (1000 A1: what the gate judges their work by). Before a release that changes how the
// policy is read (log.ts, who.ts, judging.ts, policyOrder.ts, checkpoints.ts, kel.ts, records.ts), run it against the last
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
import { logKey, logStateOf } from '../../core/host/src/peers/log.js';
import { recordOrder } from '../../core/host/src/peers/policyOrder.js';
import { readRecord } from '../../core/host/src/peers/records.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const at = args.indexOf('--against');
const against = at >= 0 ? args.splice(at, 2)[1] : undefined;
if (at >= 0 && !against) throw new Error('usage: policy-replay [--against <git ref>] [<git dir or records.json>...]');

interface Reader {
  readRecord(v: unknown): unknown;
  recordOrder(records: unknown[], workspace: string, pin: string | null): { order: unknown[]; chain?: unknown[]; tail?: unknown[]; settles?: number; tailWaitsFor?: string | null; final: string[]; claims?: string[]; base?: unknown };
  identitiesOf(list: unknown[]): Map<string, unknown>;
  standing(list: unknown[], claims: readonly string[]): unknown[];
  whoOf(list: unknown[], ids: Map<string, unknown>): unknown;
  cutKeysOf(list: unknown[], ids: Map<string, unknown>, who: unknown, policy: unknown): Map<string, Cut>;
  /** `final`: the handovers the chain made final (0942); a version from before takes none. */
  policyInOrder(order: unknown[], workspace: string, pin: string | null, final?: unknown): { groups: Map<string, Map<string, string>>; counted?: Set<string>; owner?: string | null; passedOver?: Map<string, string>; out?: { people: Map<string, Cut> }; said?: () => string };
}
/** What still counts of someone, or a key, out (cuts.ts): `inSpaces` where the version says the spaces' apart. */
interface Cut { person: string | null; commits: string[] | null; inSpaces?: string[]; spaces?: Map<string, string[]>; waiting?: string[] }

async function readerAt(src: string): Promise<Reader> {
  const peers = join(src, 'peers');
  const [records, order, who] = await Promise.all([import(join(peers, 'records.ts')), import(join(peers, 'policyOrder.ts')), import(join(peers, 'who.ts'))]);
  // Since 1013 the log is read by log.ts (policyByLog); a version from before reads by who.ts.
  const log = existsSync(join(peers, 'log.ts')) ? await import(join(peers, 'log.ts')) : null;
  return { readRecord: records.readRecord, recordOrder: order.recordOrder, policyInOrder: log?.policyByLog ?? who.policyInOrder, identitiesOf: who.identitiesOf, standing: who.standing, whoOf: who.whoOf, cutKeysOf: who.cutKeysOf };
}

/** The places of a workspace's log (how many entries in) from which its state said in full, taken up, makes another state than the log read from the top; none: as it should be. */
function takenUp(raw: unknown[], workspace: string, pin: string | null): number[] {
  if (!pin) return [];
  const records = raw.map((v) => readRecord(v)).filter((x) => !!x);
  const order = recordOrder(records, workspace, pin).order;
  const whole = logStateOf(order, workspace, pin);
  const out: number[] = [];
  const keys = [...new Set(order.map(logKey))];
  for (let k = 1; k < keys.length; k += Math.max(1, Math.floor(keys.length / 8))) {
    const covered = new Set(keys.slice(0, k));
    const before = logStateOf(order.filter((r) => covered.has(logKey(r))), workspace, pin);
    // Not from before its genesis: no state to take up.
    if (before.said.startsWith('{"judging":null')) continue;
    const after = logStateOf(order, workspace, pin, { state: before.said, covered });
    if (after.said !== whole.said || after.state !== whole.state) out.push(k);
  }
  return out;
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
interface Reading { members: Map<string, string>; owner: string | null; counted: Set<string>; passedOver: Map<string, number>; chain: number; tail: number; stuck: number; waitsFor: string | null; cuts: Map<string, string>; said: number }

/** A cut as the gate reads it, in one text: the commits counting in the workspace's own history, in every space's, and in each space's as its readers said. */
const cutText = (c: Cut) => JSON.stringify([c.commits, c.inSpaces ?? c.commits, [...(c.spaces ?? [])].sort(([a], [b]) => (a < b ? -1 : 1)), c.waiting ?? []]);

function readWith(r: Reader, raw: unknown[], workspace: string, pin: string | null): Reading {
  const records = raw.map((v) => r.readRecord(v)).filter((x) => !!x);
  const read = r.recordOrder(records, workspace, pin);
  // The fourth: the handovers final to a reader of before 1013; since, the state said in full the order is read from (none: from the top).
  const p = r.policyInOrder(read.order, workspace, pin, 'base' in read ? (read.base ?? undefined) : read.final);
  const ids = r.identitiesOf(records);
  const who = r.whoOf(r.standing(records, read.claims ?? []), ids);
  const cuts = new Map([...(p.out?.people ?? new Map<string, Cut>()), ...r.cutKeysOf(records, ids, who, p)].map(([k, c]) => [k, cutText(c)]));
  const passedOver = new Map<string, number>();
  for (const why of p.passedOver?.values() ?? []) passedOver.set(why, (passedOver.get(why) ?? 0) + 1);
  return { members: new Map(p.groups.get('workspace') ?? []), owner: p.owner ?? null, counted: p.counted ?? new Set(), passedOver, chain: read.chain?.length ?? 0, tail: read.tail?.length ?? 0, stuck: (read.tail?.length ?? 0) - (read.settles ?? read.tail?.length ?? 0), waitsFor: read.tailWaitsFor ?? null, cuts, said: p.said?.().length ?? 0 };
}

const here = await readerAt(join(repo, 'core/host/src'));
const other = against ? sourceOf(against) : null;
let differ = 0;
let unsettling = 0;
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
      differ++;
      continue;
    }
    // Taken up from its own state said in full (1013) at several places of the log: the same state, in full and hashed,
    // as read from the top, with nothing of the entries before the place read again.
    const apart = takenUp(raw, workspace, pin);
    if (apart.length) {
      differ++;
      console.log(`\n${dir}: READ DIFFERENTLY from its own state said in full, taken up after ${apart.join(', ')} entries`);
    }
    const roles = (m: Map<string, string>) => [...m].map(([w, role]) => `${name(w)} ${role}`).join(', ') || 'no one';
    console.log(`\n${dir}\n  ${raw.length} records, pin ${pin?.slice(0, 8) ?? 'none'}; owner ${now.owner ? name(now.owner) : 'none'}; ${now.chain} checkpoints, ${now.tail} waiting; ${now.cuts.size} people and keys out\n  in: ${roles(now.members)}`);
    // What the owner's device could never place, as the records are held here: the log would not settle to its end.
    if (now.stuck) {
      unsettling++;
      console.log(`  CANNOT SETTLE: ${now.stuck} of the ${now.tail} waiting, for ${now.waitsFor?.slice(0, 8) ?? 'nothing named'}, not held here`);
    }
    // The handovers on record (0979): an identity's own act, or a device's key's alone, as made before.
    const handovers = (raw as { kind?: string; op?: { t?: string; personKey?: string } }[]).filter((v) => v.kind === 'policy' && v.op?.t === 'owner');
    if (now.said) console.log(`  its state said in full (1013): ${Math.ceil(now.said / 1024)} KB`);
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
    const cutsDiffer = [...new Set([...now.cuts.keys(), ...was.cuts.keys()])].filter((k) => now.cuts.get(k) !== was.cuts.get(k));
    if (!joined.length && !left.length && !roleChanged.length && !counts.length && !countsNoMore.length && now.owner === was.owner && now.chain === was.chain && now.tail === was.tail && !cutsDiffer.length) {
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
    if (cutsDiffer.length) console.log(`    what still counts of someone or a key out: ${cutsDiffer.map((k) => `${k.slice(0, 8)}${now.cuts.has(k) ? '' : ' (not out now)'}${was.cuts.has(k) ? '' : ' (not out before)'}`).join(', ')}`);
  }
} finally {
  other?.drop();
}
console.log(`\n${unsettling ? `${unsettling} could not settle to the end with the records held here` : 'all could settle to the end'}`);
if (against) console.log(`\n${differ ? `${differ} read differently from ${against}` : `all read as ${against} reads them`}`);
process.exitCode = differ ? 1 : 0;
