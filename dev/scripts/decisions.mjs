// node dev/scripts/decisions.mjs --check | --write | --tidy <main>: the decision records' index, and what later records did
// to each (0703). `pnpm lint` runs --check (dev/scripts/lint-made.mjs); merge-to-main runs --tidy after merging main in
// (`git config claude.tidyMerge`).
//
// Each record (docs/decisions/NNNN-slug.md) begins with a header of four lines at most, then its title:
//
//   ---
//   status: done                 proposed | decided | in progress | done | withdrawn
//   area: sync                   one of the areas docs/decisions/areas.md names
//   changes: [0028, 0035]        records whose decision this one changes in part (optional)
//   replaces: [0032]             records this one puts wholly out of force (optional)
//   ---
//   # 0038 · Equal peers: every member has the same say
//
// From these it makes, as --write writes them and --check wants them:
//   - docs/decisions/README.md, the index: areas.md's words, each area followed by its records (number, title, and
//     how each stands: its status, or *replaced by* and *changed by* the records that did so), and what is open;
//   - under each record's title, a line saying which later records replaced or changed it, between two comments;
//   - docs/decisions/open.md, what the records leave undecided or put off, item by item, until marked settled (0704;
//     below, "What the records leave open").
// None is edited by hand. README.md and open.md merge as a union (.gitattributes), so two branches' records never
// conflict there; --tidy makes it again once main is merged in.
//
// --merge <base> <ours> <theirs> [<marker size>]: git's merge driver for a record (.gitattributes: merge=decisions;
// `git config merge.decisions.driver`, 0889). Git's own merge, and then two shapes of conflict resolved: a header's
// changes:/replaces: list or the made line both sides named more records in (the union), and one line both sides only
// added to the end of (a step marked built by each: both additions). Any other conflict is left, markers and all.
//
// --tidy <main>, in a branch's worktree with main merged in: a record numbered as one of main's that main lacks (two
// chats took the same next number) is given the next free number, and the lines this branch added are changed to say
// it: every mention in Markdown, and in other files those on a comment line or that say `decisions/`; any other line
// still saying the old number is listed and nothing is committed, for whoever merges to look at (the index and the
// records' lines made again all the same, so what they commit is as made). Then the index and the records' lines are
// made again, and committed if that changed anything.
import { execFileSync, spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = process.env.KURAA_DECISIONS_ROOT ?? resolve(import.meta.dirname, '../..');
const DIR = 'docs/decisions';
const AREAS = `${DIR}/areas.md`;
const INDEX = `${DIR}/README.md`;
const OPEN_INDEX = `${DIR}/open.md`;
const STATUSES = ['proposed', 'decided', 'in progress', 'done', 'withdrawn'];
const OPEN = new Set(['proposed', 'decided', 'in progress']);
const NAME = /^(\d{4})-[a-z0-9][a-z0-9-]*\.md$/;
const MADE_START = '<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->';
const MADE_END = '<!-- /made -->';

const path = (f) => join(ROOT, f);
const read = (f) => readFileSync(path(f), 'utf8');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

// ── Reading ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function parseRecord(file, text, problems) {
  const n = file.slice(0, 4);
  const say = (what) => problems.push(`${DIR}/${file}: ${what}`);
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) {
    say('no header (a first line of ---, then status:, area:, and changes:/replaces: if any, then ---)');
    return null;
  }
  const fields = {};
  for (const line of m[1].split('\n')) {
    const f = /^([a-z]+):\s*(.*?)\s*$/.exec(line);
    if (!f) say(`a header line it cannot read: ${JSON.stringify(line)}`);
    else if (!['status', 'area', 'changes', 'replaces'].includes(f[1])) say(`a header field it does not know: ${f[1]}`);
    else fields[f[1]] = f[2];
  }
  const list = (key) => {
    const v = fields[key];
    if (v === undefined) return [];
    const l = /^\[\s*((?:\d{4}\s*,\s*)*\d{4})?\s*\]$/.exec(v);
    if (!l) {
      say(`${key}: is a list of record numbers, as [0028, 0035]`);
      return [];
    }
    return l[1] ? l[1].split(/\s*,\s*/) : [];
  };
  const rest = text.slice(m[0].length);
  const h = /^# (\d{4}) · (.+)\n/.exec(rest);
  if (!h) say(`its title is not on the line after the header, as "# ${n} · Title"`);
  else if (h[1] !== n) say(`its title says ${h[1]}, its name ${n}`);
  if (!STATUSES.includes(fields.status)) say(`status: is one of ${STATUSES.join(', ')} (it says ${JSON.stringify(fields.status ?? '')})`);
  if (!fields.area) say('area: is missing');
  const body = h ? rest.slice(h[0].length) : rest;
  return {
    n,
    file,
    header: m[0],
    title: h?.[2] ?? file,
    status: fields.status,
    area: fields.area,
    changes: list('changes'),
    replaces: list('replaces'),
    body: stripMade(body),
  };
}

