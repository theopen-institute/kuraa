// Documents in documents' page part (0147): a folder's own text for every view
// (the core asks `folderText`); New document inside a document, and a document
// dropped onto another (the tree's `files.rows`, 0146), putting documents in it;
// Add text to a folder; Split at cursor (its keys), Merge with next, and
// several chosen together merged (1112).
// Where they are offered (0192): what changes documents as things in the tree, on
// a document's or folder's menu in the tree; a split, at the cursor, by its keys;
// none of them in the document's ⋯ menu, which is about the document as a whole.
//
// Its parts are contributions (0417 §3): its group, commands and a file's menu to `shell.menus`, a folder's text to
// `shell.folder-text`, what it does in each live document to `editor.plugins`, and the tree's rows and the Text view's
// seams to their points, each closing over its context.
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's, the tree's and the Text view's contracts,
// ProseMirror) and its own files, and draws nothing of its own, so it brings no styles. dev/tools/component-test/test/
// sealed.test.ts builds and checks it as a component from elsewhere. It reads a document by its type's meaning (its
// notes, headings and header's block: `semantics`, `header`, in split.ts), never Pandoc's node names, and works in
// ProseMirror's view, which its plugin is given (`editor.plugins`): a split and a merge are changes made there.
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { contribute, definePage, SHELL_FOLDER_TEXT, SHELL_MENUS_2, type FeatureMenuEntry, type PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { UNDO_WITH, type UndoneWith } from '@kuraa-writer/prosemirror-kit';
import type { Node } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ROWS } from '@kuraa-writer/files/contract';
import { SEAMS } from '@kuraa-writer/onetext/contract';
import { folderTextName, isFolderText, nestedPlace, orderAfterNesting } from './contract.js';
import { BRING, GIVE_TEXT, NEIGHBOURS, SPLIT, TEXTS } from './routes.js';
import { bodyBlocks, cutNow, footnoteLabels, planSplit, relabelled } from './split.js';
import { S } from './strings.js';

const SPLIT_KEYS = 'Mod-Alt-Shift-k';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** The live documents' editors, by path (0192: a merge asked for from the tree is made in the document's own). */
const views = new Map<string, EditorView>();

/** A document's live editor: the one there is, else the document opened and its editor waited for (a few seconds). */
async function viewOf(ctx: PageContext, path: string): Promise<EditorView | null> {
  if (views.has(path)) return views.get(path)!;
  ctx.files.open(path);
  for (let i = 0; i < 50 && !views.has(path); i++) await new Promise((r) => setTimeout(r, 100));
  return views.get(path) ?? null;
}
/** The folders with text of their own, as its host half last said. */
let withText = new Set<string>();

async function load(ctx: PageContext): Promise<void> {
  try {
    withText = new Set((await ctx.route(TEXTS)).folders);
  } catch {
    // Said nothing: the menus offer what they would for folders without text.
  }
}

const warn = (ctx: PageContext, e: unknown) => ctx.notify(ctx.explain(e).text, 'warn');

/**
 * Documents put in a document: it becomes a folder named as it is, its text
 * that folder's index (`scene.md` → `scene/index.md`), in its place in its
 * folder's order. A folder's text already is one. The folder's path.
 */
async function nest(ctx: PageContext, path: string): Promise<string> {
  const { folder, text } = nestedPlace(path);
  if (text === path) return folder;
  if (withText.has(folder)) throw new Error(S.folderHasText(folder));
  const dir = folderOf(path);
  const order = ctx.files.order(dir);
  await ctx.files.move(path, text);
  if (order) await ctx.files.place(folder, dir, orderAfterNesting(order, nameOf(path), nameOf(folder)));
  withText.add(folder);
  return folder;
}

/** New document inside a document: it has documents in it, and a new one is made there. */
async function newInside(ctx: PageContext, path: string): Promise<void> {
  try {
    const folder = await nest(ctx, path);
    await ctx.files.create(folder);
  } catch (e) {
    warn(ctx, e);
  }
}

