// What the fields form reads and writes (0763): a header form's context, its fields as YAML, written in the editor
// (a header) or by the host (a file's fields kept in it or beside it), which may take a moment and may refuse.
import type { HeaderFormContext, OpenDocumentHeader } from '@kuraa-writer/format-kit';

/** The fields as the form reads and writes them: a header's, or a file's elsewhere, whose writing may wait on the host. */
export type FormHeader = Pick<OpenDocumentHeader, 'text'> & {
  /** The fields written whole as this YAML (null: none); a promise where it is written elsewhere, rejected in words. */
  write(text: string | null): void | Promise<void>;
};

/** What the form is given: a header form's context, its fields read and written as `FormHeader`. */
export type FieldsFormContext = Omit<HeaderFormContext, 'header'> & { header(): FormHeader | null };
