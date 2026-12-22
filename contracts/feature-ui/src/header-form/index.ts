// The fields form (Settings › Document): a format's header, of the fields and in the words its type gives
// (`DocumentHeader.fields`, `.words`: 1008), or any file's fields kept in it or beside it (0766), as fields to fill in or
// as YAML. Drawn by the core alone, with the page's
// Vue, into the element its user gives, reading and writing the fields as YAML through `ctx.header()`. format-pandoc's
// until 0766 (the client's until 0298).
import { createApp } from 'vue';
import type { HeaderForm } from '@kuraa-writer/format-kit';
import type { FieldsFormContext } from './context.js';
import HeaderFormView from './HeaderForm.vue';
import type { FieldsSpec } from './fields.js';
import { FIELDS_WORDS, type HeaderFormWords } from './strings.js';

export { entryFor, emptyRequired, mergeHeader, readEntries, withRequired, type Entry, type FieldsSpec } from './fields.js';
export { FIELDS_WORDS, type HeaderFormWords } from './strings.js';
export type { FieldsFormContext, FormHeader } from './context.js';

/** The form for fields of this spec, drawn into `element`, saying what they are as `words` says (any file's, by default). */
export function mountHeaderForm(spec: FieldsSpec, element: HTMLElement, ctx: FieldsFormContext, words: HeaderFormWords = FIELDS_WORDS): HeaderForm {
  const app = createApp(HeaderFormView, { ctx, spec, words });
  const form = app.mount(element) as unknown as { commit(): Promise<boolean>; escape(): boolean };
  return {
    commit: () => form.commit(),
    escape: () => form.escape(),
    destroy: () => app.unmount(),
  };
}
