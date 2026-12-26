// A release's notes, drafted from what changed since the last release (decision 0261). pnpm release uses this
// to write the draft that you read and edit before releasing. It can also be run alone, to see the draft for a range:
//
//   node dev/scripts/release-notes.mjs v0.19.3 v0.20.0     the notes v0.20.0 would have been drafted with
//
// The draft has these parts:
// - "Update every device", when what devices say to each other changed: the peers' protocol (PROTOCOL), said as
//   a break only where the two versions no longer meet (MIN_PROTOCOL, 0121), or how a room's session is led
//   (ROOM_PROTOCOL).
// - "New", from the decision records added in the range.
// - "Changes", from what was merged: the subjects of first-parent commits, without "Merge <branch>: ".
//   Merges that say they change nothing Kuraa does (a module moved "as it was") are counted on one line.
// - "Kuraa Notes", where its apps changed since its last release (notes-v<version>): the merges that changed them, for
//   Kuraa Notes' own release, which takes this section, Kuraa's leaving it out (release-notes-part.mjs, 0636); those
//   that changed nothing else but docs are left out of "Changes". Kuraa Notes is released where
//   dev/scripts/notes-changed.mjs says so, this section among its reasons (1038): one written where its own code did
//   not change sends it out.
// - The compare link.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { resolve } from 'node:path';
import process from 'node:process';
import { OWN as NOTES_APPS } from './notes-changed.mjs';

export const DRAFT_MARK = '<!-- Drafted by pnpm release';
const LINK = 'core/host/src/peers/link.ts';
const DECISIONS = 'docs/decisions/';

// What a merge says when it moves code and changes nothing it does.
const UNCHANGED = /no change in what| in parts, step \d+|nothing it does changed|nothing [\w ]+ changes?\b|moved from [\w./]+ as (it|they) w(as|ere)|each body as it was/i;

/**
 * The draft notes for a release of `commit`, the last release being the tag `last` (none: the first release, drafted
 * from everything before it).
 * git(...args) runs git and returns its output, trimmed; repo is "owner/name" on GitHub, for the compare link.
 */
