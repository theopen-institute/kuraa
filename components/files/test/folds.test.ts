import { describe, expect, it } from 'vitest';
import type { FeatureSettings, NavigationFile } from '@kuraa-writer/page-kit';
import { buildTree } from '@kuraa-writer/feature-kit/workspace';
import { folderSeen, foldsIn, foldsToKeep, readFolds, saveFolds, type FoldSettings } from '../src/folds.js';

function settings(): FoldSettings & { now: FeatureSettings; sets: number } {
  const s = {
    now: {} as FeatureSettings,
    sets: 0,
    get: () => s.now,
    set: (v: FeatureSettings | null) => {
      s.sets++;
      s.now = v ?? {};
    },
  };
  return s;
}
const file = (path: string): NavigationFile => ({ path, type: 'pandoc-markdown', title: null });
const tree = buildTree([file('notes/a.md'), file('notes/deep/b.md'), file('drafts/c.md'), file('top.md')]);

describe('folders closed, remembered for each workspace with your settings (0128, 0379)', () => {
  it('reads back what was kept, by workspace id, that workspace only', () => {
    const you = settings();
    saveFolds(you, 'w1', ['drafts', 'notes/deep']);
    expect(you.now).toEqual({ w1: ['drafts', 'notes/deep'] });
    expect(readFolds(you, 'w1')).toEqual(new Set(['notes/deep', 'drafts']));
    expect(readFolds(you, 'w2')).toEqual(new Set());
    expect(readFolds(you, undefined)).toEqual(new Set());
  });

  it('keeps an empty list once every folder is open, and changes nothing where nothing changed', () => {
    const you = settings();
    saveFolds(you, 'w1', ['drafts']);
    saveFolds(you, 'w1', []);
    expect(you.now).toEqual({ w1: [] });
    const sets = you.sets;
    saveFolds(you, 'w1', []);
    expect(you.sets).toBe(sets);
  });

  it('lets go of folders seen in the tree and gone from it, but not of those not seen yet (0857)', () => {
    const seen = new Set<string>();
    folderSeen(seen, tree);
    // Nothing seen yet (no files come, or a list without a space's files as a phone's workspace opens): all kept.
    expect(foldsToKeep(new Set(['drafts', 'spaced']), buildTree([]), new Set())).toEqual(['drafts', 'spaced']);
    expect(foldsToKeep(new Set(['drafts', 'spaced']), buildTree([file('drafts/c.md')]), new Set(['drafts']))).toEqual(['drafts', 'spaced']);
    // Seen, then gone (deleted, or moved away by someone else): let go of.
    folderSeen(seen, buildTree([file('gone/x.md')]));
    expect(foldsToKeep(new Set(['drafts', 'gone', 'spaced']), tree, seen)).toEqual(['drafts', 'spaced']);
  });

  it('reads a change from another device as it comes', () => {
    expect(foldsIn({ w1: ['a'], w2: ['b'] }, 'w2')).toEqual(new Set(['b']));
    expect(foldsIn({ w1: ['a'] }, 'w2')).toBeNull();
    expect(foldsIn({ w1: ['a'] }, undefined)).toBeNull();
  });

  it('keeps under what the host keeps: other workspaces go first, those with none closed before', () => {
    const you = settings();
    const many = (n: number) => Array.from({ length: n }, (_, i) => `folder-${'x'.repeat(40)}-${i}`);
    you.now = { empty: [], other: many(700) };
    saveFolds(you, 'w1', many(600));
    expect(Object.keys(you.now).sort()).toEqual(['w1']);
    expect(JSON.stringify(you.now).length).toBeLessThan(64 * 1024);
  });
});
