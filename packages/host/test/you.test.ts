import { describe, expect, it } from 'vitest';
import { changeYou, mergeYouFile, readYou } from '../src/you.js';

describe('your settings’ file (0205)', () => {
  it('keeps each setting with when it was set, checked to be of its kind', () => {
    const t = changeYou('', { name: 'Ada', color: '#E5484D', editorsOff: ['rmarkdown', 'rmarkdown', 3], email: 7 }, 1000);
    expect(readYou(t)).toEqual({ name: 'Ada', color: '#e5484d', editorsOff: ['rmarkdown'] });
    expect(JSON.parse(t)).toMatchObject({ name: { value: 'Ada', at: 1000 } });
    expect(readYou(changeYou(t, { color: 'red' }, 2000)).color).toBe('#e5484d');
  });

  it('reads nothing from what is not its file, and passes over entries that are not settings', () => {
    expect(readYou('not json')).toEqual({});
    expect(readYou('[1]')).toEqual({});
    expect(readYou('{"name": "Ada", "color": {"value": "#000000"}, "email": {"value": "a@b", "at": 1}}')).toEqual({ email: 'a@b' });
  });

  it('fills only what it does not have yet, when filling', () => {
    const t = changeYou('', { name: 'Ada' }, 1000);
    expect(readYou(changeYou(t, { name: 'Other', color: '#30a46c' }, 2000, { fill: true }))).toEqual({ name: 'Ada', color: '#30a46c' });
  });

  it('dates a change after what it replaces, whatever this computer’s clock says', () => {
    const t = changeYou('', { name: 'Ada' }, 5000);
    const u = changeYou(t, { name: 'Ada L.' }, 10);
    expect(JSON.parse(u).name).toEqual({ value: 'Ada L.', at: 5001 });
  });

  it('merges by setting, the later change winning, whichever side it is on, the same both ways', () => {
    const base = changeYou('', { name: 'Ada', color: '#e5484d' }, 1000);
    const here = changeYou(base, { color: '#30a46c' }, 3000);
    const there = changeYou(base, { color: '#0090ff', editorsOff: ['text'] }, 2000);
    const one = mergeYouFile(base, here, there);
    expect(one.conflicts).toBe(0);
    expect(readYou(one.text)).toEqual({ name: 'Ada', color: '#30a46c', editorsOff: ['text'] });
    expect(mergeYouFile(base, there, here).text).toBe(one.text);
  });

  it('takes the same value for a tie in time on every device', () => {
    const a = changeYou('', { color: '#30a46c' }, 1000);
    const b = changeYou('', { color: '#0090ff' }, 1000);
    expect(mergeYouFile('', a, b).text).toBe(mergeYouFile('', b, a).text);
  });

  it('keeps settings of kinds it does not know (a newer Kuraa’s), merged the same way', () => {
    const newer = JSON.stringify({ layout: { value: 'wide', at: 5 } });
    const merged = mergeYouFile('', newer, changeYou('', { name: 'Ada' }, 1));
    expect(JSON.parse(merged.text)).toMatchObject({ layout: { value: 'wide', at: 5 }, name: { value: 'Ada', at: 1 } });
    expect(JSON.parse(changeYou(newer, { name: 'Ada' }, 1))).toHaveProperty('layout');
  });
});
