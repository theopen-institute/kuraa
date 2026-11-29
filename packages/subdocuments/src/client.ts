// Documents in documents' client half (0147): a folder's own text for every view
// (the core asks `folderText`); New document inside a document, and a document
// dropped onto another (the tree's `files.rows`, 0146), putting documents in it;
// Add text to a folder; Split at cursor, and Merge with next document.
//
// Its contribution to the tree's rows is declared once, with the feature; what
// it does needs this component's own context, which it keeps while it is in use
// (`activate`): a contribution reaches its component that way.
import { contribute, defineClientFeature, type FeatureClientContext, type FeatureMenuEntry } from '@kuraa/feature-kit/client';
import type { DocumentType } from '@kuraa/kernel';
import type { EditorView } from 'prosemirror-view';
import { ROWS } from '@kuraa/files/contract';
import { folderTextName, isFolderText, nestedPlace, orderAfterNesting } from './contract.js';
import { bodyBlocks, cutNow, footnoteLabels, planSplit, relabelled } from './split.js';
import { S } from './strings.js';

const SPLIT_KEYS = 'Mod-Alt-Shift-k';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** This component's context while it is in use, for its contribution to the tree (above). */
let active: FeatureClientContext | null = null;
/** The folders with text of their own, as its host half last said. */
let withText = new Set<string>();

async function load(ctx: FeatureClientContext): Promise<void> {
  try {
    const r = (await ctx.request('GET', 'texts')) as { folders?: string[] };
    withText = new Set(r.folders ?? []);
  } catch {
    // Said nothing: the menus offer what they would for folders without text.
  }
}

const warn = (ctx: FeatureClientContext, e: unknown) => ctx.notify(ctx.explain(e).text, 'warn');

/**
 * Documents put in a document: it becomes a folder named as it is, its text
 * that folder's index (`scene.md` → `scene/index.md`), in its place in its
 * folder's order. A folder's text already is one. The folder's path.
 */
async function nest(ctx: FeatureClientContext, path: string): Promise<string> {
  const { folder, text } = nestedPlace(path);
  if (text === path) return folder;
  if (withText.has(folder)) throw new Error(S.folderHasText(folder));
  const dir = folderOf(path);
  const order = ctx.order?.(dir) ?? null;
  await ctx.moveFile(path, text);
  if (order) await ctx.place?.(folder, dir, orderAfterNesting(order, nameOf(path), nameOf(folder)));
  withText.add(folder);
  return folder;
}

/** New document inside a document: it has documents in it, and a new one is made there. */
async function newInside(ctx: FeatureClientContext, path: string): Promise<void> {
  try {
    const folder = await nest(ctx, path);
    await ctx.newFile?.(folder);
  } catch (e) {
    warn(ctx, e);
  }
}

/** A folder given a text of its own, titled by its name, and opened. */
async function addText(ctx: FeatureClientContext, folder: string): Promise<void> {
  try {
    const r = (await ctx.request('POST', 'text', { folder })) as { path: string };
    withText.add(folder);
    ctx.filesChanged?.();
    ctx.openFile(r.path);
  } catch (e) {
    warn(ctx, e);
  }
}

/** Whether a file is a document with a title, and not a folder's own text (which the tree shows as its folder). */
const isDocument = (ctx: FeatureClientContext, path: string) => !!ctx.typeOf(path)?.title && !isFolderText(path);

/**
 * Split at cursor: what follows the cursor (or the selection's start) goes
 * into a new document right after this one, titled by the selection, the
 * heading it begins with, or what is asked; with this one's label, status and
 * keywords. The new document is made first: only then is the text taken from
 * this one, in one change (⌘Z puts it back; the new document stays).
 */
async function split(ctx: FeatureClientContext, path: string, type: DocumentType, view: EditorView): Promise<void> {
  const { from, to } = view.state.selection;
  const planned = view.state.doc;
  const plan = planSplit(planned, from, to);
  if (plan === 'start' || plan === 'empty') {
    ctx.notify(plan === 'start' ? S.splitStart : S.splitEmpty, 'warn');
    return;
  }
  const title = plan.title ?? (await ctx.ui.askText(S.splitTitleAsk, '', S.splitOk))?.replace(/\s+/g, ' ').trim();
  if (!title || !type.title) return;
  // Its label, status and keywords go with it (it is part of the same work); not its synopsis, which was the whole's.
  const fields = type.header?.read(type.serialize(planned)) ?? {};
  const kept = Object.fromEntries(['label', 'status', 'keywords'].filter((k) => fields[k] !== undefined && fields[k] !== null && fields[k] !== '').map((k) => [k, fields[k]]));
  let text = type.title.write(type.serialize(plan.tail), title);
  if (type.header && Object.keys(kept).length) text = type.header.write(text, kept);
  let made: { path: string; names: string[] };
  try {
    made = (await ctx.request('POST', 'split', { path, title, text })) as unknown as typeof made;
  } catch (e) {
    ctx.notify(S.splitNotSaved(ctx.explain(e).text), 'warn');
    return;
  }
  // Made: now the text goes from this one, as it is now. Where someone changed the text that went meanwhile, nothing is
  // taken (it would be the wrong text): the person is told, and takes it out themselves.
  const doc = view.state.doc;
  const cut = cutNow(planned, plan, doc);
  if (cut) {
    const tr = view.state.tr.delete(cut.at, doc.content.size);
    for (const r of [...cut.drop].sort((a, b) => b.from - a.from)) tr.delete(r.from, r.to);
    if (plan.keep.length) tr.insert(tr.doc.content.size, plan.keep);
    view.dispatch(tr.scrollIntoView());
  }
  const folder = folderOf(path);
  await ctx.place?.(made.path, folder, made.names);
  ctx.filesChanged?.();
  ctx.notify(cut ? S.splitDone(title) : S.splitChanged(title), cut ? 'info' : 'warn');
}

