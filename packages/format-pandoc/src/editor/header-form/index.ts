// The header form (Settings › Document): Pandoc's header, its YAML, as fields to fill in or as YAML (0064; the
// client's until 0298, `FormatEditor.headerForm`). Drawn with the page's Vue, into the element the client gives.
import { createApp } from 'vue';
import type { HeaderForm, HeaderFormContext, HeaderSpec } from '@kuraa-writer/editor-kit';
import HeaderFormView from './HeaderForm.vue';

export { documentFields } from './fields.js';

/** The form for a header of this spec, drawn into `element`. */
export function mountHeaderForm(spec: HeaderSpec, element: HTMLElement, ctx: HeaderFormContext): HeaderForm {
  const app = createApp(HeaderFormView, { ctx, spec });
  const form = app.mount(element) as unknown as { commit(): Promise<boolean>; escape(): boolean };
  return {
    commit: () => form.commit(),
    escape: () => form.escape(),
    destroy: () => app.unmount(),
  };
}
