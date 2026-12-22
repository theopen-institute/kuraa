// The open workspace synced with its online copies as it opens (0377, 0279): one sync under way per workspace.
import { describe, expect, it } from 'vitest';
import { syncsUnderWay } from '../src/workspaceSync.js';

describe('the syncs under way', () => {
  it('leave one of a workspace to the one under way there, but not another workspace’s (1000 C3)', () => {
    let t = 1000;
    const syncs = syncsUnderWay(120_000, () => t);
    const a = syncs.begin('http://hub/w/a');
    expect(a).not.toBeNull();
    // A's under way: another of A's left to it, B's (opened meanwhile) begun.
    expect(syncs.begin('http://hub/w/a')).toBeNull();
    const b = syncs.begin('http://hub/w/b');
    expect(b).not.toBeNull();
    a!();
    expect(syncs.begin('http://hub/w/a')).not.toBeNull();
    // B's never answered: left to it no longer than the limit (0985).
    t += 120_001;
    expect(syncs.begin('http://hub/w/b')).not.toBeNull();
    // The first B's ending says nothing of the one begun since.
    b!();
    expect(syncs.begin('http://hub/w/b')).toBeNull();
  });
});
