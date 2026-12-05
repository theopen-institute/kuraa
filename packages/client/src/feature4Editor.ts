// Feature 4's members as contributions to the editor's points, the views of shown files', the sidebar's views and
// file marks (0417 step 4c): `editor`, `overTitle`, `underTitle`, `documentFooter`, `shown`, `views` and `marks`, each
// turned into a contribution that closes over the feature's own context (FeatureClientContext), as a page part's
// contribution closes over its own. So the consumers read only points (pointsInUse.ts), whichever frame a page half is
// written in. Made once for each feature in use. When the last page half is moved to `definePage`, this goes.
import { contribute, KURAA_FILE_MARKS, type Contribution, type ExtensionPoint } from '@kuraa/feature-kit/client';
import { EDITOR_FOOTER, EDITOR_OVER_TITLE, EDITOR_PLUGINS, EDITOR_UNDER_TITLE, SHOWN_PLACES, type EditorParts, type ShownParts } from '@kuraa/editor/contract';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import type { ActiveFeature } from './features.js';

/** A feature's contributions made from its feature 4 members, by the feature in use (and the client half it was made for). */
const made = new WeakMap<ActiveFeature, { feature: ActiveFeature['feature']; list: readonly Contribution[] }>();

/** What a feature 4 page half's members are as contributions, closing over its own context. */
function adapted(active: ActiveFeature): readonly Contribution[] {
  const { feature: f, ctx } = active;
  const out: Contribution[] = [];
  const editor = f.editor;
  // Its FeatureEditor as it is: `over`, deprecated for the over-editor layer (3b), is still read by the editor from it.
  if (editor) out.push(contribute(EDITOR_PLUGINS, { open: (document): EditorParts => editor.call(f, { ...ctx, ...document }) }));
  const shown = f.shown;
  if (shown) {
    out.push(contribute(SHOWN_PLACES, {
      open: (file): ShownParts => {
        // A function (2.1) is how it stops; an object (2.7) may offer actions for a selection too.
        const got = shown.call(f, { ...ctx, ...file });
        return typeof got === 'function' ? { stop: got } : got && typeof got === 'object' ? got : {};
      },
    }));
  }
  for (const part of f.underTitle ?? []) {
    out.push(contribute(EDITOR_UNDER_TITLE, { id: part.id, ...(part.shows ? { shows: (path: string) => part.shows!(path) } : {}), mount: (el, document) => part.mount(el, { ...ctx, ...document }) }));
  }
  for (const part of f.overTitle ?? []) {
    out.push(contribute(EDITOR_OVER_TITLE, {
      id: part.id,
      ...(part.shows ? { shows: (path: string) => part.shows!(path) } : {}),
      // Its `ui` has the dialog images are added through (0108), as `window.chooseImages` has it.
      mount: (el, document) => part.mount(el, { ...ctx, ui: { ...ctx.ui, chooseImages: (images) => ctx.window.chooseImages(images) }, ...document }),
    }));
  }
  const footer = f.documentFooter;
  if (footer) out.push(contribute(EDITOR_FOOTER, { line: (document) => footer.call(f, { ...ctx, ...document }) }));
  const marks = f.marks;
  if (marks) out.push(contribute(KURAA_FILE_MARKS, { mark: (path) => marks.call(f, path, ctx) }));
  for (const view of f.views ?? []) {
    out.push(contribute(SIDEBAR_VIEWS, {
      id: view.id,
      label: view.label,
      ...(view.icon ? { icon: view.icon } : {}),
      ...(view.keys ? { keys: view.keys } : {}),
      ...(view.help ? { help: view.help } : {}),
      mount: (el, navigation) => view.mount(el, { ...ctx, ...navigation }),
      ...(view.newItems ? { newItems: (navigation) => view.newItems!({ ...ctx, ...navigation }) } : {}),
    }));
  }
  return out;
}

/** What a feature in use's feature 4 members contribute to a point. */
export function feature4Contributions<T>(active: ActiveFeature, point: ExtensionPoint<T>): T[] {
  let m = made.get(active);
  if (!m || m.feature !== active.feature) {
    m = { feature: active.feature, list: adapted(active) };
    made.set(active, m);
  }
  return m.list.filter((c) => c.point.id === point.id && c.point.version === point.version).map((c) => c.contribution as T);
}
