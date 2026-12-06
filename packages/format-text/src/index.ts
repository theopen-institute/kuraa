// Plain text and source files: R scripts, Python, YAML, BibTeX, LaTeX and so on.
//
// The general text format, as format-pandoc is the general markdown format, built on the type of lines
// (@kuraa-writer/text-type: `createTextType`, 0245).
import type { DocumentType } from '@kuraa-writer/format-kit';
import { createTextType, textIcons, type FileRule } from '@kuraa-writer/text-type';

export { dominantEol, parseText, serializeText, textIcons, textSchema, type FileRule } from '@kuraa-writer/text-type';

/** The files the text type opens, and the language each is highlighted as. */
export const textFiles: FileRule[] = [
  { language: 'r', icon: textIcons.code, extensions: ['.R'], names: ['.Rprofile', 'NAMESPACE'], shebang: /\bRscript\b/ },
  { language: 'python', icon: textIcons.code, extensions: ['.py', '.pyw'], shebang: /\bpython[\d.]*\b/ },
  { language: 'julia', icon: textIcons.code, extensions: ['.jl'], shebang: /\bjulia\b/ },
  { language: 'shell', icon: textIcons.shell, extensions: ['.sh', '.bash', '.zsh'], names: ['.bashrc', '.bash_profile', '.zshrc', '.profile'], shebang: /\b(ba|z|da|k)?sh\b/ },
  { language: 'yaml', icon: textIcons.settings, extensions: ['.yml', '.yaml', '.cff'] },
  // Markdown documents have their own types, which win; these apply when they are turned off.
  { language: 'markdown', icon: textIcons.document, extensions: ['.md', '.markdown', '.Rmd', '.qmd'] },
  { language: 'json', icon: textIcons.data, extensions: ['.json', '.jsonc', '.geojson', '.code-workspace'] },
  { language: 'toml', icon: textIcons.settings, extensions: ['.toml'] },
  { language: 'properties', icon: textIcons.settings, extensions: ['.ini', '.cfg', '.conf', '.properties', '.env'], names: ['.Renviron', '.editorconfig', '.npmrc', 'DESCRIPTION'] },
  { language: 'latex', icon: textIcons.latex, extensions: ['.tex', '.sty', '.cls', '.ltx', '.bbx', '.cbx'] },
  { language: 'bibtex', icon: textIcons.references, extensions: ['.bib'] },
  { language: 'xml', icon: textIcons.references, extensions: ['.csl'] },
  { language: 'xml', icon: textIcons.markup, extensions: ['.xml', '.svg', '.xsl', '.opf'] },
  { language: 'html', icon: textIcons.markup, extensions: ['.html', '.htm'] },
  { language: 'css', icon: textIcons.markup, extensions: ['.css'] },
  { language: 'scss', icon: textIcons.markup, extensions: ['.scss'] },
  { language: 'javascript', icon: textIcons.code, extensions: ['.js', '.mjs', '.cjs', '.jsx'], shebang: /\bnode\b/ },
  { language: 'typescript', icon: textIcons.code, extensions: ['.ts', '.mts', '.cts', '.tsx'] },
  { language: 'lua', icon: textIcons.code, extensions: ['.lua'], shebang: /\blua\b/ },
  { language: 'sql', icon: textIcons.code, extensions: ['.sql'] },
  { language: 'stan', icon: textIcons.code, extensions: ['.stan'] },
  { language: 'diff', icon: textIcons.text, extensions: ['.diff', '.patch'] },
  { language: 'dockerfile', icon: textIcons.settings, extensions: ['.dockerfile'], names: ['Dockerfile', 'Containerfile'] },
  { icon: textIcons.data, extensions: ['.csv', '.tsv'] },
  { icon: textIcons.settings, names: ['Makefile', 'makefile', 'GNUmakefile', '.gitignore', '.gitattributes', '.gitmodules', '.Rbuildignore', '.dockerignore', '.nojekyll'], extensions: ['.mk'] },
  {
    extensions: ['.txt', '.text', '.log'],
    names: ['LICENSE', 'LICENCE', 'COPYING', 'AUTHORS', 'NOTICE', 'CITATION'],
  },
];

/**
 * Text files: scripts, data and configuration around the documents, one type
 * for all of them, below the markdown types. The language each file is
 * highlighted as comes from its name (see `textFiles`).
 */
export const textFile = createTextType({
  id: 'text',
  label: 'Text file',
  description: 'Scripts, data and settings files (.R, .py, .csv, .yml, .bib, .tex, …), highlighted by name',
  files: textFiles,
  newFileExtensions: ['.txt'],
  priority: -10,
  icon: textIcons.text,
});

/** Every text type this package defines. */
export const textTypes: DocumentType[] = [textFile];
