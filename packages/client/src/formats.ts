// The formats the app has (App.vue's): its own document types, editor modules and views, with those components'
// client halves bring (0196, step 7); which of them the open workspace's host has on; which editor modules this person
// turned off (Components); and a file's type by them. What a document's format does in an editor is given the editor
// as `kuraa.formats` (0423 §4): its editor module, the languages formats give, told as they change.
import { computed, markRaw, ref, shallowRef, watch } from 'vue';
import { isShownType, TypeRegistry, type FormatType, type ShownType } from '@kuraa-writer/kernel';
import type { Format, FormatEditor, FormatView, HighlightLanguage } from '@kuraa-writer/format-kit';
import type { FormatsService } from '@kuraa-writer/feature-kit/client';
import type { TreeFile, WorkspaceInfo } from './api.js';
import { loadEditorsOff } from './editor-choices.js';

export interface FormatsContext {
  /** The app's own types, editors and views (AppProps): first where a component's have the same id. */
  types: () => FormatType[];
  editors: () => Record<string, FormatEditor>;
  views: () => Record<string, FormatView>;
  /** The open workspace, as its host says it: the types it has on. */
  workspace: () => WorkspaceInfo | null;
  /** A file of the list, as shown, by path. */
  fileAt: (p: string | null) => TreeFile | null;
  /** Whether a path is a new document with no file yet (0097). */
  isDraft: (p: string) => boolean;
}

export function useFormats(ctx: FormatsContext) {
  /**
   * Formats from components' client halves (0196, step 7), as the page loads them (the feature host): after the app's
   * own, whose types, editors and views come first where both have an id.
   */
  const componentFormats = shallowRef<Format[]>([]);
  const allTypes = computed<FormatType[]>(() => {
    const own = new Set(ctx.types().map((t) => t.id));
    return [...ctx.types(), ...componentFormats.value.map((f) => f.type).filter((t) => !own.has(t.id))];
  });
  const allEditors = computed<Record<string, FormatEditor>>(() => ({ ...Object.fromEntries(componentFormats.value.flatMap((f) => (f.editor ? [[f.type.id, f.editor]] : []))), ...ctx.editors() }));
  // The languages they highlight in, for every format's code (0298), whether or not their editing is on: the first
  // format's where two give one name.
  const formatLanguages = computed(() => {
    const out: { [name: string]: HighlightLanguage } = {};
    for (const e of Object.values(allEditors.value)) for (const [name, l] of Object.entries(e.languages ?? {})) if (!(name in out)) out[name] = l;
    return markRaw(out);
  });
  const allViews = computed<Record<string, FormatView>>(() => ({ ...Object.fromEntries(componentFormats.value.flatMap((f) => (f.view ? [[f.type.id, f.view]] : []))), ...ctx.views() }));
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
    return markRaw(r);
  });

  // Each format's editor module, unless this person turned it off (Components).
  const editorsOff = ref(loadEditorsOff());
  const editorFor = (typeId: string) => (editorsOff.value.includes(typeId) ? undefined : allEditors.value[typeId]);
  /** The editor modules that are on: their cues and keys are on the Markdown and shortcuts sheet. */
  const editorsOn = computed(() => Object.fromEntries(Object.entries(allEditors.value).filter(([id]) => !editorsOff.value.includes(id))));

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

  /** What a document's format does in an editor (`kuraa.formats` 1.0), as an editor is given it. */
  const service: FormatsService = {
    editor: (typeId) => editorFor(typeId) ?? null,
    languages: () => formatLanguages.value,
    onChange: (fn) => watch([allEditors, editorsOff], () => fn()),
  };

  return { service, componentFormats, allTypes, allEditors, allViews, registry, shownTypes, hostRegistry, editorsOff, editorFor, editorsOn, typeAt, mismatchAt };
}