// The record's text after its title, without the made line.
function stripMade(body) {
  const re = new RegExp(`^\\n?${escape(MADE_START)}\\n[\\s\\S]*?\\n${escape(MADE_END)}\\n`);
  return body.replace(re, '');
}
function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseAreas(text, problems) {
  const lines = text.split('\n');
  const intro = [];
  const areas = [];
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const h = /^## (.+)$/.exec(lines[i]);
    const id = h && /^<!-- area: ([a-z]+) -->$/.exec(lines[i + 1] ?? '');
    if (h && id) {
      current = { id: id[1], heading: h[1], words: [] };
      areas.push(current);
      i++;
    } else if (h && current) problems.push(`${AREAS}: "## ${h[1]}", after the first area, has no "<!-- area: id -->" on the line after it`);
    else (current ? current.words : intro).push(lines[i]);
  }
  const ids = new Set();
  for (const a of areas) {
    if (ids.has(a.id)) problems.push(`${AREAS}: the area ${a.id} named twice`);
    ids.add(a.id);
  }
  const trim = (l) => l.join('\n').trim();
  return { intro: trim(intro), areas: areas.map((a) => ({ ...a, words: trim(a.words) })) };
}

function load() {
  const problems = [];
  const files = readdirSync(path(DIR)).filter((f) => /^\d{4}-/.test(f)).sort();
  const records = [];
  const byNumber = new Map();
  for (const f of files) {
    if (!NAME.test(f)) {
      problems.push(`${DIR}/${f}: a record's name is its number, a hyphen and its words in lowercase, ending .md`);
      continue;
    }
    const r = parseRecord(f, read(`${DIR}/${f}`), problems);
    if (!r) continue;
    if (byNumber.has(r.n)) problems.push(`${DIR}: two records numbered ${r.n} (${byNumber.get(r.n).file}, ${f}): renumber the newer`);
    byNumber.set(r.n, r);
    records.push(r);
  }
  const areas = existsSync(path(AREAS)) ? parseAreas(read(AREAS), problems) : (problems.push(`${AREAS} is missing`), { intro: '', areas: [] });
  const areaIds = new Set(areas.areas.map((a) => a.id));
  for (const r of records) {
    if (r.area && !areaIds.has(r.area)) problems.push(`${DIR}/${r.file}: area: ${r.area} is not one ${AREAS} names (${[...areaIds].join(', ')})`);
    for (const k of ['changes', 'replaces']) {
      for (const t of r[k]) {
        if (!byNumber.has(t)) problems.push(`${DIR}/${r.file}: ${k}: ${t}, which there is no record of`);
        else if (Number(t) >= Number(r.n)) problems.push(`${DIR}/${r.file}: ${k}: ${t}, which is not an earlier record`);
      }
    }
    const both = r.changes.filter((t) => r.replaces.includes(t));
    if (both.length) problems.push(`${DIR}/${r.file}: ${both.join(', ')} under both changes: and replaces:`);
  }
  // What later records did to each.
  for (const r of records) Object.assign(r, { replacedBy: [], changedBy: [] });
  for (const r of records) {
    for (const t of r.replaces) byNumber.get(t)?.replacedBy.push(r);
    for (const t of r.changes) byNumber.get(t)?.changedBy.push(r);
  }
  return { records, byNumber, areas, problems };
}

