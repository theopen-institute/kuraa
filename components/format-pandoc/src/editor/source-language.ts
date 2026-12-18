// The Source view's language (source.ts): Markdown, its header (YAML front matter) read as YAML. Its own module, loaded
// when a Source view is first shown, not as the app starts (0910): Markdown's grammar brings HTML's, CSS's and
// JavaScript's with it (its HTML blocks), some 0.2 MB.
import type { Extension } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';

/** Markdown, with its header as YAML. */
export const markdownLanguage = (): Extension => yamlFrontmatter({ content: markdown() });
