// Import (docs/decisions/0116-importing.md): a Word document (or OpenDocument,
// RTF, EPUB, HTML) or a Scrivener project made into a folder of the
// workspace. Its host half takes the files the page sends (staged here, in
// memory, for one import: at most 1 GiB, forgotten after half an hour unused),
// converts their texts into Markdown (the host's convert: pandoc, in the host,
// no Podman), plans the folder (word.ts, scrivener.ts, plan.ts) and adds it,
// all at once (the host's create: new files only, nothing overwritten).
// Other components bring kinds of their own (0194): what they contribute to
// PLANS plans the folder from what their page half said to send.
//
//   its routes   POST upload, run, cancel (./routes.ts)
import { defineHost, route, routeError, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { PLANS } from './contract.js';
import { CANCEL, RUN, UPLOAD } from './routes.js';
import { writePlan, type PlannedFolder } from './plan.js';
import { planScrivener, projectFile, readProject, type ScrivenerField } from './scrivener.js';
import { planWord, type Split } from './word.js';

export { planWord, splitHeader, headingsUp, plainTitle } from './word.js';
export { readProject, readNotes, readProjectNotes, anchorNotes, projectFile, itemFiles, planScrivener } from './scrivener.js';
export { writePlan, documentText } from './plan.js';
export { PLANS, SOURCES } from './contract.js';

/** The most one import may send, and how long it is kept unused. */
const MAX_BYTES = 1024 * 1024 * 1024;
const IDLE_MS = 30 * 60_000;
/** What can be imported as one file. */
export const WORD_KINDS = ['.docx', '.odt', '.rtf', '.epub', '.html', '.htm'];

interface Staged {
  files: Map<string, Uint8Array>;
  bytes: number;
  touched: number;
}

/** A path within what was sent: relative, '/'-separated, no way up. */
const cleanPath = (v: string): string => {
  const p = v.replace(/\\/g, '/').replace(/^\/+/, '');
  if (p.split('/').some((part) => !part || part === '.' || part === '..')) throw routeError('bad-request', `Not a place a file can be: ${v}`);
  return p;
};

/** The names directly in a folder ('' the top), as the workspace's files say. */
function namesIn(all: string[], folder: string): string[] {
  const prefix = folder ? `${folder}/` : '';
  return [...new Set(all.filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length).split('/')[0]!))];
}

export const importFeature = defineHost({
  id: 'import',
  workspace(ctx: WorkspaceContext) {
    const staged = new Map<string, Staged>();
    const sweep = () => {
      const now = Date.now();
      for (const [id, s] of staged) if (now - s.touched > IDLE_MS) staged.delete(id);
    };
    const sessionOf = (v: string, make: boolean): Staged => {
      sweep();
      let s = staged.get(v);
      if (!s && make) staged.set(v, (s = { files: new Map(), bytes: 0, touched: Date.now() }));
      if (!s) throw routeError('not-found', 'The import timed out. Choose the file again.');
      s.touched = Date.now();
      return s;
    };

    const routes = [
      route(UPLOAD, async ({ query, body: part }) => {
        const s = sessionOf(query.session, true);
        const path = cleanPath(query.path);
        const had = s.files.get(path) ?? new Uint8Array(0);
        if (query.start !== had.length) throw routeError('conflict', `${path}: expected the part from ${had.length}`);
        if (s.bytes + part.length > MAX_BYTES) throw routeError('too-large', 'That is more than 1 GB, the most one import may send.');
        const joined = new Uint8Array(had.length + part.length);
        joined.set(had);
        joined.set(part, had.length);
        s.files.set(path, joined);
        s.bytes += part.length;
        return { path, size: joined.length };
      }),
      route(CANCEL, async ({ body }) => {
        if (body.session) staged.delete(body.session);
      }),
      route(RUN, async ({ body, person }) => {
        const s = sessionOf(body.session, false);
        const into = (body.into ?? '').replace(/^\/+|\/+$/g, '');
        const all = await ctx.list();
        if (into && !all.some((p) => p.startsWith(`${into}/`))) throw routeError('not-found', `No folder ${into}`);
        const name = body.name?.trim() ? body.name.trim().slice(0, 200) : 'Imported';
        let folder: PlannedFolder;
        let left: string[] = [];
        let fields: ScrivenerField[] = [];
        if (body.kind === 'word') {
          const [file, bytes] = [...s.files][0] ?? [];
          if (!file || !bytes) throw routeError('bad-request', 'Nothing was sent to import.');
          const ext = file.slice(file.lastIndexOf('.')).toLowerCase();
          if (!WORD_KINDS.includes(ext)) throw routeError('bad-request', `${file} can’t be imported. Use Word, OpenDocument, RTF, EPUB or HTML.`);
          const r = await ctx.convert(file, bytes, { comments: true });
          if (!r.ok) throw routeError('unprocessable', r.message);
          const split: Split = body.split ?? 'chapters';
          const source = ext === '.odt' ? 'LibreOffice' : 'Word';
          folder = planWord(r.markdown, name, split, r.media, (r.comments ?? []).map((c) => ({ ...c, source })));
        } else if (body.kind === 'scrivener') {
          const file = projectFile([...s.files.keys()], name);
          if (!file) throw routeError('bad-request', 'This is not a Scrivener project: it has no .scrivx file.');
          let project;
          try {
            project = readProject(new TextDecoder().decode(s.files.get(file)));
          } catch (e) {
            throw routeError('unprocessable', `${file} could not be read: ${(e as Error).message}`);
          }
          const plan = await planScrivener(project, name, s.files, (n, b) => ctx.convert(n, b), {
            snapshots: body.snapshots ?? false,
            // Whether a folder's text is shown as the folder's here (0147): its component on.
            folderTexts: ctx.folderText('', ['index.md']) !== null,
          });
          folder = plan.folder;
          left = plan.left;
          fields = project.fields;
        } else {
          // Another component's kind (0194): its host half's planner, by the component's id.
          const planner = ctx.contributions(PLANS).find((c) => c.from === body.source)?.value;
          if (!planner) throw routeError('conflict', `${body.source ?? 'That component'} is off. Turn it on to import this.`);
          const plan = await planner.plan({ files: s.files, name, answers: body.answers, locale: body.locale, convert: (n, b) => ctx.convert(n, b) });
          // A planner that throws is said to have answered nothing (0146): it is logged with its component.
          if (!plan) throw routeError('unprocessable', `${body.source} could not read what was sent.`);
          // What it asks first (0957): the files kept, for the answers.
          if (!plan.ok && plan.ask) return { ask: plan.ask };
          if (!plan.ok) throw routeError('unprocessable', plan.message);
          folder = plan.folder;
          left = [...plan.left];
        }
        const me = ctx.me();
        const written = writePlan(folder, into, namesIn(all, into), me ? { id: me, name: person?.name || 'You' } : null);
        const { skipped } = await ctx.create(written.files, { message: `Import ${name} into ${into ? `${into}/` : 'the top level'}`, by: person });
        staged.delete(body.session);
        for (const k of skipped) left.push(`${k.path}: ${k.why}`);
        if (written.commentsLeft) left.push(`${written.commentsLeft} ${written.commentsLeft === 1 ? 'comment' : 'comments'} (set your name in Settings to import comments)`);
        return {
          folder: written.root,
          first: written.first,
          documents: written.documents,
          folders: written.folders,
          images: written.images - skipped.length,
          others: written.others,
          comments: written.comments,
          left,
          fields,
        };
      }),
    ];
    return { routes, close: () => staged.clear() };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default importFeature;