// ── Making ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const link = (r) => `[${r.n}](${r.file})`;
const and = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const cell = (s) => s.replace(/\|/g, '\\|');

function madeLine(r) {
  const said = [];
  if (r.replacedBy.length) said.push(`Replaced by ${and(r.replacedBy.map(link))}.`);
  if (r.changedBy.length) said.push(`Changed by ${and(r.changedBy.map(link))}.`);
  return said.length ? `> ${said.join(' ')}` : '';
}

function recordText(r) {
  const line = madeLine(r);
  const made = line ? `\n${MADE_START}\n${line}\n${MADE_END}\n` : '';
  return `${r.header}# ${r.n} · ${r.title}\n${made}${r.body}`;
}

function standing(r) {
  if (r.replacedBy.length) return `replaced by ${r.replacedBy.map(link).join(', ')}`;
  const changed = r.changedBy.length ? `; changed by ${r.changedBy.map(link).join(', ')}` : '';
  return `${r.status}${changed}`;
}

// GitHub's anchor for a heading.
const anchor = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');

function indexText({ records, areas }) {
  const out = [
    '<!-- Made by `node dev/scripts/decisions.mjs --write` from areas.md and each record\'s header: change those, not this. -->',
    '',
    areas.intro,
    '',
  ];
  const inArea = (id) => records.filter((r) => r.area === id);
  out.push('## Areas', '');
  for (const a of areas.areas) {
    const rs = inArea(a.id);
    const replaced = rs.filter((r) => r.replacedBy.length).length;
    out.push(`- [${a.heading}](#${anchor(a.heading)}): ${rs.length} records${replaced ? `, ${replaced} replaced` : ''}`);
  }
  out.push(`- [Open](#open): ${records.filter((r) => OPEN.has(r.status) && !r.replacedBy.length).length} records proposed, decided or in progress`);
  out.push('', 'What the records leave undecided, or put off for later, item by item: [open.md](open.md).', '');
  const table = (rs) => ['| # | Decision | Where it stands |', '|---|---|---|', ...rs.map((r) => `| ${link(r)} | ${cell(r.title)} | ${standing(r)} |`)];
  for (const a of areas.areas) {
    out.push(`## ${a.heading}`, '');
    if (a.words) out.push(a.words, '');
    out.push(...table(inArea(a.id)), '');
  }
  out.push('## Open', '', 'Records proposed, decided or in progress, and not replaced, in every area.', '');
  out.push(...table(records.filter((r) => OPEN.has(r.status) && !r.replacedBy.length)), '');
  return out.join('\n');
}

// ── What the records leave open ──────────────────────────────────────────────────────────────────────────────────────
//
// A record's sections headed *Not decided* (or an older name: *Questions for the owner*, *Left open*, *Open
// questions*) hold what is undecided; *Later* (or *Not yet*, *Not done*, *Not now*, *What is left*) what is put off.
// Each item there (a list item, or a paragraph where the section has no list) is open until its record marks it, at the
// item's end, in italics: *Settled by [NNNN](…)*, *Done in [NNNN](…)*, *Decided against: why*, *Dropped: why*,
// *Known limit* (how it is, asking for no work); or strikes it through. A replaced record's items are not listed: what still matters of them, the record that replaced
// it says.

const UNDECIDED = /not decided|undecided|questions? for the owner|open questions?|left open|^the question$|^open$/i;
const LATER = /not yet|\blater\b|deferred|to come|not now|what is left|what remains|remains? of|not done|^left$/i;
const NOT_OPEN_HEADING = /settled|^decided|built\)|as built|considered|cannot do|still held/i;
const SETTLED = /~~|\*(?:Settled|Done|Decided against|Decided by|Dropped|Answered|Known limit)\b[^*\n]*\*/;

