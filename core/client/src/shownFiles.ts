// Files shown as they are (0198: a PDF, App.vue's): which those are, how each is drawn by its type's view with a layer
// for features over it, and a search match (0213) or a range of its text a feature opened it at (0511: a coded passage
// from Retrieve) brought into view in one once it offers its places.
import type { ComputedRef } from 'vue';
import type { DocumentType, ShownType } from '@kuraa-writer/kernel';
import type { FilePlaces, FileSelection, FileVersion, FormatView } from '@kuraa-writer/format-kit';
import type { FeatureMenuItem } from '@kuraa-writer/page-kit';
import type { ShownSource, ShownView, ShownViewOptions } from '@kuraa-writer/editor/contract';
import type { TreeFile } from './api.js';
import { matchInShown, type MatchTarget } from './docActions.js';
import { cachedMount, keepMount } from './mountCache.js';
import { useShellState } from './shellState.js';

/** Where in a shown file to open it: a search match (0213), a range of its text (0511), or a place a link names (1160: `page=12`). */
export type ShownTarget = MatchTarget | { from: number; to: number } | { fragment: string };

/**
 * The window's shared state (0635) gives the rest: the host, every file it has by path (a document's own among them), and
 * who is looking, as a type's service in the host is asked.
 */
export interface ShownFilesContext {
  /** The shown types that are on at the host and that this client has a view for (formats.ts). */
  shownTypes: ComputedRef<ShownType[]>;
  /** Each type's view, by its id. */
  views: () => Record<string, FormatView>;
  /** A document's type, by its path (formats.ts). */
  typeAt: (p: string | null) => DocumentType | undefined;
  /** A file of the list, as shown, by path. */
  fileAt: (p: string | null) => TreeFile | null;
  /** What a file is called: its title, or its filename. */
  nameOf: (p: string) => string;
  /** Where a tab left its shown file, and where it is now, kept with the tab (0214). */
  placeOf: (tab: string) => unknown;
  keepPlace: (tab: string, place: unknown) => void;
  /** Each feature in use that acts on such a file, started on it; its stop. */
  startFeatures: (p: string, type: string, places: FilePlaces, layer: HTMLElement) => () => void;
  /** What can be done with a passage selected in a file, offered in its menu and at its foot (shownFrame.ts); its stop. */
  offerActions: (name: string, places: FilePlaces, layer: HTMLElement, actionsFor: (sel: FileSelection | null) => FeatureMenuItem[]) => { stop(): void };
}

