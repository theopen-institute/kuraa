// Whether an earlier run's libgit2 builds may be tried and published by "Dependency: libgit2" (git-native.yml's
// `builds`): only one of that workflow's own runs, started by hand (workflow_dispatch) in this repository, never a pull
// request's (a fork's runs live in this repository too, and may upload an artifact named git-native), at a commit of
// this checkout's history. Then the workflow checks that nothing they are built from changed since.
//
//   gh api repos/<repository>/actions/runs/<id> | node core/git-native/build/builds-run.mjs <repository> <workflow id>
//
// Exits 1, saying why, where the run is not such a run; else says the run's commit.
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

/**
 * Why the run (as GitHub's API gives it: GET /repos/{repository}/actions/runs/{id}) is not one whose builds this
 * workflow may take, or null where it is. `workflowId`: the id of the workflow taking them (this run's `workflow_id`).
 */
export function whyNotOurs(run, { repository, workflowId }) {
  if (!run || typeof run !== 'object') return 'GitHub gave no run';
  const id = run.id ?? '?';
  if (String(run.workflow_id) !== String(workflowId)) return `run ${id} is of another workflow (${run.path ?? run.workflow_id}), not this one`;
  if (run.event !== 'workflow_dispatch') return `run ${id} was started by ${run.event}, not by hand (workflow_dispatch)`;
  if (run.repository?.full_name !== repository) return `run ${id} is not this repository's (${run.repository?.full_name ?? 'none said'})`;
  if (run.head_repository?.full_name !== repository) return `run ${id} ran on ${run.head_repository?.full_name ?? 'no repository said'}'s code, not this repository's`;
  if (typeof run.head_sha !== 'string' || !/^[0-9a-f]{40}$/.test(run.head_sha)) return `run ${id} names no commit`;
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repository, workflowId] = process.argv.slice(2);
  if (!repository || !workflowId) {
    process.stderr.write('builds-run: <repository> <workflow id>, the run as JSON on standard input\n');
    process.exit(2);
  }
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  let run;
  try {
    run = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (e) {
    process.stderr.write(`builds-run: the run could not be read (${e.message})\n`);
    process.exit(1);
  }
  const why = whyNotOurs(run, { repository, workflowId });
  if (why) {
    process.stderr.write(`builds-run: ${why}: its builds are not taken. Run this without builds.\n`);
    process.exit(1);
  }
  process.stdout.write(`${run.head_sha}\n`);
}