// GitHub's anchors for a record's headings, in order (a repeated one numbered).
function headingAnchors(lines) {
  const seen = new Map();
  return lines.map((l) => {
    const h = /^#{1,6} (.+)$/.exec(l);
    if (!h) return null;
    const base = anchor(h[1].replace(/`/g, ''));
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  });
}

function openItems(r) {
  const lines = `# ${r.n} · ${r.title}\n${r.body}`.split('\n');
  const anchors = headingAnchors(lines);
  const sections = [];
  let current = null;
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*```/.test(l)) inFence = !inFence;
    if (inFence) continue;
    const h = /^(#{2,6}) (.+)$/.exec(l);
    if (h) {
      const words = h[2].replace(/\b\d{4}\b/g, '').replace(/[`*]/g, '').trim();
      const kind = NOT_OPEN_HEADING.test(words) ? null : UNDECIDED.test(words) ? 'undecided' : LATER.test(words) ? 'later' : null;
      current = kind ? { kind, heading: h[2].replace(/[`*]/g, ''), anchor: anchors[i], level: h[1].length, items: [], paragraphs: [] } : null;
      if (current) sections.push(current);
      continue;
    }
    if (!current) continue;
    if (/^(- |\* |\d+\. )/.test(l)) current.items.push([l]);
    else if (l.trim() && current.items.length && (/^\s/.test(l) || lines[i - 1].trim())) current.items.at(-1).push(l);
    else if (l.trim() && !current.items.length) {
      if (lines[i - 1].trim() && current.paragraphs.length) current.paragraphs.at(-1).push(l);
      else current.paragraphs.push([l]);
    }
  }
  return sections
    .map((s) => ({
      ...s,
      items: (s.items.length ? s.items : s.paragraphs)
        .map((ls) => ls.join(' '))
        .filter((t) => !SETTLED.test(t) && !/^(- |\* )?(nothing|none)\b[^.]{0,30}\.?$/i.test(t.trim())),
    }))
    .filter((s) => s.items.length);
}

// An item's first words: its bold lead, or its first sentence, as plain text.
function lead(text) {
  const plain = text
    .replace(/^(- |\* |\d+\. )/, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const bold = /^\*\*(.+?)\*\*([.:]?)\s*/.exec(plain);
  const rest = bold ? plain.slice(bold[0].length) : '';
  const joined = !bold ? plain : bold[2] || !/^[,;(]/.test(rest) ? `${bold[1].replace(/[.:]$/, '')}: ${rest}` : `${bold[1]}${rest.startsWith('(') ? ' ' : ''}${rest}`;
  const said = joined.replace(/\*/g, '').replace(/:\s*$/, '');
  const sentence = /^(.+?[.?!])(\s|$)/.exec(said)?.[1] ?? said;
  return sentence.length > 220 ? `${sentence.slice(0, 217).replace(/\s+\S*$/, '')}…` : sentence;
}

function openText({ records, areas }) {
  const listed = records.filter((r) => !r.replacedBy.length).map((r) => ({ r, sections: openItems(r) })).filter((x) => x.sections.length);
  const count = (kind) => listed.reduce((a, x) => a + x.sections.filter((s) => s.kind === kind).reduce((b, s) => b + s.items.length, 0), 0);
  const out = [
    '<!-- Made by `node dev/scripts/decisions.mjs --write` from the records\' own sections: change those, not this. -->',
    '',
    '# Not decided, and left for later',
    '',
    'What the decision records leave open: questions not yet decided, and work put off, gathered from each record\'s',
    'sections for them (*Not decided* and *Later*, or an older name: *Questions for the owner*, *Not yet*, *Not done*,',
    '*What is left*…). An item leaves this list when its record marks it, at the item\'s end: *Settled by [NNNN](…)*,',
    '*Done in [NNNN](…)*, *Decided against: why*, *Dropped: why* or *Known limit*. A replaced record\'s items are',
    'not listed. See the [index](README.md) for the records themselves.',
    '',
    `${count('undecided')} not decided and ${count('later')} left for later, in ${listed.length} records.`,
    '',
  ];
  const inArea = (id) => listed.filter((x) => x.r.area === id);
  for (const a of areas.areas) {
    const xs = inArea(a.id);
    if (xs.length) out.push(`- [${a.heading}](#${anchor(a.heading)}): ${xs.reduce((n, x) => n + x.sections.reduce((m, s) => m + s.items.length, 0), 0)}`);
  }
  out.push('');
  for (const a of areas.areas) {
    const xs = inArea(a.id);
    if (!xs.length) continue;
    out.push(`## ${a.heading}`, '');
    for (const { r, sections } of xs) {
      out.push(`### ${link(r)} ${r.title}`, '');
      for (const s of sections) {
        out.push(`*${s.kind === 'undecided' ? 'Not decided' : 'Later'}* ([${s.heading}](${r.file}#${s.anchor})):`, '');
        for (const t of s.items) out.push(`- ${lead(t)}`);
        out.push('');
      }
    }
  }
  return out.join('\n');
}

function made(state) {
  const files = new Map();
  files.set(INDEX, indexText(state));
  files.set(OPEN_INDEX, openText(state));
  for (const r of state.records) files.set(`${DIR}/${r.file}`, recordText(r));
  return files;
}

function stale(state) {
  return [...made(state)].filter(([f, text]) => !existsSync(path(f)) || read(f) !== text);
}

// ── Renumbering, after main is merged in ─────────────────────────────────────────────────────────────────────────────

const TEXT_SKIP = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|Cargo\.lock)$|\.(png|jpe?g|gif|webp|ico|icns|pdf|zip|br|gz|woff2?|ttf|otf|wasm|node|dylib|so|dll|exe)$/i;
const COMMENT = /^\s*(\/\/|\/\*|\*|#|<!--|--|;)|\s\/\/\s|\/\*|<!--|\bdecisions\//;

function renumber(main) {
  const dups = new Map();
  for (const f of readdirSync(path(DIR)).filter((x) => NAME.test(x))) {
    const n = f.slice(0, 4);
    dups.set(n, [...(dups.get(n) ?? []), f]);
  }
  const onMain = new Set(git('ls-tree', '--name-only', `${main}:${DIR}`).split('\n').filter(Boolean));
  let next = Math.max(...[...dups.keys()].map(Number)) + 1;
  const moves = [];
  for (const [n, fs] of dups) {
    if (fs.length < 2) continue;
    for (const f of fs.filter((x) => !onMain.has(x))) {
      const to = String(next++).padStart(4, '0');
      moves.push({ from: n, to, file: f, toFile: `${to}${f.slice(4)}` });
    }
  }
  if (!moves.length) return { moves, left: [] };

  for (const m of moves) git('mv', `${DIR}/${m.file}`, `${DIR}/${m.toFile}`);
  // The lines this branch added, by file, as the branch has them now (after the moves).
  const diff = git('diff', '-U0', '--no-color', '--no-renames', main, '--');
  const added = new Map();
  let file = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) file = line === '+++ /dev/null' ? null : line.slice(6);
    else if (file && line.startsWith('+')) added.set(file, (added.get(file) ?? new Set()).add(line.slice(1)));
  }
  const left = [];
  for (const [f, lines] of added) {
    if (TEXT_SKIP.test(f) || !existsSync(path(f))) continue;
    const text = read(f);
    if (text.includes('\0')) continue;
    const md = extname(f) === '.md';
    let changed = false;
    const out = text.split('\n').map((line, i) => {
      if (!lines.has(line)) return line;
      let l = line;
      for (const m of moves) {
        const re = new RegExp(`\\b${m.from}\\b`, 'g');
        if (!re.test(l)) continue;
        if (md || COMMENT.test(l)) l = l.replace(re, m.to);
        else left.push(`${f}:${i + 1}: ${l.trim().slice(0, 160)}`);
      }
      changed ||= l !== line;
      return l;
    });
    if (changed) writeFileSync(path(f), out.join('\n'));
  }
  return { moves, left };
}

// ── Main ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

// ── Merging a record ─────────────────────────────────────────────────────────────────────────────────────────────────

/** What a side did to a set, against its base, applied to both: what either added, less what either took out. */
function setMerge(base, ours, theirs) {
  const out = new Map([...ours, ...theirs]);
  for (const k of base.keys()) if (!ours.has(k) || !theirs.has(k)) out.delete(k);
  return [...out.keys()].sort().map((k) => out.get(k));
}
const LIST = /^(changes|replaces):\s*\[([^\]]*)\]\s*$/;
const listOf = (line) => new Map((LIST.exec(line)?.[2].match(/\d{4}/g) ?? []).map((n) => [n, n]));
/** The made line's links, as `Replaced by` and `Changed by` give them: number → link. */
function madeOf(line) {
  const at = line.indexOf('Changed by ');
  const links = (s) => new Map([...s.matchAll(/\[(\d{4})\]\([^)]*\)/g)].map((m) => [m[1], m[0]]));
  return { replaced: links(at < 0 ? line : line.slice(0, at)), changed: links(at < 0 ? '' : line.slice(at)) };
}

/** One conflict's resolution, where it is one of the shapes that can be told (0889), or null. */
function resolveHunk(b, o, t, before) {
  if (b.length !== o.length || b.length !== t.length || !b.length) return null;
  if (b.length > 1) {
    // Lines that stand line for line: each left alone by one side, or only added to at its end by both.
    const lines = b.map((l, i) => (o[i] === l ? t[i] : t[i] === l || t[i] === o[i] ? o[i] : appended(l, o[i], t[i])));
    return lines.includes(null) ? null : lines.join('\n');
  }
  const [base, ours, theirs] = [b[0], o[0], t[0]];
  // A header's list of records, both sides naming more: the union, in number order.
  const key = LIST.exec(base)?.[1];
  if (key && LIST.exec(ours)?.[1] === key && LIST.exec(theirs)?.[1] === key) {
    return `${key}: [${setMerge(listOf(base), listOf(ours), listOf(theirs)).join(', ')}]`;
  }
  // The made line under the title: the later records both sides name, as madeLine says them (--tidy makes it again).
  if (before === MADE_START && [base, ours, theirs].every((l) => l.startsWith('> '))) {
    const [mb, mo, mt] = [base, ours, theirs].map(madeOf);
    const replaced = setMerge(mb.replaced, mo.replaced, mt.replaced);
    const changed = setMerge(mb.changed, mo.changed, mt.changed);
    const said = [];
    if (replaced.length) said.push(`Replaced by ${and(replaced)}.`);
    if (changed.length) said.push(`Changed by ${and(changed)}.`);
    return said.length ? `> ${said.join(' ')}` : null;
  }
  // One line both sides only added to the end of (a step marked built by each): what each added, in turn.
  return appended(base, ours, theirs);
}
/** A line both sides only added to the end of: the base, and what each added, in turn; else null. */
function appended(base, ours, theirs) {
  if (!ours.startsWith(base) || !theirs.startsWith(base) || ours === base || theirs === base) return null;
  if (ours === theirs) return ours;
  const mine = ours.slice(base.length);
  const yours = theirs.slice(base.length);
  return base + mine + (/\s$/.test(mine) || /^\s/.test(yours) ? '' : ' ') + yours;
}

/**
 * The merge driver for a record (`.gitattributes`: merge=decisions; 0889): git's own merge of the three, and then the
 * conflicts of two shapes resolved: a header list or the made line both sides added records to, and one line both sides
 * added to the end of. Any other is left as git leaves it, markers and all, for whoever merges.
 */
function mergeRecord(base, ours, theirs, size) {
  const r = spawnSync('git', ['merge-file', '-p', '--zdiff3', `--marker-size=${size}`, '-L', 'ours', '-L', 'base', '-L', 'theirs', ours, base, theirs], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (r.status === null || r.status < 0 || r.status > 127 || r.error) {
    throw new Error(`git merge-file failed: ${r.error?.message ?? r.stderr}`);
  }
  if (r.status === 0) return { text: r.stdout, left: 0 };
  const [lt, bar, eq, gt] = ['<', '|', '=', '>'].map((c) => c.repeat(size));
  const lines = r.stdout.split('\n');
  const out = [];
  let left = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith(`${lt} `) && lines[i] !== lt) {
      out.push(lines[i]);
      continue;
    }
    const part = { o: [], b: [], t: [] };
    let at = 'o';
    let j = i + 1;
    for (; j < lines.length && !(lines[j].startsWith(`${gt} `) || lines[j] === gt); j++) {
      if (lines[j].startsWith(`${bar} `) || lines[j] === bar) at = 'b';
      else if (lines[j] === eq) at = 't';
      else part[at].push(lines[j]);
    }
    const done = j < lines.length ? resolveHunk(part.b, part.o, part.t, out.at(-1)) : null;
    if (done === null) {
      out.push(...lines.slice(i, j + 1));
      left++;
    } else out.push(done);
    i = j;
  }
  return { text: out.join('\n'), left };
}

