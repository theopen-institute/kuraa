import { describe, expect, it } from 'vitest';
import type { FeatureSettings, NavigationFile } from '@kuraa-writer/feature-kit/client';
import { buildTree } from '@kuraa-writer/feature-kit/workspace';
import { foldsIn, foldsToKeep, readFolds, saveFolds, type FoldSettings, type FoldStorage } from '../src/folds.js';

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
function browser(entries: Record<string, string> = {}): FoldStorage {
  const map = new Map(Object.entries(entries));
  return { getItem: (k) => map.get(k) ?? null, removeItem: (k) => void map.delete(k) };
}
const file = (path: string): NavigationFile => ({ path, type: 'pandoc-markdown', title: null });
const tree = buildTree([file('notes/a.md'), file('notes/deep/b.md'), file('drafts/c.md'), file('top.md')]);

describe('folders closed, remembered for each workspace with your settings (0128, 0379)', () => {
  it('reads back what was kept, by workspace id, that workspace only', () => {
    const you = settings();
    saveFolds(you, 'w1', ['drafts', 'notes/deep']);
    expect(you.now).toEqual({ w1: ['drafts', 'notes/deep'] });
    expect(readFolds(you, 'w1', 'Novel', browser())).toEqual(new Set(['notes/deep', 'drafts']));
    expect(readFolds(you, 'w2', 'Novel', browser())).toEqual(new Set());
    expect(readFolds(you, undefined, 'Novel', browser())).toEqual(new Set());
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

  it('lets go of folders no longer in the tree, but not while the tree is empty', () => {
    expect(foldsToKeep(new Set(['drafts', 'gone']), tree)).toEqual(['drafts']);
    expect(foldsToKeep(new Set(['drafts', 'gone']), buildTree([]))).toEqual(['drafts', 'gone']);
  });

  it('takes in what this browser kept before, by name, where your settings have none for the workspace', () => {
    const you = settings();
    const old = browser({ 'kuraa:files-collapsed:Novel': '["drafts", 3]' });
    expect(readFolds(you, 'w1', 'Novel', old)).toEqual(new Set(['drafts']));
    expect(you.now).toEqual({ w1: ['drafts'] });
    // Once your settings have them, they are yours, whatever the browser kept.
    saveFolds(you, 'w1', []);
    expect(readFolds(you, 'w1', 'Novel', old)).toEqual(new Set());
    // Not a list, or not JSON: nothing.
    expect(readFolds(settings(), 'w1', 'Novel', browser({ 'kuraa:files-collapsed:Novel': '{"not":"a list"}' }))).toEqual(new Set());
    expect(readFolds(settings(), 'w1', 'Novel', browser({ 'kuraa:files-collapsed:Novel': 'not json' }))).toEqual(new Set());
    expect(readFolds(settings(), 'w1', 'Novel', null)).toEqual(new Set());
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
