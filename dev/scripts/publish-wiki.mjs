// node dev/scripts/publish-wiki.mjs [--push]: copies docs/wiki/ to the repository's GitHub wiki.
//
// The wiki's pages are kept here, beside the code they describe, and changed with it; the GitHub wiki
// is a copy for reading. Its links are made the wiki's own on the way: `Page.md` becomes `Page`, and a
// link out of docs/wiki/ (a decision record, a package) the file's address on GitHub, at main.
//
// It clones the wiki into a folder of the system's temporary folder, replaces its pages with these,
// and commits. With --push it pushes too; without, it says where the commit is, to look at and push.
// GitHub makes a wiki's repository only once its first page is made on the site: until then the
// clone fails, and it says where to make one.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import process from 'node:process';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const origin = execFileSync('git', ['-C', root, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
const repo = origin.match(/github\.com[:/](.+?)(\.git)?$/)?.[1];
if (!repo) throw new Error(`origin is not on GitHub: ${origin}`);
const pages = join(root, 'docs', 'wiki');
const site = `https://github.com/${repo}`;

/** A page's links made the wiki's: to another page by its name, out of docs/wiki by its address at main. */
function wikiLinks(text) {
  return text.replace(/\]\(([^)\s]+)\)/g, (link, to) => {
    if (/^[a-z]+:|^#/.test(to)) return link;
    const [path, anchor = ''] = to.split(/(?=#)/);
    if (!path.includes('/') && path.endsWith('.md')) return `](${path.slice(0, -3)}${anchor})`;
    if (!path.startsWith('../')) return link; // `[text](url)` in a page's code, say
    const target = posix.normalize(posix.join('docs/wiki', path));
    return `](${site}/${target.endsWith('/') ? 'tree' : 'blob'}/main/${target}${anchor})`;
  });
}

const dir = mkdtempSync(join(tmpdir(), 'kuraa-wiki-'));
try {
  execFileSync('git', ['clone', '--quiet', `${site}.wiki.git`, dir], { stdio: 'inherit' });
} catch {
  rmSync(dir, { recursive: true, force: true });
  console.error(`No wiki to copy to yet: make its first page at ${site}/wiki (any text), then run this again.`);
  process.exit(1);
}
for (const f of readdirSync(dir)) if (f.endsWith('.md')) rmSync(join(dir, f));
for (const f of readdirSync(pages)) {
  if (f.endsWith('.md')) writeFileSync(join(dir, f), wikiLinks(readFileSync(join(pages, f), 'utf8')));
}
const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
git('add', '-A');
if (!git('status', '--porcelain').trim()) {
  console.log('The wiki has these pages already.');
  rmSync(dir, { recursive: true, force: true });
  process.exit(0);
}
const from = execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
git('commit', '--quiet', '-m', `docs/wiki at ${from}`);
if (process.argv.includes('--push')) {
  execFileSync('git', ['-C', dir, 'push', '--quiet'], { stdio: 'inherit' });
  rmSync(dir, { recursive: true, force: true });
  console.log(`Published: ${site}/wiki`);
} else {
  console.log(`Committed in ${dir}: look at it there, and push it (git -C ${dir} push), or run this again with --push.`);
}
