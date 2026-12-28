// The sealed copies and pack logs a duplicate brought from the workspace it was copied from, let go of as Kuraa starts
// (0868; carries/copies-unsealed-data.ts): only where that workspace is on the device too, and they are none of the
// duplicate's own.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carryDevice } from '../src/carries/index.js';
import copiesUnsealedData from '../src/carries/copies-unsealed-data.js';
import type { AnyCarry } from '../src/carries/carry.js';
import { everyoneSpace, Identity } from '../src/peers/index.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { sealedSpacesIn } from '../src/sealedLeft.js';
import { stateDirOf } from '../src/stateDir.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const folder = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-copies-sealed-'));
  dirs.push(d);
  return d;
};

/** A workspace, and its everyone-space. */
async function workspace(): Promise<{ dir: string; history: string; stateDir: string; space: string }> {
  const dir = folder();
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const git = repositoryAt(dir);
  const id = new Identity(git, join(dir, '.git', 'kuraa'));
  await id.found();
  const stateDir = await stateDirOf(git);
  mkdirSync(join(stateDir, 'history'), { recursive: true });
  return { dir, history: join(stateDir, 'history'), stateDir, space: everyoneSpace((await id.workspace())!.id) };
}

/** Sealed copies and a log of a space, as a workspace keeps them, and a file of the history's that is not sealed. */
function sealedIn(history: string, space: string): void {
  const sealed = join(history, 'sealed.git');
  execFileSync('git', ['init', '-q', '--bare', sealed]);
  const tree = execFileSync('git', ['--git-dir', sealed, 'hash-object', '-t', 'tree', '-w', '--stdin'], { input: '', encoding: 'utf8' }).trim();
  const who = { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@a', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@a' };
  const commit = execFileSync('git', ['--git-dir', sealed, 'commit-tree', tree, '-m', 'x'], { encoding: 'utf8', env: { ...process.env, ...who } }).trim();
  execFileSync('git', ['--git-dir', sealed, 'update-ref', `refs/sealed/${space}/${'a'.repeat(64)}`, commit]);
  mkdirSync(join(history, 'pack-logs'), { recursive: true });
  writeFileSync(join(history, 'pack-logs', 'CORESTORE'), 'x');
  writeFileSync(join(history, 'pack-logs.json'), JSON.stringify({ mine: {}, theirs: { ['c'.repeat(64)]: { binding: { space }, taken: 1 } } }));
  writeFileSync(join(history, 'sealed-refs.json'), JSON.stringify({ [space]: { commit } }));
  writeFileSync(join(history, 'returned.json'), '{}');
}

const lines: string[] = [];
const start = (o: { folders: string[]; server?: boolean }) => {
  const person = folder();
  return carryDevice({ person, root: person, log: (m) => void lines.push(m), server: !!o.server, oneKey: { file: join(person, 'device-key.json'), out: [], folders: o.folders } }, [copiesUnsealedData as AnyCarry]);
};
const names = (history: string) => readdirSync(history).sort();
const ALL = ['pack-logs', 'pack-logs.json', 'returned.json', 'sealed-refs.json', 'sealed.git'];

describe('a duplicate’s sealed copies of the workspace it was copied from (0868)', () => {
  it('go as Kuraa starts, that workspace on the device too; its own stay; twice, nothing done', async () => {
    const [original, copy] = [await workspace(), await workspace()];
    for (const w of [original, copy]) sealedIn(w.history, original.space);
    expect([...(await sealedSpacesIn(copy.stateDir))]).toEqual([original.space]);
    // Listed in either order, with a folder that is gone.
    const folders = [copy.dir, join(copy.dir, 'gone'), original.dir];
    expect(await start({ folders })).toMatchObject([{ id: 'copies-unsealed-data', carried: true }]);
    expect(names(copy.history)).toEqual(['returned.json']);
    expect(names(original.history)).toEqual(ALL);
    expect(await start({ folders })).toEqual([]);
  });

  it('stay where that workspace is not on the device, on a server, and where the duplicate has sealed copies of its own', async () => {
    const [original, copy, sealedSince] = [await workspace(), await workspace(), await workspace()];
    for (const w of [original, copy, sealedSince]) sealedIn(w.history, original.space);
    const log = join(sealedSince.history, 'sealed-refs.json');
    writeFileSync(log, JSON.stringify({ ...(JSON.parse(readFileSync(log, 'utf8')) as object), [sealedSince.space]: {} }));
    expect(await start({ folders: [copy.dir] })).toEqual([]);
    expect(await start({ folders: [copy.dir, original.dir], server: true })).toEqual([]);
    expect(await start({ folders: [sealedSince.dir, original.dir] })).toEqual([]);
    for (const w of [original, copy, sealedSince]) expect(names(w.history)).toEqual(ALL);
  });

  it('go at the next start where a removal was cut short', async () => {
    const [original, copy] = [await workspace(), await workspace()];
    for (const w of [original, copy]) sealedIn(w.history, original.space);
    // Stopped with the repository half gone.
    rmSync(join(copy.history, 'sealed.git', 'HEAD'));
    rmSync(join(copy.history, 'sealed.git', 'refs'), { recursive: true });
    rmSync(join(copy.history, 'pack-logs'), { recursive: true });
    expect(await start({ folders: [copy.dir, original.dir] })).toMatchObject([{ carried: true }]);
    expect(names(copy.history)).toEqual(['returned.json']);
    expect(existsSync(join(original.history, 'sealed.git', 'HEAD'))).toBe(true);
  });

  it('stay where a list of them cannot be read, and the log says so', async () => {
    const [original, copy] = [await workspace(), await workspace()];
    for (const w of [original, copy]) sealedIn(w.history, original.space);
    writeFileSync(join(copy.history, 'pack-logs.json'), '{ cut');
    lines.length = 0;
    expect(await start({ folders: [copy.dir, original.dir] })).toEqual([]);
    expect(names(copy.history)).toEqual(ALL);
    expect(lines.join('\n')).toContain('its sealed copies not looked at');
  });
});
