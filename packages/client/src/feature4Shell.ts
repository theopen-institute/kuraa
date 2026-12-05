// Feature 4's shell members as contributions to the shell's points (0417 step 4b): a page half's `commands`,
// `helpGroup`, `help`, `documentMenu` and `fileMenu` as `shell.menus`; its `settings` as `shell.settings`, one for each
// place; its `folderViews` and `pages` as `shell.tabs`; its `popupMenus`, `citing`, `search`, `openLink`, `folderText`
// and `themeEditor` as `shell.providers`. Each closes over the feature's own context (FeatureClientContext), as a
// page part's close over `definePage`'s, and gives the member what it was given before: its context, with what the
// point gives (the document, the folder, the field). The shell reads only the points (shellPoints.ts); this is the
// one place it reads these members, and it goes when the last page half is moved.
import { SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, contribute, type ClientFeature, type Contribution, type FeatureClientContext, type ShellMenus, type ShellProviders } from '@kuraa/feature-kit/client';

/**
 * What of a feature's page half needs no context to be read (a theme editor, given the themes' own): offered where its
 * feature is loaded, in use or not (Settings › You › Theme, with no workspace open).
 */
export function feature4Static(feature: ClientFeature): Contribution[] {
  return feature.themeEditor ? [contribute(SHELL_PROVIDERS, { themeEditor: feature.themeEditor })] : [];
}

/** A feature 4 page half's shell members as contributions, made with its own context. */
export function feature4Shell(feature: ClientFeature, ctx: FeatureClientContext): Contribution[] {
  const out: Contribution[] = [];

  // shell.menus: its commands done with its context; its menus given the document, or the file, with it.
  const menus: ShellMenus = {
    ...(feature.helpGroup !== undefined ? { group: feature.helpGroup } : {}),
    ...(feature.help ? { help: feature.help } : {}),
    ...(feature.commands ? {
      commands: feature.commands.map((c) => {
        const { run: _run, ...said } = c;
        return { ...said, ...(c.run ? { run: (document?: { path: string }) => c.run!(ctx, document) } : {}) };
      }),
    } : {}),
    ...(feature.documentMenu ? { documentMenu: (doc) => feature.documentMenu!({ ...ctx, path: doc.path, type: doc.type, source: doc.source, view: () => doc.view(), header: () => doc.header() }) } : {}),
    ...(feature.fileMenu ? { fileMenu: (path) => feature.fileMenu!(path, ctx) } : {}),
  };
  if (Object.keys(menus).length) out.push(contribute(SHELL_MENUS, menus));

  // shell.settings: each place's panel, drawn with its context (and, below a credential, which one).
  for (const place of ['workspace', 'you'] as const) {
    const panel = feature.settings?.[place];
    if (!panel) continue;
    out.push(contribute(SHELL_SETTINGS, {
      place,
      label: panel.label,
      ...(panel.inline !== undefined ? { inline: panel.inline } : {}),
      ...(panel.beside ? { beside: panel.beside } : {}),
      mount: (element, frame) => (frame.beside ? panel.mount(element, ctx, frame.beside) : panel.mount(element, ctx)),
    }));
  }

  // shell.tabs: navigation's own beside its context, and what the tab shows, as a view and a page were given.
  for (const view of feature.folderViews ?? []) {
    out.push(contribute(SHELL_TABS, {
      ...view,
      shows: 'folder',
      mount: (element, tab) => view.mount(element, { ...ctx, ...tab.navigation, folder: () => tab.folder(), selection: () => tab.selection(), folderViews: () => tab.folderViews(), viewKey: () => tab.viewKey() }),
    }));
  }
  for (const page of feature.pages ?? []) {
    out.push(contribute(SHELL_TABS, { ...page, shows: 'page', mount: (element, tab) => page.mount(element, { ...ctx, ...tab.navigation, arg: () => tab.arg() }) }));
  }

  // shell.providers: each slot it fills, asked with its context.
  const search = feature.search;
  const providers: ShellProviders = {
    ...(feature.popupMenus ? { popupMenus: { draw: (menu) => feature.popupMenus!.draw(menu, ctx) } } : {}),
    ...(feature.citing ? { citing: () => feature.citing!(ctx) } : {}),
    ...(search ? { search: { ...search, mount: (element, field) => search.mount(element, { ...ctx, field }) } } : {}),
    ...(feature.openLink ? { openLink: (href, from) => feature.openLink!(href, from, ctx) } : {}),
    ...(feature.folderText ? { folderText: (folder, names) => feature.folderText!(folder, names) } : {}),
  };
  if (Object.keys(providers).length) out.push(contribute(SHELL_PROVIDERS, providers));
  out.push(...feature4Static(feature));
  return out;
}
