// The copy a trial on real state runs on (README.md here): this computer's Kuraa state copied to a folder of its
// own, readable by its owner alone, and every path in it that named the real folders made to name the copy's.
// Read-only on the real state. Run by the person whose state it is, or with their word:
//
//   node --import tsx dev/scripts/trial-on-copy/copy.mts <copy> [<workspace id> …]
//
// The workspaces named are the ones the copy's host lists (all of the signed-in person's, where none is named): each
// more is more keys asked of the Keychain later.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const base = resolve(process.argv[2] ?? '');
const only = process.argv.slice(3);
const REAL = homedir();
if (!process.argv[2] || base.startsWith(REAL)) throw new Error('give a folder for the copy, outside your home folder (a short path: /private/tmp/kc)');
if (existsSync(base)) throw new Error(`${base} is there already: delete it first`);
const home = join(base, 'home');
const data = join(home, 'Library', 'Application Support', 'kuraa');
mkdirSync(data, { recursive: true });
chmodSync(base, 0o700);
mkdirSync(join(base, 't'));
// Copied as the file system's clones where it can (-c): at once, and taking no room until changed.
const cp = (from: string, to: string) => execFileSync('cp', ['-Rc', from, to]);
cp(join(REAL, '.kuraa'), join(home, '.kuraa'));
for (const n of readdirSync(REAL)) if (n.startsWith('Kuraa Workspaces')) cp(join(REAL, n), join(home, n));
const app = join(REAL, 'Library', 'Application Support', 'kuraa');
for (const n of ['people', 'components']) if (existsSync(join(app, n))) cp(join(app, n), join(data, n));
// The Keychain is found through the home folder: the copy's leads to the real one, which preload.ts only ever reads.
symlinkSync(join(REAL, 'Library', 'Keychains'), join(home, 'Library', 'Keychains'));
writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = copy\n\temail = copy@trial.invalid\n[init]\n\tdefaultBranch = main\n');

// Not the network's nodes the real host knows, nor the locks of the real host, which runs still.
const walk = (dir: string, each: (file: string, name: string) => void, depth = 0): void => {
  if (depth > 7) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (e.name !== 'objects' && e.name !== 'node_modules') walk(join(dir, e.name), each, depth + 1);
    } else each(join(dir, e.name), e.name);
  }
};
let rewritten = 0;
walk(home, (file, name) => {
  if (/^\.?dht-nodes\.json/.test(name) || /^(host|you|hub)\.lock$/.test(name) || name.endsWith('.takeover')) return rmSync(file, { force: true });
  // The pack logs' mark of the device they were made on (hypercore's CORESTORE file, which holds the file's own number
  // on disk): a copy's is refused ("Invalid device file, was modified"), as two copies of one log must never both
  // write. The copy's is made anew; it meets no one the real one meets.
  if (name === 'CORESTORE' && file.includes('pack-logs')) return rmSync(file, { force: true });
  // Where a path of the real home is written: a repository's config (its folder), a folder's .git (its repository), a list of workspaces.
  if (!(name === 'config' || name === '.git' || name === 'workspaces.json') || statSync(file).size > 1_000_000) return;
  const text = readFileSync(file, 'utf8');
  if (!text.includes(REAL)) return;
  writeFileSync(file, text.split(REAL).join(home));
  rewritten++;
});

const signedIn = (JSON.parse(readFileSync(join(home, '.kuraa', 'people.json'), 'utf8')) as { signedIn?: string }).signedIn;
if (!signedIn) throw new Error('no one is signed in on this computer, by ~/.kuraa/people.json');
type Listed = { id: string; name: string; dir: string };
const all = JSON.parse(readFileSync(join(data, 'people', signedIn, 'workspaces.json'), 'utf8')) as Listed[];
const listed = only.length ? all.filter((w) => only.includes(w.id)) : all;
for (const id of only) if (!all.some((w) => w.id === id)) throw new Error(`no workspace ${id} on this computer's list (${all.map((w) => w.id).join(', ')})`);
for (const w of listed) if (!w.dir.startsWith(home) || !existsSync(w.dir)) throw new Error(`${w.id} is not in the copy: ${w.dir}`);
// The command line's host keeps its list here (host-cli.ts); the app's own is a person's workspaces.json.
writeFileSync(join(data, 'host-workspaces.json'), JSON.stringify(listed, null, 1));
console.log(`copied to ${base} (yours alone to read); ${rewritten} files made to name the copy's folders; ${listed.length} of ${all.length} workspaces listed: ${listed.map((w) => w.id).join(', ')}`);
console.log(`Delete it once the trial is read: rm -rf ${base}`);
