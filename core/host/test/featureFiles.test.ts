// The core's files about features merged as JSON: two devices changing features
// at once never leave a file that is not JSON.
import { describe, expect, it } from 'vitest';
import { mergeCompanionsFile, mergeFeatureFile, mergeFeaturesFile, stable } from '../src/featureFiles.js';

const merged = (base: object, a: object, b: object) => JSON.parse(mergeFeaturesFile(stable(base), stable(a), stable(b))!.text) as unknown;

describe('.kuraa/features.json merged', () => {
  it('takes each side’s change to a different feature', () => {
    expect(merged({}, { marks: { on: true } }, { search: { on: false } })).toEqual({ marks: { on: true }, search: { on: false } });
  });

  it('takes each side’s change to a different setting of one feature, and a change both made alike once', () => {
    const base = { compile: { toc: false, numbering: 'none' } };
    expect(merged(base, { compile: { toc: true, numbering: 'none' } }, { compile: { toc: false, numbering: 'chapters' } })).toEqual({ compile: { toc: true, numbering: 'chapters' } });
    expect(merged(base, { compile: { toc: true, numbering: 'none' } }, { compile: { toc: true, numbering: 'none' } })).toEqual({ compile: { toc: true, numbering: 'none' } });
  });

  it('takes a feature’s entry taken away (back to its default) where the other side left it alone, and drops an entry left empty', () => {
    expect(merged({ marks: { on: false }, search: { on: false } }, { search: { on: false } }, { marks: { on: false } })).toEqual({});
  });

  it('takes the first side where both changed one value differently, the same text whichever device merges', () => {
    const a = { marks: { label: '*' } };
    const b = { marks: { label: '+' } };
    expect(merged({ marks: { label: '-' } }, a, b)).toEqual(a);
    const r = mergeFeaturesFile(stable({ marks: { label: '-' } }), stable(a), stable(b))!;
    expect(r.conflicts).toBe(0);
    expect(r.text).toBe(stable(a));
  });

  it('is merged as lines where a side is not JSON', () => {
    expect(mergeFeaturesFile('{}', '<<<<<<< ada\n', '{}')).toBeNull();
    expect(mergeFeatureFile('.kuraa/features.json', '{}', '{}', 'nope')).toBeNull();
    expect(mergeFeatureFile('notes.json', '{}', '{}', '{}')).toBeNull();
  });

  it('merges the workspace’s slots (0417 §7) by slot, as a feature’s settings are', () => {
    const base = { $slots: { search: 'kuraa.search' }, marks: { on: true } };
    expect(merged(base, { $slots: { search: 'acme.find' }, marks: { on: true } }, { $slots: { search: 'kuraa.search', compileFolder: 'acme.book' }, marks: { on: false } }))
      .toEqual({ $slots: { search: 'acme.find', compileFolder: 'acme.book' }, marks: { on: false } });
    // Both back to Kuraa's own: nothing kept.
    expect(merged(base, { marks: { on: true } }, { marks: { on: true } })).toEqual({ marks: { on: true } });
  });

  it('takes a missing base as nothing said', () => {
    expect(JSON.parse(mergeFeaturesFile('', stable({ a: { on: true } }), stable({ b: { on: true } }))!.text)).toEqual({ a: { on: true }, b: { on: true } });
  });
});

describe('.kuraa/companions.json merged', () => {
  it('records every suffix either side records, in order', () => {
    const r = mergeCompanionsFile(stable({ suffixes: [] }), stable({ suffixes: ['.marks'] }), stable({ suffixes: ['.annotations'] }))!;
    expect(JSON.parse(r.text)).toEqual({ suffixes: ['.annotations', '.marks'] });
    expect(r.conflicts).toBe(0);
  });

  it('leaves out what is not a suffix', () => {
    expect(JSON.parse(mergeCompanionsFile('', stable({ suffixes: ['.a', '../x', 3] }), stable({ suffixes: ['.a'] }))!.text)).toEqual({ suffixes: ['.a'] });
  });
});
