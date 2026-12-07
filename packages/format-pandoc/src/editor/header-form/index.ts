// The header form (Settings › This document): Pandoc's header, its YAML, as fields to fill in or as YAML (0064; the
// client's until 0298), the format's page half's `headerForm` (0428 §1). Drawn with the page's Vue, into the element
// the client gives, reading and writing the open document's header as the editor gives it (`ctx.header()`).
import { createApp } from 'vue';
import type { HeaderForm, HeaderFormContext } from '@kuraa-writer/format-kit';
import HeaderFormView from './HeaderForm.vue';
import type { FieldsSpec } from './fields.js';

/** The form for a header with these fields (the type's header's), drawn into `element`. */
export function mountHeaderForm(spec: FieldsSpec, element: HTMLElement, ctx: HeaderFormContext): HeaderForm {
  const app = createApp(HeaderFormView, { ctx, spec });
  const form = app.mount(element) as unknown as { commit(): Promise<boolean>; escape(): boolean };
  return {
    commit: () => form.commit(),
    escape: () => form.escape(),
    destroy: () => app.unmount(),
  };
}
