// What components show on a past version of a document (0082: `editor.plugins`, read only, with what was kept beside
// the document then), read by the editor itself from its own point (0423 §5, step 4: `pastEditors` moved in from the
// client's featureHost). Each contribution guarded (0189): one that fails never blanks the version, nor keeps another
// from stopping.
import type { Node as PMNode } from 'prosemirror-model';
import type { Plugin } from 'prosemirror-state';
import { sourceMapOf } from '@kuraa-writer/format-kit';
import type { DocumentVersionFrame, PageContext } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { guardPlugin } from './guardPlugin.js';

/** The plugins components show on `version`, made for its document as it is drawn; undefined where none contributes. */
export function pastFeatures(ctx: PageContext, version: DocumentVersionFrame): ((doc: PMNode) => { plugins: Plugin[]; destroy(): void }) | undefined {
  const list = ctx.contributions(EDITOR_PLUGINS);
  if (!list.length) return undefined;
  const { type } = version;
  const at = version.commit?.path || version.path;
  return () => {
    const made = list.flatMap(({ from: feature, value }) => {
      try {
        return [{ id: feature, editor: value.open({
          path: at, type, schema: type.schema, readOnly: true, state: null,
          companions: (suffix) => version.companions(suffix),
          sourceMap: (d) => sourceMapOf(type, d, type.parse(type.serialize(d))),
          redraw: () => undefined,
          format: {},
        }) }];
      } catch (e) {
        console.error(`[kuraa] the feature ${feature} could not show a past version`, e);
        return [];
      }
    });
    const plugins = made.flatMap(({ id, editor }) => {
      try {
        return (editor.plugins?.() ?? []).map((plugin) => guardPlugin(plugin, (e, where) => console.error(`[kuraa] the feature ${id}'s plugin failed (${where}) on a past version`, e)));
      } catch (e) {
        console.error(`[kuraa] the feature ${id} has no plugins for a past version`, e);
        return [];
      }
    });
    const destroy = () => made.forEach(({ id, editor }) => {
      try {
        editor.destroy?.();
      } catch (e) {
        console.error(`[kuraa] the feature ${id} did not close a past version cleanly`, e);
      }
    });
    return { plugins, destroy };
  };
}
