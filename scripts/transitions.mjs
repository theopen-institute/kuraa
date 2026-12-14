// node scripts/transitions.mjs: the code kept only to carry devices across a change (0754), and when each may go.
//
// Code that only carries what an older version made, or an older device says, across to how it is now (a record read in
// its old form, a key made again, a statement asked for once) is marked where it begins, in a comment:
//
//   // TRANSITION(0753, until 0.32): devices from before 0.30 have their X-Wing keys named at the next act.
//
// the record that made the change, and the version from which it may go (by default two minor versions after the one it
// came in). Where a transition is more than one place, each place is marked; where it is a block, the marker is on its
// first line, and what goes with it is said there.
//
//   node scripts/transitions.mjs           every transition, by the version it may go in, those due marked
//   node scripts/transitions.mjs --due     those that may go now (their version reached by the app's, apps/tauri)
//   node scripts/transitions.mjs --check   each marker well formed, naming a record there is (pnpm lint, lint-made)
//
// `pnpm release` names those due as it drafts a release's notes: dropping them is a branch of its own, merged as any.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const MARK = /TRANSITION\((\d{4}), until (\d+)\.(\d+)\)/;
/** Where a marker might be begun: anything after it not a marker is a mistake. */
const BEGUN = /TRANSITION\(/g;
const CODE = /\.(?:[cm]?[jt]sx?|vue|rs|swift|kt|css|sh|py)$/;
const SELF = 'scripts/transitions.mjs';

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

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const { found, wrong } = transitions();
  if (args.includes('--check')) {
    const records = new Set(readdirSync(resolve(ROOT, 'docs/decisions')).map((f) => f.slice(0, 4)));
    for (const t of found) if (!records.has(t.record)) wrong.push(`${t.at}: names record ${t.record}, which there is not`);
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
