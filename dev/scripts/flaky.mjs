// node dev/scripts/flaky.mjs [runs]: which browser tests failed on CI, and how often (decision 0188).
//
// Reads the last runs of the Browsers workflow (30 unless given), every attempt
// (a run re-run by hand is a second attempt), and each job's log, through `gh`.
// A test that failed and then passed on its retry (playwright.config.ts retries
// once on CI) is counted as flaky; one that failed both times as failed (as is
// one failed in an attempt a person re-ran by hand). Most often first: those are
// the ones to look at.
//
// What it lists is for reading, not a gate: a test failing in all three engines
// on one commit is more likely a change that broke it than a flaky test.
import { execFile, execFileSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';
import { promisify } from 'node:util';

const runs = Number(process.argv[2] ?? 30);
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const json = (...args) => JSON.parse(gh(...args));
const ghAsync = async (...args) => (await promisify(execFile)('gh', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })).stdout;

// `  3) [webkit] › dev/tests/e2e/sets.spec.ts:27:1 › a folder as a document set… ─────`
const HEADER = /^\s+\d+\) \[(\w+)\] › (tests\/e2e\/[^:]+):\d+:\d+ › (.+?)\s*─*\s*$/;
// The list reporter's summary at the end: `  2 flaky`, then the tests, indented.
const SECTION = /^\s+\d+ (failed|flaky|passed|skipped|did not run|interrupted)\s*$/;
const ENTRY = /^\s+\[(\w+)\] › (tests\/e2e\/[^:]+):\d+:\d+ › (.+?)\s*─*\s*$/;

/** The tests a job's log names under `failed` and `flaky`; before retries, every one it numbers. */
function outcomes(log) {
  const found = new Map();
  let section = null;
  for (const raw of log.split('\n')) {
    const line = raw.replace(/^\S+Z /, '');
    const s = SECTION.exec(line);
    if (s) { section = s[1]; continue; }
    const e = ENTRY.exec(line);
    if (e && (section === 'failed' || section === 'flaky')) { found.set(`${e[2]} › ${e[3]}`, section); continue; }
    if (!e && section && line.trim()) section = null;
    const h = HEADER.exec(line);
    if (h && !found.has(`${h[2]} › ${h[3]}`)) found.set(`${h[2]} › ${h[3]}`, 'failed');
  }
  return found;
}

const list = json('run', 'list', '--workflow', 'browsers.yml', '--limit', String(runs), '--json', 'databaseId,attempt,headSha');
// Each attempt's jobs, then their logs, eight at a time.
const jobs = list.flatMap((run) => Array.from({ length: run.attempt }, (_, i) => ({ run, attempt: i + 1 })))
  .flatMap(({ run, attempt }) => json('api', `repos/{owner}/{repo}/actions/runs/${run.databaseId}/attempts/${attempt}/jobs`).jobs
    .filter((j) => j.conclusion === 'failure' || j.conclusion === 'success')
    .map((job) => ({ job, sha: run.headSha.slice(0, 7) })));
const logs = [];
for (let i = 0; i < jobs.length; i += 8) {
  // A log GitHub no longer keeps is passed over.
  logs.push(...await Promise.all(jobs.slice(i, i + 8).map(({ job }) => ghAsync('api', `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`).catch(() => ''))));
}

const tally = new Map();
jobs.forEach(({ job, sha }, i) => {
  for (const [test, outcome] of outcomes(logs[i])) {
    const t = tally.get(test) ?? { flaky: 0, failed: 0, engines: new Set(), commits: new Set() };
    t[outcome]++;
    // An engine in parts (chromium (1/3)): named once.
    t.engines.add(job.name.replace(/ \(\d+\/\d+\)$/, ''));
    t.commits.add(sha);
    tally.set(test, t);
  }
});

if (!tally.size) console.log(`Nothing failed in the last ${list.length} runs of Browsers.`);
const rows = [...tally].sort(([, a], [, b]) => b.flaky + b.failed - (a.flaky + a.failed));
for (const [test, t] of rows) {
  console.log(`${String(t.flaky).padStart(3)} flaky ${String(t.failed).padStart(3)} failed  ${test}  (${[...t.engines].join(', ')}; ${[...t.commits].join(' ')})`);
}
