// node dev/scripts/transitions.mjs: the code kept only to carry devices across a change (0754), and when each may go.
//
// Code that only carries what an older version made, or an older device says, across to how it is now (a record read in
// its old form, a key made again, a statement asked for once) is marked where it begins, in a comment:
//
//   // TRANSITION(0755, until 0.32): devices from before 0.30 have their X-Wing keys named at the next act.
//
// the record that made the change, and the version from which it may go (by default two minor versions after the one it
// came in). Where a transition is more than one place, each place is marked; where it is a block, the marker is on its
// first line, and what goes with it is said there.
//
//   node dev/scripts/transitions.mjs           every transition, by the version it may go in, those due marked
//   node dev/scripts/transitions.mjs --due     those that may go now (their version reached by the app's, apps/tauri)
//   node dev/scripts/transitions.mjs --check   each marker well formed, naming a record there is (pnpm lint, lint-made); and
//                                          the carries (core/host/src/carries/), each listed once, as it says
//
// `pnpm release` names those due as it drafts a release's notes: dropping them is a branch of its own, merged as any.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '../..');
const MARK = /TRANSITION\((\d{4}), until (\d+)\.(\d+)\)/;
/** Where a marker might be begun: anything after it not a marker is a mistake. */
const BEGUN = /TRANSITION\(/g;
const CODE = /\.(?:[cm]?[jt]sx?|vue|rs|swift|kt|css|sh|py)$/;
const SELF = 'dev/scripts/transitions.mjs';

/** The app's version, major and minor: what a transition's version is reached by. */
export function appVersion() {
  const { version } = JSON.parse(readFileSync(resolve(ROOT, 'apps/tauri/package.json'), 'utf8'));
  const [major, minor] = version.split('.').map(Number);
  return { major, minor, text: version };
}

/** Each marker in the repository's code: where, which record, from which version it may go, and what it says. */
export function transitions() {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter((f) => CODE.test(f) && f !== SELF && !f.startsWith('docs/'));
  const found = [];
  const wrong = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(resolve(ROOT, file), 'utf8');
    } catch {
      continue;
    }
    if (!text.includes('TRANSITION(')) continue;
    text.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(BEGUN)) {
        const at = `${file}:${i + 1}`;
        const mark = MARK.exec(line.slice(m.index));
        if (!mark || mark.index !== 0) {
          wrong.push(`${at}: not TRANSITION(<record>, until <major>.<minor>)`);
          continue;
        }
        const said = line.slice(m.index + mark[0].length).replace(/^[\s:–—-]+/, '').replace(/\s*(\*\/|-->)\s*$/, '').trim();
        found.push({ at, record: mark[1], major: Number(mark[2]), minor: Number(mark[3]), said });
      }
    });
  }
  return { found, wrong };
}

const due = (t, v) => t.major < v.major || (t.major === v.major && t.minor <= v.minor);

/** The transitions that may go once `version` (major.minor…) is out: what a release names as it drafts its notes. */
export function dueAt(version) {
  const [major, minor] = version.split('.').map(Number);
  return transitions().found.filter((t) => due(t, { major, minor }));
}

const CARRIES = 'core/host/src/carries';
/** What makes a carry, not a carry: its kind, its list, its runner. */
const NOT_CARRIES = new Set(['carry.ts', 'index.ts', 'run.ts']);
const SCOPES = ['device', 'workspace', 'settings', 'holder', 'server', 'folder'];

/**
 * The carries (0754) checked: each file in their folder listed once in its index, the list naming no file that is not
 * there; each saying its id (its file's name), a record there is, the version it came in, and its scope; one with an
 * `until` marked TRANSITION with the same record and version, and one marked TRANSITION saying that `until`. What is wrong.
 */
export function checkCarries(records) {
  const wrong = [];
  const dir = resolve(ROOT, CARRIES);
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !NOT_CARRIES.has(f));
  const index = readFileSync(resolve(dir, 'index.ts'), 'utf8');
  const imported = [...index.matchAll(/^import (\w+) from '\.\/([\w-]+)\.js';/gm)].map((m) => ({ name: m[1], file: `${m[2]}.ts` }));
  const listed = (/CARRIES[^=]*=\s*\[([^\]]*)\]/.exec(index)?.[1] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  for (const f of files) {
    const at = `${CARRIES}/${f}`;
    const imp = imported.find((i) => i.file === f);
    const times = imp ? listed.filter((n) => n === imp.name).length : 0;
    if (times !== 1) wrong.push(`${at}: listed ${times} times in CARRIES (${CARRIES}/index.ts), not once`);
    const text = readFileSync(resolve(dir, f), 'utf8');
    const field = (k) => new RegExp(`^\\s*${k}: '([^']*)',`, 'm').exec(text)?.[1];
    const [id, record, version, scope, until] = ['id', 'record', 'version', 'scope', 'until'].map(field);
    if (id !== f.slice(0, -3)) wrong.push(`${at}: its id is not its file's name (${f.slice(0, -3)})`);
    if (!record || !records.has(record)) wrong.push(`${at}: names no record there is (record: '${record ?? ''}')`);
    if (!version || !/^\d+\.\d+\.\d+$/.test(version)) wrong.push(`${at}: says no version it came in (version: 'major.minor.patch')`);
    if (!SCOPES.includes(scope ?? '')) wrong.push(`${at}: says no scope (${SCOPES.join(', ')})`);
    const mark = MARK.exec(text);
    if (until !== undefined && !/^\d+\.\d+$/.test(until)) wrong.push(`${at}: its until is not major.minor`);
    if (until !== undefined && !mark) wrong.push(`${at}: has an until, and is not marked TRANSITION(${record}, until ${until})`);
    if (mark && (mark[1] !== record || `${mark[2]}.${mark[3]}` !== until)) wrong.push(`${at}: marked TRANSITION(${mark[1]}, until ${mark[2]}.${mark[3]}), not its record and until`);
  }
  for (const i of imported) if (!files.includes(i.file)) wrong.push(`${CARRIES}/index.ts: lists ${i.file}, which is no carry there`);
  return wrong;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const { found, wrong } = transitions();
  if (args.includes('--check')) {
    const records = new Set(readdirSync(resolve(ROOT, 'docs/decisions')).map((f) => f.slice(0, 4)));
    for (const t of found) if (!records.has(t.record)) wrong.push(`${t.at}: names record ${t.record}, which there is not`);
    wrong.push(...checkCarries(records));
    for (const w of wrong) console.error(w);
    process.exit(wrong.length ? 1 : 0);
  }
  const v = appVersion();
  const shown = args.includes('--due') ? found.filter((t) => due(t, v)) : found;
  if (!shown.length) {
    console.log(args.includes('--due') ? `transitions: none may go yet at ${v.text}` : 'transitions: none marked');
    process.exit(0);
  }
  shown.sort((a, b) => a.major - b.major || a.minor - b.minor || a.at.localeCompare(b.at));
  for (const t of shown) console.log(`${due(t, v) ? 'due  ' : '     '}${t.major}.${t.minor}  ${t.record}  ${t.at}${t.said ? `  ${t.said}` : ''}`);
}