export function draftNotes({ git, last, commit, tag, repo }) {
  const at = (ref, path) => {
    try {
      return git('show', `${ref}:${path}`);
    } catch {
      return ''; // not there then
    }
  };
  const constant = (src, name) => new RegExp(`export const ${name} = (\\d+);`).exec(src)?.[1] ?? null;
  const since = last ? `since ${last}` : 'in it';
  const range = last ? `${last}..${commit}` : commit;
  const out = [`${DRAFT_MARK} from what changed ${since}. Write it for the people who will install it, delete this line, and run pnpm release again. -->`, ''];

  // What devices say to each other.
  const [before, now] = [last ? at(last, LINK) : '', at(commit, LINK)];
  const bumped = constant(before, 'PROTOCOL') !== constant(now, 'PROTOCOL');
  // Since 0121 a new protocol keeps syncing with devices on the one before, unless its oldest (MIN_PROTOCOL) is
  // later than the older version's protocol, or the older's oldest later than the new one's (protocolsMeet).
  const meet = (a, b) => Math.min(+constant(a, 'PROTOCOL'), +constant(b, 'PROTOCOL')) >= Math.max(+(constant(a, 'MIN_PROTOCOL') ?? 0), +(constant(b, 'MIN_PROTOCOL') ?? 0));
  const peers = bumped && !(constant(before, 'MIN_PROTOCOL') && meet(before, now));
  const rooms = (constant(before, 'ROOM_PROTOCOL') ?? '1') !== (constant(now, 'ROOM_PROTOCOL') ?? '1');
  if (last && (bumped || rooms)) {
    out.push('## Update every device', '');
    const was = last.replace(/^v(\d+\.\d+).*/, '$1');
    if (peers) out.push(`**Devices on ${was} and devices on this version can't sync with each other.** Update every device to keep syncing.`, '');
    else if (rooms) out.push(`**Devices on ${was} and devices on this version don't see each other's typing.** Their edits still meet, through git, once each side has saved. Update every device to keep working together live.`, '');
    if (bumped && !peers) out.push(`**Devices on ${was} still sync with this version**, but a device on ${was} drops what only this version says (PROTOCOL ${constant(before, 'PROTOCOL')} → ${constant(now, 'PROTOCOL')}: say what it misses). Update every device.`, '');
  }

  // Decided since the last release.
  const added = (last ? git('diff', '--name-only', '--diff-filter=A', last, commit, '--', DECISIONS) : git('ls-tree', '-r', '--name-only', commit, '--', DECISIONS))
    .split('\n')
    .filter((p) => /\/\d{4}-[^/]+\.md$/.test(p));
  if (added.length) {
    out.push('## New', '');
    for (const path of added) {
      const text = at(commit, path);
      const number = /(\d{4})-/.exec(path)[1];
      const title = /^# \d{4} · (.+)$/m.exec(text)?.[1] ?? path.slice(DECISIONS.length, -3);
      const status = /\*\*Status: (proposed|open)\b/i.exec(text)?.[1].toLowerCase();
      out.push(`- ${title} (${number}${status ? `, ${status}` : ''})`);
    }
    out.push('');
  }

  // What was merged.
  const merged = (r, ...paths) => git('log', '--first-parent', '--format=%s', r, ...(paths.length ? ['--', ...paths] : []))
    .split('\n')
    .filter(Boolean)
    .filter((s) => !/^(Release v|Merge release v|Merge branch '|Merge remote-tracking branch )/.test(s))
    // "Merge <branch>: what it brings", or "Merge what it brings" where merge-to-main was given no branch name.
    .map((s) => s.replace(/^Merge ([^:\s]+: )?/, ''))
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  // Subjects run long: cut at a word, for the editor to finish.
  const item = (s) => `- ${s.length > 220 ? `${s.slice(0, 220).replace(/\s+\S*$/, '')}…` : s}`;
  // Kuraa Notes' own (0636): what changed its apps since its last release, or since Kuraa's where it has none; those
  // merges that changed nothing else but docs are its alone, left out of Kuraa's.
  const lastNotes = git('tag', '--merged', commit, '--list', 'notes-v*', '--sort=-v:refname').split('\n').find(Boolean) || last;
  const notes = merged(lastNotes ? `${lastNotes}..${commit}` : commit, ...NOTES_APPS);
  const beyond = new Set(merged(range, ...NOTES_APPS.map((p) => `:(exclude)${p}`), ':(exclude)docs/'));
  const notesAlone = new Set(notes.filter((s) => !beyond.has(s)));
  const subjects = merged(range).filter((s) => !notesAlone.has(s));
  const unchanged = subjects.filter((s) => UNCHANGED.test(s));
  const changed = subjects.filter((s) => !UNCHANGED.test(s));
  if (changed.length || unchanged.length) {
    out.push('## Changes', '');
    for (const s of changed) out.push(item(s));
    if (unchanged.length) out.push(`- ${unchanged.length} ${unchanged.length === 1 ? 'change' : 'changes'} to how the code is laid out, with no change in what Kuraa does`);
    out.push('');
  }

  if (notes.length) out.push('## Kuraa Notes', '', ...notes.map(item), '');

  if (repo && last) out.push(`**Full Changelog**: https://github.com/${repo}/compare/${last}...${tag}`);
  return `${out.join('\n').trimEnd()}\n`;
}

// Run alone: the draft for a range.
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [last, to] = process.argv.slice(2);
  if (!last || !to) {
    console.error('release-notes: node dev/scripts/release-notes.mjs <last release tag> <commit or tag>');
    process.exit(1);
  }
  const root = resolve(import.meta.dirname, '../..');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const repo = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1];
  process.stdout.write(draftNotes({ git, last, commit: git('rev-parse', `${to}^{commit}`), tag: /^v\d/.test(to) ? to : 'v<version>', repo }));
}
