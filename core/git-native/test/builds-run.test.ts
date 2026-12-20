// The libgit2 builds of an earlier run taken by "Dependency: libgit2" (git-native.yml's `builds`) only from one of its
// own runs, started by hand in this repository: never a pull request's, whose run a fork's workflow made and whose
// artifact can be named git-native too (security audit of 2026-12-20, BR-1).
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build script, plain JavaScript with no types of its own.
import { whyNotOurs } from '../build/builds-run.mjs';

const REPO = 'owner/kuraa';
const WORKFLOW = 4242;
const ours = {
  id: 1001,
  workflow_id: WORKFLOW,
  path: '.github/workflows/git-native.yml',
  event: 'workflow_dispatch',
  repository: { full_name: REPO },
  head_repository: { full_name: REPO },
  head_branch: 'main',
  head_sha: 'a'.repeat(40),
};
const why = (run: object) => whyNotOurs(run, { repository: REPO, workflowId: String(WORKFLOW) });

describe('the run whose libgit2 builds are taken', () => {
  it('is one of this workflow’s, started by hand in this repository', () => {
    expect(why(ours)).toBeNull();
  });

  it('is never a fork’s pull request’s, whatever its workflow is called', () => {
    expect(why({ ...ours, workflow_id: 9999, path: '.github/workflows/evil.yml', event: 'pull_request', head_repository: { full_name: 'someone/kuraa' }, head_branch: 'patch-1' })).toMatch(/another workflow/);
    expect(why({ ...ours, event: 'pull_request', head_repository: { full_name: 'someone/kuraa' } })).toMatch(/pull_request/);
    expect(why({ ...ours, event: 'pull_request_target' })).toMatch(/not by hand/);
  });

  it('is not another workflow’s of this repository, nor one that ran on another repository’s code', () => {
    expect(why({ ...ours, workflow_id: WORKFLOW + 1, path: '.github/workflows/check.yml' })).toMatch(/another workflow/);
    expect(why({ ...ours, head_repository: { full_name: 'someone/kuraa' } })).toMatch(/someone\/kuraa/);
    expect(why({ ...ours, repository: { full_name: 'someone/kuraa' } })).toMatch(/not this repository/);
    expect(why({ ...ours, head_repository: null })).toMatch(/no repository said/);
  });

  it('names a commit', () => {
    expect(why({ ...ours, head_sha: 'main' })).toMatch(/names no commit/);
    expect(why(null as never)).toMatch(/no run/);
  });
});