const [mode, arg] = process.argv.slice(2);
if (mode === '--check') {
  const state = load();
  const wrong = state.problems.length ? [] : stale(state).map(([f]) => f);
  for (const p of state.problems) console.error(p);
  if (wrong.length) console.error(`not as made: ${wrong.slice(0, 10).join(', ')}${wrong.length > 10 ? ` and ${wrong.length - 10} more` : ''}`);
  process.exit(state.problems.length || wrong.length ? 1 : 0);
} else if (mode === '--write') {
  const state = load();
  if (state.problems.length) {
    for (const p of state.problems) console.error(p);
    process.exit(1);
  }
  const wrong = stale(state);
  for (const [f, text] of wrong) writeFileSync(path(f), text);
  console.log(wrong.length ? `made ${wrong.length} file${wrong.length > 1 ? 's' : ''}: ${wrong.map(([f]) => f).slice(0, 10).join(', ')}` : 'all as made');
} else if (mode === '--tidy' && arg) {
  const { moves, left } = renumber(arg);
  const said = moves.map((m) => `${m.from} → ${m.to} (${m.toFile})`).join(', ');
  if (left.length) {
    // The index and the records' lines made again even so, from the records as renumbered: what is left for whoever
    // merges to commit is then as made (lint passes), not README.md's and open.md's union of both sides' lines.
    const state = load();
    if (!state.problems.length) for (const [f, text] of stale(state)) writeFileSync(path(f), text);
    console.error(`decisions: main has its own record ${moves.map((m) => m.from).join(', ')}, so this branch's is renumbered: ${said}.`);
    console.error('These lines the branch added still say the old number and were left as they are:');
    for (const l of left) console.error(`  ${l}`);
    console.error('Change those that mean the record, commit everything, and run merge-to-main again.');
    process.exit(1);
  }
  const state = load();
  if (state.problems.length) {
    for (const p of state.problems) console.error(p);
    console.error('decisions: the records have problems --tidy cannot mend: mend them, commit, and run merge-to-main again.');
    process.exit(1);
  }
  const wrong = stale(state);
  for (const [f, text] of wrong) writeFileSync(path(f), text);
  if (!moves.length && !wrong.length) process.exit(0);
  git('add', '-A', '--', DIR, ...new Set(git('diff', '--name-only').split('\n').filter(Boolean)));
  const msg = moves.length
    ? `Decision records renumbered after merging main (main had the number): ${said}`
    : 'Decision records: the index and their lines made again after merging main';
  git('commit', '-q', '-m', msg);
  console.log(`decisions: ${msg}`);
} else if (mode === '--merge' && process.argv.length >= 6) {
  const [base, ours, theirs, size = '7'] = process.argv.slice(3);
  const { text, left } = mergeRecord(base, ours, theirs, Number(size) || 7);
  writeFileSync(ours, text);
  if (left) console.error(`decisions: ${left} conflict${left > 1 ? 's' : ''} left in the record, for whoever merges`);
  process.exit(left ? 1 : 0);
} else {
  console.error('usage: node dev/scripts/decisions.mjs --check | --write | --tidy <main> | --merge <base> <ours> <theirs> [<marker size>]');
  process.exit(2);
}
