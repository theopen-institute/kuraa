// A style as one file (0471, step 4): its YAML alone, or a zip of its folder; read back either way, a folder zipped
// whole taken from inside it, and refused where it is not a style (no style.yml, a place outside it, a kind of file a
// style does not bring, too large); saved from a workspace and added to another under an id none has, in one commit.
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { parse } from 'yaml';
import { callRoute } from '@kuraa-writer/host-kit';
import { fakeHostContext } from '@kuraa-writer/component-fakes';
import { previewFeature } from '../src/index.js';
import { STYLE_AS_FILE, STYLE_FROM_FILE } from '../src/routes.js';
import { MOST_BYTES, nameFromFile, packStyle, unpackStyle } from '../src/style-file.js';

const FONT = new Uint8Array([0, 1, 0, 0, 0, 9, 0xff, 0xfe, 7]);
const yml = strToU8('name: House\nmainfont: Literata\nfonts: [fonts/Literata.ttf]\n');
const names = (r: ReturnType<typeof unpackStyle>) => ('files' in r ? r.files.map((f) => f.name) : r.problem);

describe('a style file', () => {
  it('is its YAML alone where the style brings nothing else, else a zip of its folder', () => {
    expect(packStyle([{ name: 'style.yml', bytes: yml }])).toBe(yml);
    const zip = packStyle([{ name: 'fonts/Literata.ttf', bytes: FONT }, { name: 'style.yml', bytes: yml }]);
    expect(Object.keys(unzipSync(zip))).toEqual(['style.yml', 'fonts/Literata.ttf']);
  });

  it('is read back either way, a folder zipped whole taken from inside it, hidden files left out', () => {
    expect(names(unpackStyle(yml))).toEqual(['style.yml']);
    const r = unpackStyle(packStyle([{ name: 'style.yml', bytes: yml }, { name: 'fonts/Literata.ttf', bytes: FONT }]));
    expect(r).toEqual({ files: [{ name: 'style.yml', bytes: yml }, { name: 'fonts/Literata.ttf', bytes: FONT }] });
    expect(names(unpackStyle(zipSync({ 'house/style.yml': yml, 'house/page.typ': strToU8('#let conf(doc) = doc\n'), '__MACOSX/house/._style.yml': FONT, 'house/.DS_Store': FONT })))).toEqual(['style.yml', 'page.typ']);
  });

  it('is refused where it is not a style', () => {
    expect(names(unpackStyle(strToU8('- a list\n')))).toMatch(/not YAML naming the style’s settings/);
    expect(names(unpackStyle(FONT))).toMatch(/style.yml is not text/);
    expect(names(unpackStyle(zipSync({ 'page.typ': strToU8('x') })))).toMatch(/has no style.yml/);
    expect(names(unpackStyle(zipSync({ 'style.yml': yml, 'run.sh': strToU8('rm -rf /') })))).toMatch(/run.sh is not a file a style brings/);
    expect(names(unpackStyle(zipSync({ 'style.yml': yml, '../escape.css': strToU8('x') })))).toMatch(/not a place in the style’s folder/);
    expect(names(unpackStyle(zipSync({ 'style.yml': yml, 'a.css': new Uint8Array([0xff, 0xfe]) })))).toMatch(/a.css is not text/);
    expect(names(unpackStyle(zipSync({ 'style.yml': yml, 'big.ttf': new Uint8Array(MOST_BYTES) }, { level: 9 })))).toMatch(/more than a style may/);
    expect(names(unpackStyle(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])))).toMatch(/zip could not be read/);
  });

  it('names a style by the file it came in where its YAML names none', () => {
    expect(nameFromFile('/Users/me/Downloads/House style.kuraa-style')).toBe('House style');
    expect(nameFromFile('thesis.yml')).toBe('thesis');
  });
});

describe('a style saved as a file and added from one', () => {
  it('goes out whole, fonts as their bytes, and comes into another workspace under an id none has', async () => {
    const from = fakeHostContext({ feature: previewFeature, files: { '.kuraa/styles/house/style.yml': strFromU8(yml) }, bytes: { '.kuraa/styles/house/fonts/Literata.ttf': FONT } });
    const out = await callRoute((await previewFeature.workspace!(from))!.routes, STYLE_AS_FILE, { query: { id: 'house' } });
    expect(out).toMatchObject({ type: 'application/octet-stream', name: 'house.kuraa-style', download: true });
    const file = out.data as Uint8Array;

    const to = fakeHostContext({ feature: previewFeature, files: { '.kuraa/styles/house/style.yml': 'name: Theirs\n' } });
    const routes = (await previewFeature.workspace!(to))!.routes;
    expect(await callRoute(routes, STYLE_FROM_FILE, { query: { name: 'house.kuraa-style' }, body: file })).toEqual({ id: 'house-2', name: 'House' });
    expect(to.files.get('.kuraa/styles/house-2/style.yml')).toBe(strFromU8(yml));
    expect(to.fileBytes.get('.kuraa/styles/house-2/fonts/Literata.ttf')).toEqual(FONT);
    expect(to.commits.at(-1)).toMatchObject({ paths: ['.kuraa/styles/house-2/style.yml', '.kuraa/styles/house-2/fonts/Literata.ttf'], message: 'Add the style House' });

    // Its YAML alone, unnamed: named by its file. Not a style: refused, nothing written.
    expect(await callRoute(routes, STYLE_FROM_FILE, { query: { name: 'Thesis.yml' }, body: strToU8('fontsize: 12\n') })).toEqual({ id: 'thesis', name: 'Thesis' });
    expect(parse(to.files.get('.kuraa/styles/thesis/style.yml')!)).toEqual({ name: 'Thesis', fontsize: 12 });
    const commits = to.commits.length;
    await expect(callRoute(routes, STYLE_FROM_FILE, { query: { name: 'x.kuraa-style' }, body: strToU8('- a list\n') })).rejects.toThrow(/not a style file/);
    expect(to.commits.length).toBe(commits);
    await expect(callRoute(routes, STYLE_AS_FILE, { query: { id: 'nowhere' } })).rejects.toThrow(/no style nowhere/);
  });
});
