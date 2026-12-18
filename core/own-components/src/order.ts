// The order Kuraa's own components are given in (0841): the one thing about them their manifests do not say. Which
// there are, and what each is, comes from the manifests; this says only where each stands. The host lists components
// in the order it is given their manifests, and what they contribute follows that order: Settings' sections, the
// menus, the inspector's sections, the editor's plugins (whose keymaps come first), a slot's first provider. A
// component not named here stands after those that are, in its folder's order.
export const ORDER: readonly string[] = [
  // The features, as the lists had them.
  'editor', 'sidebar', 'files', 'composition', 'import', 'import-notion', 'import-obsidian', 'compile', 'preview', 'search',
  'quickopen', 'outline', 'find', 'history', 'publish', 'menu-bar', 'popup-menus', 'haptics', 'notifications', 'system-search',
  'words', 'details', 'inspector', 'corkboard', 'graph', 'sets', 'sections', 'shapes', 'subdocuments', 'templates', 'onetext',
  'annotations', 'comments', 'coding', 'khaani', 'code', 'references', 'library', 'links', 'devices', 'sites', 'theme-editor',
  'read-aloud', 'cover', 'sync-git',
  // The formats.
  'format-pandoc', 'format-rmarkdown', 'format-text', 'format-pdf', 'format-image', 'format-epub', 'format-office',
  // The providers: what runs code, references, voices, block renderers, kinds of device, kinds of site.
  'engine-r', 'env-podman', 'render-pandoc', 'tool-tinytex', 'references-zotero', 'references-file', 'voice-kokoro',
  'voice-cloud', 'blocks-dagitty', 'blocks-mermaid', 'device-remarkable', 'site-ghost',
];

const place = new Map(ORDER.map((id, i) => [id, i]));

/** A list of Kuraa's own components in their order: those named first, as named; the rest after, as they came. */
export function placed<T>(list: readonly T[], idOf: (item: T) => string): T[] {
  const at = (item: T) => place.get(idOf(item)) ?? ORDER.length;
  return list.map((item, i) => ({ item, i })).sort((a, b) => at(a.item) - at(b.item) || a.i - b.i).map(({ item }) => item);
}