/** A folder given a text of its own, titled by its name, and opened. */
async function addText(ctx: PageContext, folder: string): Promise<void> {
  try {
    const r = await ctx.route(GIVE_TEXT, { body: { folder } });
    withText.add(folder);
    ctx.files.changed();
    ctx.files.open(r.path);
  } catch (e) {
    warn(ctx, e);
  }
}

/** Whether a file is a document with a title, and not a folder's own text (which the tree shows as its folder). */
const isDocument = (ctx: PageContext, path: string) => !!ctx.files.typeOf(path)?.header?.title && !isFolderText(path);

/**
 * Split at cursor: what follows the cursor (or the selection's start) goes
 * into a new document right after this one, titled by the selection, the
 * heading it begins with, or what is asked; with this one's label, status and
 * keywords. The new document is made first: only then is the text taken from
 * this one, in one change (⌘Z puts it back; the new document stays).
 */
async function split(ctx: PageContext, path: string, type: DocumentType, view: EditorView): Promise<void> {
  const { from, to } = view.state.selection;
  const planned = view.state.doc;
  const plan = planSplit(planned, type, from, to);
  if (plan === 'start' || plan === 'empty') {
    ctx.notify(plan === 'start' ? S.splitStart : S.splitEmpty, 'warn');
    return;
  }
  const title = plan.title ?? (await ctx.window.ask(S.splitTitleAsk, '', S.splitOk))?.replace(/\s+/g, ' ').trim();
  const titled = type.header?.title;
  if (!title || !titled) return;
  // Its label, status and keywords go with it (it is part of the same work); not its synopsis, which was the whole's.
  const fields = type.header?.read(type.serialize(planned)) ?? {};
  const kept = Object.fromEntries(['label', 'status', 'keywords'].filter((k) => fields[k] !== undefined && fields[k] !== null && fields[k] !== '').map((k) => [k, fields[k]]));
  let text = titled.write(type.serialize(plan.tail), title);
  if (type.header && Object.keys(kept).length) text = type.header.write(text, kept);
  let made: { path: string; names: string[] };
  try {
    made = await ctx.route(SPLIT, { body: { path, title, text } });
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
  await ctx.files.place(made.path, folder, made.names);
  ctx.files.changed();
  ctx.notify(cut ? S.splitDone(title) : S.splitChanged(title), cut ? 'info' : 'warn');
}

/**
 * Files deleted with an edit: put back as the edit is undone, deleted again as it is done again, each after the last.
 * All of them, or none: where one cannot be, those before it are put back.
 */
async function deletedWith(ctx: PageContext, paths: readonly string[]): Promise<UndoneWith> {
  const back: (() => Promise<void>)[] = [];
  const putBack = async () => {
    // The last first, as each went from its folder's order after those before it.
    for (let b = back.pop(); b; b = back.pop()) await b();
  };
  const away = async () => {
    try {
      for (const path of paths) {
        const b = await ctx.files.delete(path);
        if (b) back.push(b);
      }
    } catch (e) {
      await putBack();
      throw e;
    }
  };
  await away();
  let last = Promise.resolve();
  const then = (what: () => Promise<void>) => {
    last = last.then(what).catch((e: unknown) => warn(ctx, e));
  };
  return { undo: () => then(putBack), redo: () => then(away) };
}

interface Titled {
  path: string;
  title: string;
}

/**
 * Documents added at the end of this one, in their order: each under its title as a heading (unless it begins with it),
 * its footnotes relabelled where this one, or one before it, has the same, copies of its pictures beside this one
 * (1112); then deleted (their history stays). One Undo there takes the text out and puts them back (1109).
 */
async function mergeInto(ctx: PageContext, path: string, type: DocumentType, view: EditorView, nexts: readonly Titled[]): Promise<void> {
  const parsed: { title: string; blocks: Node[] }[] = [];
  for (const next of nexts) {
    const { text } = await ctx.route(BRING, { body: { path: next.path, into: path } });
    parsed.push({ title: next.title, blocks: bodyBlocks(type.parse(text).doc, type) });
  }
  // Deleted first: if they cannot be, nothing is added here.
  const deleted = await deletedWith(ctx, nexts.map((n) => n.path));
  const tr = view.state.tr.setMeta(UNDO_WITH, deleted);
  for (const { title, blocks } of parsed) {
    const first = blocks[0];
    // Under its title as a heading, as its type makes one (0428 §3); none where it has none, or begins with it.
    const begins = !!first && (type.semantics?.heading?.(first) ?? null) !== null && first.textContent.trim() === title;
    const heading = begins ? null : type.semantics?.make?.heading?.(1, title);
    tr.insert(tr.doc.content.size, [...(heading ? [heading] : []), ...relabelled(blocks, footnoteLabels(tr.doc, type), type)]);
  }
  view.dispatch(tr.scrollIntoView());
  // Undo is the text's: the cursor there, not where the menu or the seam was.
  view.focus();
}

/**
 * Merge with next: the document after this one in its folder added at its end (`mergeInto`), or, where a folder is after
 * it, every document in that (1155). Asked first.
 */
async function mergeNext(ctx: PageContext, path: string, type: DocumentType, view: EditorView, expected?: string): Promise<void> {
  try {
    const { next } = await ctx.route(NEIGHBOURS, { query: { path } });
    if (!next) {
      ctx.notify(S.mergeNothing, 'warn');
      return;
    }
    // Joined at a seam (0192): only the one that is next to it in its folder, as the seam showed it.
    if (expected && next.path !== expected) {
      ctx.notify(S.joinNotNext, 'warn');
      return;
    }
    const { title, documents } = next;
    const folder = documents[0]?.path !== next.path;
    if (!(await ctx.window.confirm(folder ? S.mergeFolderAsk(documents.length, title) : S.mergeAsk(title), S.mergeOk))) return;
    await mergeInto(ctx, path, type, view, documents);
    ctx.notify(folder ? S.mergeFolderDone(documents.length, title) : S.mergeDone(title));
  } catch (e) {
    warn(ctx, e);
  }
}

/** The documents chosen together in the tree (1112), where all are, and of one type: they can be merged into the first. */
function mergeable(ctx: PageContext, together: readonly string[]): boolean {
  const type = ctx.files.typeOf(together[0]!)?.id;
  return together.every((p) => isDocument(ctx, p) && ctx.files.typeOf(p)?.id === type);
}

/** Those chosen merged into the first of them, in the tree's order, in its live editor, opened if it is not. Asked first. */
async function mergeChosen(ctx: PageContext, [path, ...rest]: readonly string[]): Promise<void> {
  const type = ctx.files.typeOf(path!);
  if (!type) return;
  const titled = new Map(ctx.files.list().map((f) => [f.path, f.title || nameOf(f.path)]));
  const titleOf = (p: string) => titled.get(p) ?? nameOf(p);
  try {
    if (!(await ctx.window.confirm(S.mergeChosenAsk(rest.length, titleOf(path!)), S.mergeOk))) return;
    const view = await viewOf(ctx, path!);
    if (!view) {
      ctx.notify(S.mergeNotOpen, 'warn');
      return;
    }
    await mergeInto(ctx, path!, type, view, rest.map((p) => ({ path: p, title: titleOf(p) })));
    ctx.notify(S.mergeChosenDone(rest.length, titleOf(path!)));
  } catch (e) {
    warn(ctx, e);
  }
}

/**
 * Join at a seam of the Text view (0192): the document after the seam merged into the one before it, in that one's
 * editor there (made, as it is right above the seam).
 */
async function joinAt(ctx: PageContext, before: string, after: string): Promise<void> {
  const type = ctx.files.typeOf(before);
  const view = views.get(before);
  if (!type?.header?.title || !view) {
    ctx.notify(S.mergeNotOpen, 'warn');
    return;
  }
  await mergeNext(ctx, before, type, view, after);
}

/** Merge with next, asked for on a document's menu in the tree (0192): in its live editor, opened if it is not. */
async function mergeFrom(ctx: PageContext, path: string): Promise<void> {
  const type = ctx.files.typeOf(path);
  if (!type?.header?.title) return;
  const view = await viewOf(ctx, path);
  if (!view) {
    ctx.notify(S.mergeNotOpen, 'warn');
    return;
  }
  await mergeNext(ctx, path, type, view);
}

export const subdocumentsClient = definePage('subdocuments', (ctx) => {
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      contribute(SHELL_MENUS_2, {
        group: S.helpGroup,
        commands: [{ id: 'split', label: S.split, keys: SPLIT_KEYS, about: 'editor', help: S.splitHelp }],
        fileMenu(path, together): FeatureMenuEntry[] {
          // Chosen with others (1112): what is done with them all.
          if (together) return mergeable(ctx, together) ? [{ label: S.mergeChosen(together.length), testid: 'context:merge', run: () => void mergeChosen(ctx, together) }] : [];
          if (path.endsWith('/')) {
            const folder = path.replace(/\/+$/, '');
            if (!folder) return [];
            return withText.has(folder)
              ? [{ label: S.showFolder, testid: 'context:show-folder', run: () => void ctx.window.showFolder(folder) }]
              : [{ label: S.addText, testid: 'context:add-text', run: () => void addText(ctx, folder) }];
          }
          if (!isDocument(ctx, path)) return [];
          return [
            { label: S.newInside, testid: 'context:new-inside', run: () => void newInside(ctx, path) },
            { label: S.merge, testid: 'context:merge', run: () => void mergeFrom(ctx, path) },
          ];
        },
      }),
      // A folder's own text (0147), for every view through the core.
      contribute(SHELL_FOLDER_TEXT, { folderText: (_folder, names) => folderTextName(names) }),
      contribute(EDITOR_PLUGINS, {
        open: (document) => ({
          // Each live document's editor kept by its path, while it is there, for a merge asked for from the tree.
          plugins: () => (document.readOnly ? [] : [new Plugin({
            view: (view) => {
              views.set(document.path, view);
              return { destroy: () => views.get(document.path) === view && views.delete(document.path) };
            },
          })]),
          // Where you right-click in the text (1134), where there is text before it and after it to split.
          placeActions: (view) => (document.readOnly || !document.type.header?.title || typeof planSplit(view.state.doc, document.type, view.state.selection.from, view.state.selection.to) === 'string'
            ? []
            : [{ command: 'split', label: S.splitHere, testid: 'text-menu:split' }]),
          commands: {
            split: (view) => {
              if (document.readOnly || !document.type.header?.title) return false;
              void split(ctx, document.path, document.type, view);
              return true;
            },
          },
        }),
      }),
      // At the seam between two documents in the Text view (0192): the one after joined to the one before, where they
      // are documents of the same folder, one after the other (the merge checks it is so as it is asked).
      contribute(SEAMS, {
        actions: (before, after) => (isDocument(ctx, before) && isDocument(ctx, after) && folderOf(before) === folderOf(after)
          ? [{ label: S.join, title: S.joinTitle, testid: `seam-join:${after}`, run: () => void joinAt(ctx, before, after) }]
          : []),
      }),
      // A document dropped onto another in the file tree (0146): the one dropped onto gets documents in it.
      contribute(ROWS, {
        canDrop: (dragged, onto) => dragged !== onto && !onto.startsWith(`${dragged}/`) && isDocument(ctx, onto) && nestedPlace(onto).folder !== folderOf(dragged),
        drop: async (dragged, onto) => {
          try {
            const folder = await nest(ctx, onto);
            await ctx.files.move(dragged, `${folder}/${nameOf(dragged)}`);
            ctx.notify(S.nested(nameOf(onto)));
          } catch (e) {
            warn(ctx, e);
          }
          return true;
        },
      }),
    ],
    close() {
      withText = new Set();
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default subdocumentsClient;