/**
 * Merge with next document: the document after this one in its folder added at
 * its end, under its title as a heading (unless it begins with it), its
 * footnotes relabelled where this one has the same; then it is deleted (its
 * history stays). Asked first.
 */
async function mergeNext(ctx: FeatureClientContext, path: string, type: DocumentType, view: EditorView): Promise<void> {
  try {
    const { next } = (await ctx.request('GET', `neighbours?path=${encodeURIComponent(path)}`)) as { next: { path: string; title: string } | null };
    if (!next) {
      ctx.notify(S.mergeNothing, 'warn');
      return;
    }
    if (!(await ctx.ui.askConfirm(S.mergeAsk(next.title), S.mergeOk))) return;
    const { text } = (await ctx.request('GET', `text?path=${encodeURIComponent(next.path)}`)) as { text: string };
    const blocks = relabelled(bodyBlocks(type.parse(text).doc), footnoteLabels(view.state.doc));
    const schema = view.state.schema;
    const first = blocks[0];
    const heading = first?.type.name === 'heading' && first.textContent.trim() === next.title ? [] : [schema.nodes.heading!.create({ level: 1 }, schema.text(next.title))];
    // Deleted first: if it cannot be, nothing is added here.
    if (!ctx.deleteFile) throw new Error('Documents cannot be deleted from here.');
    await ctx.deleteFile(next.path);
    const tr = view.state.tr.insert(view.state.doc.content.size, [...heading, ...blocks]);
    view.dispatch(tr.scrollIntoView());
    ctx.notify(S.mergeDone(next.title));
  } catch (e) {
    warn(ctx, e);
  }
}

export const subdocumentsClient = defineClientFeature({
  id: 'subdocuments',
  helpGroup: S.helpGroup,
  // A folder's own text (0147), for every view through the core.
  folderText: (_folder, names) => folderTextName(names),
  activate(ctx) {
    active = ctx;
    void load(ctx);
    const stop = ctx.onMessage(() => void load(ctx));
    return () => {
      stop();
      if (active === ctx) active = null;
      withText = new Set();
    };
  },
  // A document dropped onto another in the file tree (0146): the one dropped onto gets documents in it.
  contributes: [contribute(ROWS, {
    canDrop: (dragged, onto) => !!active && dragged !== onto && !onto.startsWith(`${dragged}/`) && isDocument(active, onto) && nestedPlace(onto).folder !== folderOf(dragged),
    drop: async (dragged, onto) => {
      const ctx = active;
      if (!ctx) return false;
      try {
        const folder = await nest(ctx, onto);
        await ctx.moveFile(dragged, `${folder}/${nameOf(dragged)}`);
        ctx.notify(S.nested(nameOf(onto)));
      } catch (e) {
        warn(ctx, e);
      }
      return true;
    },
  })],
  fileMenu(path, ctx): FeatureMenuEntry[] {
    if (path.endsWith('/')) {
      const folder = path.replace(/\/+$/, '');
      if (!folder) return [];
      return withText.has(folder)
        ? [{ label: S.showFolder, testid: 'context:show-folder', run: () => void ctx.showFolder?.(folder) }]
        : [{ label: S.addText, testid: 'context:add-text', run: () => void addText(ctx, folder) }];
    }
    return isDocument(ctx, path) ? [{ label: S.newInside, testid: 'context:new-inside', run: () => void newInside(ctx, path) }] : [];
  },
  commands: [{ id: 'split', label: S.split, keys: SPLIT_KEYS, about: 'editor', help: S.splitHelp }],
  editor: (ctx) => ({
    commands: {
      split: (view) => {
        if (ctx.readOnly || !ctx.type.title) return false;
        void split(ctx, ctx.path, ctx.type, view);
        return true;
      },
    },
  }),
  documentMenu: (ctx) => {
    const view = ctx.view();
    if (!view || ctx.source || !ctx.type.title) return [];
    return [
      { command: 'split', testid: 'menu-split' },
      { label: S.merge, testid: 'menu-merge', run: () => void mergeNext(ctx, ctx.path, ctx.type, view) },
      ...(isFolderText(ctx.path) ? [] : [{ label: S.newInside, testid: 'menu-new-inside', run: () => void newInside(ctx, ctx.path) }]),
    ];
  },
});