export function useShownFiles(ctx: ShownFilesContext) {
  const { api, fileByPath, person } = useShellState();
  /**
   * Each shown file's places, once its view offers them (0202), by host and path: where a match is brought into view
   * (0213). One for each pane showing it, the last offered last (1000 C3: one pane's closing took the other's away too).
   */
  const shownPlaces = new Map<string, FilePlaces[]>();
  /** A match, or a range of its text, to bring into view in a shown file once its view offers its places (it is still loading). */
  const shownMatches = new Map<string, ShownTarget>();
  const shownKey = (p: string) => `${api.value.baseUrl}|${p}`;
  /** How long a match brought into view in a shown file stays marked. */
  const MATCH_MARKED_MS = 2500;
  let matchMarked: { places: FilePlaces; timer: ReturnType<typeof setTimeout> } | null = null;
  /**
   * A search match brought into view in a shown file, by its place in the file's text (the text search found it in), or
   * a range of that text (0511), and marked a moment (under search's layer).
   */
  function revealInShown(places: FilePlaces, target: ShownTarget) {
    if ('fragment' in target) return void places.revealFragment?.(target.fragment);
    const at = 'from' in target ? (target.from >= 0 && target.from < target.to && target.to <= places.text.length ? target : null) : matchInShown(places.text, target);
    if (!at) return;
    places.reveal(at.from);
    if (matchMarked) {
      clearTimeout(matchMarked.timer);
      matchMarked.places.mark('search', []);
    }
    places.mark('search', [{ id: 'match', from: at.from, to: at.to, color: '#f2b705', ...('query' in target ? { title: target.query } : {}) }]);
    matchMarked = { places, timer: setTimeout(() => {
      places.mark('search', []);
      matchMarked = null;
    }, MATCH_MARKED_MS) };
  }
  /** A search match, or a range of its text, in a shown file opened: brought into view now if its view offers its places, else once it does. */
  function revealMatch(p: string, target: ShownTarget) {
    const key = shownKey(p);
    const places = shownPlaces.get(key)?.at(-1);
    if (places) revealInShown(places, target);
    else {
      shownMatches.clear();
      shownMatches.set(key, target);
    }
  }

  /** A file shown as it is (0198: a PDF), as the file list says it (a draft is a document's). */
  const shownAt = (p: string | null): ShownType | undefined => {
    // A document's own image too (0109, 0209), opened from the document: not in the list, but the host's.
    const listed = p ? fileByPath.value.get(p) : undefined;
    const id = (ctx.fileAt(p) ?? (listed?.of ? listed : undefined))?.type;
    return (id ? ctx.shownTypes.value.find((t) => t.id === id) : undefined) ?? pictureOf(p);
  };
  /**
   * A file of code that a shown type draws too (0209, 1116: an SVG): shown as its picture first, its code one step away,
   * as a document's Source is. It stays a document, written together and merged by lines.
   */
  function pictureOf(p: string | null): ShownType | undefined {
    const t = p && ctx.typeAt(p)?.lines ? typeOfFile(p) : undefined;
    return t && ctx.views()[t.id] ? t : undefined;
  }
  /**
   * How a shown file is drawn: its type's view, given the file's bytes from the host. Made once per file and type; a past
   * version of it (1160), once for each: its bytes as they were, and neither its place kept nor anything of features' on it.
   */
  const shownMounts = new Map<string, (element: HTMLElement) => () => void>();
  function shownMountOf(p: string, t: ShownType, tab: string | null, version?: FileVersion) {
    const key = `${api.value.baseUrl}|${t.id}|${p}|${tab ?? ''}|${version?.commit ?? ''}`;
    let m = cachedMount(shownMounts, key);
    if (!m) {
      const view = ctx.views()[t.id]!;
      const host = api.value;
      m = (element) => {
        // The pane's top band (0764), where the view puts its bar as the editor puts the formatting bar (0396); the view's
        // own element under it, and over that a layer for features to draw in (0202: a bar by the selection).
        const band = document.createElement('div');
        band.className = 'format-bar-place shown-file-band';
        band.dataset.testid = 'shown-file-band';
        const own = document.createElement('div');
        own.className = 'shown-file-view';
        const layer = document.createElement('div');
        layer.className = 'shown-file-layer';
        layer.dataset.testid = 'shown-file-layer';
        element.append(band, own, layer);
        let stopFeatures: (() => void) | null = null;
        let closed = false;
        let offered: FilePlaces | null = null;
        const placesKey = `${host.baseUrl}|${p}`;
        const unmount = view.mount(own, {
          path: p,
          name: ctx.nameOf(p),
          file: (o) => (version ? host.bytesAt(version.commit, version.path, o?.signal) : host.rawFile(p, o?.signal)),
          ...(version ? { version } : {}),
          // Its type's service in the host, if it has one (0219), asked as the person looking.
          request: (method, route, o) => host.formatRequest(t.id, method, route, { ...o, by: person() }),
          // Where its tab left it (0214: a PDF's page and zoom), and where it is now, kept with the tab.
          ...(tab && !version ? { place: ctx.placeOf(tab), keep: (place: unknown) => ctx.keepPlace(tab, place) } : {}),
          // Its bar in the pane's band (0764). Open in… (0527) is the ⋯ menu's now, as a document's is: not given.
          top: () => band,
          // Its places, once it names them: each feature in use that acts on such a file started on it.
          offer: (places) => {
            if (closed || version) return;
            const others = (shownPlaces.get(placesKey) ?? []).filter((x) => x !== offered && x !== places);
            offered = places;
            shownPlaces.set(placesKey, [...others, places]);
            // A search match it was opened at (0213), now that it can be found.
            const match = shownMatches.get(placesKey);
            shownMatches.delete(placesKey);
            if (match) revealInShown(places, match);
            // A picture that is code (an SVG) is a document: what is said of it is said on its code.
            if (!stopFeatures && !pictureOf(p)) stopFeatures = ctx.startFeatures(p, t.id, places, layer);
          },
        });
        return () => {
          closed = true;
          stopFeatures?.();
          unmount();
          band.remove();
          // Its own let go of; another pane's showing the same file kept.
          const left = (shownPlaces.get(placesKey) ?? []).filter((x) => x !== offered);
          if (left.length) shownPlaces.set(placesKey, left);
          else shownPlaces.delete(placesKey);
        };
      };
      keepMount(shownMounts, key, m);
    }
    return m;
  }
  /**
   * The shown type a file is, among those on here: by its media type where given (`image/*` a family's), else by its
   * name; the one of highest priority that matches it.
   */
  function typeOfFile(name: string, mediaType?: string): ShownType | undefined {
    const fits = (t: ShownType) => (mediaType
      ? t.mediaType === mediaType || (t.mediaType.endsWith('/*') && mediaType.startsWith(t.mediaType.slice(0, -1)))
      : t.match(name));
    return [...ctx.shownTypes.value].filter(fits).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
  }
  /**
   * A file shown inside a component's element by its type's view (0417 §3: `shown.view`): the workspace's by its path,
   * its bytes from the host; bytes from elsewhere by their name. Its view alone: no feature acts on it, and nothing is
   * kept of where it was left; a layer of the component's over each of its pages, where it asks (0426 H9).
   */
  const shownView: ShownView = {
    shows: (name, mediaType) => !!typeOfFile(name, mediaType),
    mount(element: HTMLElement, file: ShownSource, o?: ShownViewOptions) {
      const path = 'path' in file ? file.path : null;
      const t = path ? shownAt(path) ?? typeOfFile(path) : 'name' in file ? typeOfFile(file.name, file.mediaType) : undefined;
      const view = t ? ctx.views()[t.id] : undefined;
      if (!t || !view) throw new Error(`No view here shows ${path ?? ('name' in file ? file.name : 'it')}.`);
      const host = api.value;
      const own = document.createElement('div');
      own.className = 'shown-file-view';
      element.append(own);
      // What the component does with a passage selected (1117), offered as a workspace's file's is.
      const actions = o?.selectionActions?.bind(o);
      const layer = document.createElement('div');
      layer.className = 'shown-file-layer';
      if (actions) element.append(layer);
      let offered: { stop(): void } | null = null;
      let closed = false;
      const unmount = view.mount(own, {
        path: path ?? ('name' in file ? file.name : ''),
        name: path ? ctx.nameOf(path) : 'name' in file ? file.name : '',
        file: (opts) => (path ? host.rawFile(path, opts?.signal) : Promise.resolve('bytes' in file ? file.bytes : new Blob())),
        // Its type's service in the host, for one of the workspace's; none for bytes from elsewhere.
        request: (method, route, opts) => (path ? host.formatRequest(t.id, method, route, { ...opts, by: person() }) : Promise.reject(new Error('A file from elsewhere has no service in the host.'))),
        offer: (places) => {
          if (closed) return;
          o?.places?.(places);
          offered?.stop();
          if (actions) offered = ctx.offerActions(path ?? ('name' in file ? file.name : ''), places, layer, (sel) => (sel && places.text.slice(sel.from, sel.to).trim() ? actions(sel, places) : []));
        },
        // A layer of the component's over each page (0426 H9), where its view lays it out in pages.
        ...(o?.layer ? { layer: o.layer } : {}),
      });
      return () => {
        closed = true;
        offered?.stop();
        unmount();
        own.remove();
        layer.remove();
      };
    },
  };
  return { shownAt, pictureOf, shownMountOf, revealMatch, shownView };
}
