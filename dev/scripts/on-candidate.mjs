// node dev/scripts/on-candidate.mjs [dir]: whether HEAD is the tip of a release candidate on origin (candidate/v<version>,
// 0272), whose own runs of CI test it. Exits 0 if so, 1 if not, or if origin cannot be asked.
//
// A release starts by pushing main and its candidate at one commit (0416), and each push ran all of CI: main's run of
// Check, Tauri, Browsers and iOS asks this first, and cancels itself where the candidate's does the same work (1031).
// Cancelled, not passed: nothing it did not test may be taken as tested (release.mjs's problems, ci-main.mjs).
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const dir = process.argv[2] ?? process.cwd();
const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
let on;
try {
  const head = git('rev-parse', 'HEAD');
  on = git('ls-remote', 'origin', 'refs/heads/candidate/*').split('\n').find((line) => line.startsWith(`${head}\t`))?.split('\t')[1];
} catch {
  on = undefined;
}
console.log(on ? `tested on ${on.slice('refs/heads/'.length)}` : 'on no candidate');
process.exit(on ? 0 : 1);
