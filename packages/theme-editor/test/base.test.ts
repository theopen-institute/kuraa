// A theme's base (0566): what a theme changes from the theme it was based on, a value put back to that one's, and the
// theme moved to another base, what it changed kept.
import { describe, expect, it } from 'vitest';
import { DEFAULT_COLOURS, type Theme } from '@kuraa-writer/theme-kit';
import { changedFrom, draftOf, rebase, resetTo, themeOf } from '../src/model.js';

const sans: Theme = { label: 'Sans', fonts: { serif: 'Inter, sans-serif' }, sizes: { 'doc-text': 17 } };
const draft: Theme = { label: 'Draft', fonts: { serif: 'Plex Mono, monospace' }, sizes: { 'doc-text': 17, 'doc-leading': 1.65 } };

describe('a theme’s base', () => {
  it('finds nothing changed in a copy of its base, and Kuraa’s own written out the same as left out', () => {
    expect(changedFrom(draftOf({ ...sans, label: 'Mine' }), draftOf(sans)).size).toBe(0);
    const kuraas = draftOf({ label: 'Kuraa' });
    expect(changedFrom(draftOf({ label: 'x', light: { bg: DEFAULT_COLOURS.light.bg.toUpperCase() } }), kuraas).size).toBe(0);
  });

  it('names each value changed by its key', () => {
    const mine = draftOf({ ...sans, label: 'Mine', sizes: { 'doc-text': 19 }, dark: { accent: '#ff0000' }, marks: 'shown', axes: { serif: { wght: 380 } } });
    expect([...changedFrom(mine, draftOf(sans))].sort()).toEqual(['axes:serif', 'dark:accent', 'marks', 'size:doc-text']);
  });

  it('puts a value back to its base’s, or to none where the base gives none', () => {
    const mine = draftOf({ ...sans, label: 'Mine', sizes: { 'doc-text': 19, 'doc-leading': 1.7 } });
    resetTo(mine, draftOf(sans), 'size:doc-text');
    resetTo(mine, draftOf(sans), 'size:doc-leading');
    expect(mine.sizes).toEqual({ 'doc-text': 17 });
  });

  it('moved to another base, keeps what it changed and takes the rest from the new one', () => {
    const mine = draftOf({ ...sans, label: 'Mine', description: 'Mine', light: { accent: '#123456' }, sizes: { 'doc-text': 17 } });
    const { draft: moved } = rebase(mine, [], draftOf(sans), draftOf(draft), []);
    expect(themeOf(moved)).toEqual({ label: 'Mine', description: 'Mine', light: { accent: '#123456' }, fonts: { serif: 'Plex Mono, monospace' }, sizes: { 'doc-text': 17, 'doc-leading': 1.65 } });
  });

  it('moved, keeps the fonts the person added and those a kept font list names, and takes the new base’s', () => {
    const file = (family: string, name: string) => ({ family, file: `fonts/${name}.woff2` });
    const base = draftOf({ label: 'B', fonts: { serif: 'Old' }, fontFiles: [file('Old', 'old')] });
    const next = draftOf({ label: 'N', fonts: { serif: 'New' }, fontFiles: [file('New', 'new'), file('Clash', 'mine')] });
    const mine = draftOf({ label: 'Mine', fonts: { serif: 'Old', mono: 'Mine' }, fontFiles: [file('Old', 'old'), file('Mine', 'mine')] });
    const r = rebase(mine, ['old-bytes', 'mine-bytes'], base, next, ['new-bytes', 'clash-bytes']);
    // The old base's Old dropped (its serif list not changed, now New's); Mine kept, renamed beside the new base's file.
    expect(r.draft.fonts).toEqual({ serif: 'New', mono: 'Mine' });
    expect(r.draft.fontFiles.map((f) => f.file)).toEqual(['fonts/new.woff2', 'fonts/mine.woff2', 'fonts/mine-2.woff2']);
    expect(r.fonts).toEqual(['new-bytes', 'clash-bytes', 'mine-bytes']);
  });

  it('moved to its own base again from itself, is its base all over (Reset all), its name its own', () => {
    const mine = draftOf({ label: 'Mine', light: { accent: '#123456' }, fonts: { serif: 'X' }, fontFiles: [{ family: 'X', file: 'fonts/x.woff2' }] });
    const r = rebase(mine, ['x'], mine, draftOf(sans), []);
    expect(themeOf(r.draft)).toEqual({ ...sans, label: 'Mine' });
    expect(r.fonts).toEqual([]);
  });
});
