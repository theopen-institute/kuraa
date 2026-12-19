// The formats the app has (App.vue's): its own formats' page halves (types, editor modules, views and the neutral
// members, 0428 §1), with those components' page halves bring (0196, step 7); which of them the open workspace's host
// has on; which editor modules this person turned off (Components); and a file's type by them. What a document's format
// does in an editor is given the editor as `kuraa.formats` (0423 §4): its editor module, its page half, the languages
// formats give, told as they change.
import { computed, markRaw, ref, shallowRef, watch } from 'vue';
import { isShownType, TypeRegistry, type FormatType, type ShownType } from '@kuraa-writer/kernel';
import type { FormatPageContext, FormatView, HighlightLanguage } from '@kuraa-writer/format-kit';
import type { EditorFormat, FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { serviceName, servicesByName, type Contributed, type ContributionPoint, type FormatsService } from '@kuraa-writer/page-kit';
import type { TreeFile, WorkspaceInfo } from './api.js';
import { loadEditingHere, loadEditingIn, loadEditorsOff, saveEditingHere, saveEditingIn } from './editor-choices.js';
import type { PersonExceptions } from './features.js';

export interface FormatsContext {
  /** The app's own types and formats' page halves (AppProps): first where a component's have the same id. */
  types: () => FormatType[];
  formats: () => EditorFormat[];
  /** The open workspace, as its host says it: the types it has on. */
  workspace: () => WorkspaceInfo | null;
  /** A file of the list, as shown, by path. */
  fileAt: (p: string | null) => TreeFile | null;
  /** Whether a path is a new document with no file yet (0097). */
  isDraft: (p: string) => boolean;
  /** The open workspace, as your exceptions name it (0657, 0662): its id where it syncs, else its id on the hub's list. */
  workspaceKey?: () => string | null;
  /** The contributions of the page parts in use to a format's own point (0906: the feature host's); none without. */
  contributions?: <T>(point: ContributionPoint<T>) => Contributed<T>[];
}

/** Formats' page halves of a newer version of the app's own (0944 §4: the host runs it from the catalogue), marked as loaded. */
const replacing = new WeakSet<object>();
/** A format's page half marked as the newer version of one the app has: it is used in place of the app's. */
export const markReplacing = (f: object): void => void replacing.add(f);

export function useFormats(ctx: FormatsContext) {
  /**
   * Formats from components' page halves (0196, step 7), as the page loads them (the feature host): after the app's
   * own, whose types and page halves come first where both have an id; but a newer version of the app's own (marked),
   * in its place.
   */
  const componentFormats = shallowRef<EditorFormat[]>([]);
  const replaced = computed(() => new Set(componentFormats.value.filter((f) => replacing.has(f)).map((f) => f.type.id)));
  const ownTypes = () => ctx.types().filter((t) => !replaced.value.has(t.id));
  const ownFormats = () => ctx.formats().filter((f) => !replaced.value.has(f.type.id));
  const allTypes = computed<FormatType[]>(() => {
    const own = new Set(ownTypes().map((t) => t.id));
    return [...ownTypes(), ...componentFormats.value.map((f) => f.type).filter((t) => !own.has(t.id))];
  });
  /** Every page half by its type's id: the app's own first, a component's for an id the app has none of (or in place of the app's). */
  const allPages = computed<Record<string, EditorFormat>>(() => ({ ...Object.fromEntries(componentFormats.value.map((f) => [f.type.id, f])), ...Object.fromEntries(ownFormats().map((f) => [f.type.id, f])) }));
  const allEditors = computed<Record<string, FormatEditor>>(() => Object.fromEntries(Object.entries(allPages.value).flatMap(([id, f]) => (f.editor ? [[id, f.editor]] : []))));
  // The languages they highlight in, for every format's code (0298), their page halves' whether or not their editing is
  // on: the first format's where two give one name.
  const formatLanguages = computed(() => {
    const out: { [name: string]: HighlightLanguage } = {};
    for (const f of Object.values(allPages.value)) for (const [name, l] of Object.entries(f.languages ?? {})) if (!(name in out)) out[name] = l;
    return markRaw(out);
  });
  // Each format's look (its page half's `styles`, 0428 §5), on the page while the format is: one <style> each, taken
  // away as the format goes (a component's turned off), changed as its styles change.
  const shownStyles = new Map<string, HTMLStyleElement>();
  watch(allPages, (pages) => {
    if (typeof document === 'undefined') return;
    for (const [id, el] of shownStyles) {
      if (typeof pages[id]?.styles === 'string') continue;
      el.remove();
      shownStyles.delete(id);
    }
    for (const [id, f] of Object.entries(pages)) {
      if (typeof f.styles !== 'string') continue;
      let el = shownStyles.get(id);
      if (!el) {
        el = document.createElement('style');
        el.dataset.format = id;
        document.head.append(el);
        shownStyles.set(id, el);
      }
      if (el.textContent !== f.styles) el.textContent = f.styles;
    }
  }, { immediate: true });
  const allViews = computed<Record<string, FormatView>>(() => Object.fromEntries(Object.entries(allPages.value).flatMap(([id, f]) => (f.view ? [[id, f.view]] : []))));
  const registry = computed(() => {
    const r = new TypeRegistry();
    for (const t of allTypes.value) if (!isShownType(t)) r.register(t);
    return markRaw(r);
  });
  /** The shown types (0198: a PDF) that are on at the host and that this client has a view for. */
  const shownTypes = computed(() => {
    const on = ctx.workspace()?.types.map((t) => t.id);
    return allTypes.value.filter((t): t is ShownType => isShownType(t) && !!allViews.value[t.id] && (!on || on.includes(t.id)));
  });
  // The types the host has on: offered for new files. (Files report their own type.)
  const hostRegistry = computed(() => {
    const on = ctx.workspace()?.types.map((t) => t.id);
    if (!on) return registry.value;
    const r = new TypeRegistry();
    for (const t of registry.value.all()) if (on.includes(t.id)) r.register(t);
    // And the files the workspace has read by a given type, as the host reads them (0888).
    r.readAs(ctx.workspace()?.parameters?.reads ?? {});
    return markRaw(r);
  });

  // Each format's editor module, unless this person turned it off (Components): your default, and its exceptions (0662),
  // on this device first, then for the open workspace.
  const editorsOff = ref(loadEditorsOff());
  const editingIn = shallowRef<PersonExceptions>(loadEditingIn());
  const editingHere = shallowRef<Record<string, boolean>>(loadEditingHere());
  /** Formatting as you type for a format, where you are now. */
  const editingOn = (typeId: string) => {
    const key = ctx.workspaceKey?.() ?? null;
    return editingHere.value[typeId] ?? (key ? editingIn.value[key]?.[typeId] : undefined) ?? !editorsOff.value.includes(typeId);
  };
  /** The formats whose editor module is off where you are now. */
  const editorsOffNow = computed(() => Object.keys(allEditors.value).filter((id) => !editingOn(id)));
  const editorFor = (typeId: string) => (editorsOffNow.value.includes(typeId) ? undefined : allEditors.value[typeId]);
  /** The editor modules that are on: their cues and keys are on the Markdown and shortcuts sheet. */
  const editorsOn = computed(() => Object.fromEntries(Object.entries(allEditors.value).filter(([id]) => !editorsOffNow.value.includes(id))));
  function setEditingIn(all: PersonExceptions) {
    editingIn.value = all;
    saveEditingIn(all);
  }
  function setEditingHere(switches: Record<string, boolean>) {
    editingHere.value = switches;
    saveEditingHere(switches);
  }

  /** A file's type: as the file list says it, or for a draft (no file yet, 0097), as its name says it. */
  const typeAt = (p: string | null) => {
    const id = ctx.fileAt(p)?.type ?? (p && ctx.isDraft(p) ? hostRegistry.value.resolve(p)?.id ?? null : null);
    return id ? registry.value.get(id) : undefined;
  };
  /** Whether a file's type here is not the host's (another version): it is not opened. */
  const mismatchAt = (p: string | null) => {
    const t = typeAt(p);
    const h = t ? ctx.workspace()?.types.find((x) => x.id === t.id) : undefined;
    return !!t && !!h && h.version !== t.version;
  };

  /**
   * What the page gives formats' page halves' members (format-kit's `FormatPageContext`): the services formats offer
   * each other (`FormatPage.services`, 0426 step 6), the app's own formats' first; a component's only under its own id
   * (the feature host keeps no other).
   */
  const formatContext: FormatPageContext = {
    // By its point's token (0468) or, as before it, by name; offered as offers or by name alike.
    service: ((asked: string | { readonly id: string }) => {
      const name = serviceName(asked);
      for (const f of [...componentFormats.value.filter((x) => replacing.has(x)), ...ownFormats(), ...componentFormats.value.filter((x) => !replacing.has(x))]) {
        const offered = servicesByName(f.services)?.[name];
        if (offered) return offered;
      }
      return null;
    }) as FormatPageContext['service'],
  };

  /** What a document's format does in an editor (`kuraa.formats` 1.1), as an editor is given it. */
  const service: FormatsService = {
    editor: (typeId) => editorFor(typeId) ?? null,
    format: (typeId) => allPages.value[typeId] ?? null,
    source: (typeId) => allPages.value[typeId]?.source?.(formatContext) ?? null,
    type: (typeId) => registry.value.get(typeId) ?? null,
    languages: () => formatLanguages.value,
    onChange: (fn) => watch([allPages, editorsOffNow], () => fn()),
    // A format's own points (0906), gathered by the page for it, handed on by what edits its documents.
    contributions: (point) => ctx.contributions?.(point) ?? [],
  };

  return { service, formatContext, componentFormats, allTypes, allPages, allEditors, allViews, registry, shownTypes, hostRegistry, editorsOff, editingIn, editingHere, setEditingIn, setEditingHere, editorFor, editorsOn, typeAt, mismatchAt };
}
