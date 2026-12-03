// Settings › Acknowledgments (decision 0267): the larger open-source projects Kuraa is built on, by what they do in
// it; each with its licence and a link to it. What each does here is said in strings.ts (S.acknowledgments.about).
// Kept to the projects a part of the app rests on, not every library: a project added or dropped by a change is
// added or dropped here by it too. The programs last are not part of the app: each runs where it is installed.
import type { S } from './strings.js';

export type AcknowledgedId = keyof typeof S.acknowledgments.about;
export type AcknowledgedGroup = keyof typeof S.acknowledgments.groups;

export interface Acknowledged {
  id: AcknowledgedId;
  name: string;
  /** As its project states it (SPDX where it has one). */
  licence: string;
  url: string;
}

export const ACKNOWLEDGED: { group: AcknowledgedGroup; items: Acknowledged[] }[] = [
  {
    group: 'editing',
    items: [
      { id: 'vue', name: 'Vue', licence: 'MIT', url: 'https://vuejs.org' },
      { id: 'reka', name: 'Reka UI', licence: 'MIT', url: 'https://reka-ui.com' },
      { id: 'prosemirror', name: 'ProseMirror', licence: 'MIT', url: 'https://prosemirror.net' },
      { id: 'codemirror', name: 'CodeMirror', licence: 'MIT', url: 'https://codemirror.net' },
      { id: 'dragAndDrop', name: 'Pragmatic drag and drop', licence: 'Apache-2.0', url: 'https://atlassian.design/components/pragmatic-drag-and-drop/' },
      { id: 'mermaid', name: 'Mermaid', licence: 'MIT', url: 'https://mermaid.js.org' },
      { id: 'pdfjs', name: 'PDF.js', licence: 'Apache-2.0', url: 'https://mozilla.github.io/pdf.js/' },
      { id: 'pdfLib', name: 'pdf-lib', licence: 'MIT', url: 'https://pdf-lib.js.org' },
      { id: 'plex', name: 'IBM Plex', licence: 'OFL-1.1', url: 'https://github.com/IBM/plex' },
      { id: 'atkinson', name: 'Atkinson Hyperlegible', licence: 'OFL-1.1', url: 'https://www.brailleinstitute.org/freefont/' },
      { id: 'courierPrime', name: 'Courier Prime', licence: 'OFL-1.1', url: 'https://github.com/quoteunquoteapps/CourierPrime' },
      { id: 'literata', name: 'Literata', licence: 'OFL-1.1', url: 'https://github.com/googlefonts/literata' },
      { id: 'sourceSerif', name: 'Source Serif', licence: 'OFL-1.1', url: 'https://github.com/adobe-fonts/source-serif' },
      { id: 'charis', name: 'Charis SIL', licence: 'OFL-1.1', url: 'https://software.sil.org/charis/' },
      { id: 'newsreader', name: 'Newsreader', licence: 'OFL-1.1', url: 'https://github.com/productiontype/Newsreader' },
      { id: 'inter', name: 'Inter', licence: 'OFL-1.1', url: 'https://rsms.me/inter/' },
      { id: 'fontsource', name: 'Fontsource', licence: 'MIT', url: 'https://fontsource.org' },
    ],
  },
  {
    group: 'together',
    items: [
      { id: 'yjs', name: 'Yjs', licence: 'MIT', url: 'https://yjs.dev' },
      { id: 'hocuspocus', name: 'Hocuspocus', licence: 'MIT', url: 'https://hocuspocus.dev' },
      { id: 'libgit2', name: 'libgit2', licence: 'GPL-2.0 with linking exception', url: 'https://libgit2.org' },
      { id: 'hyperswarm', name: 'Hyperswarm and HyperDHT', licence: 'MIT', url: 'https://github.com/holepunchto/hyperswarm' },
      { id: 'libsodium', name: 'libsodium', licence: 'ISC', url: 'https://doc.libsodium.org' },
      { id: 'opaque', name: 'OPAQUE', licence: 'MIT', url: 'https://github.com/serenity-kit/opaque' },
      { id: 'webauthn', name: 'SimpleWebAuthn', licence: 'MIT', url: 'https://simplewebauthn.dev' },
    ],
  },
  {
    group: 'documents',
    items: [
      { id: 'pandoc', name: 'Pandoc', licence: 'GPL-2.0-or-later', url: 'https://pandoc.org' },
      { id: 'typst', name: 'Typst', licence: 'Apache-2.0', url: 'https://github.com/typst/typst' },
      { id: 'unified', name: 'micromark and mdast', licence: 'MIT', url: 'https://unifiedjs.com' },
      { id: 'minisearch', name: 'MiniSearch', licence: 'MIT', url: 'https://lucaong.github.io/minisearch/' },
      { id: 'franc', name: 'franc', licence: 'MIT', url: 'https://github.com/wooorm/franc' },
      { id: 'kokoro', name: 'Kokoro', licence: 'Apache-2.0', url: 'https://huggingface.co/hexgrad/Kokoro-82M' },
    ],
  },
  {
    group: 'platform',
    items: [
      { id: 'tauri', name: 'Tauri', licence: 'MIT or Apache-2.0', url: 'https://tauri.app' },
      { id: 'node', name: 'Node.js', licence: 'MIT', url: 'https://nodejs.org' },
      { id: 'bare', name: 'Bare', licence: 'Apache-2.0', url: 'https://github.com/holepunchto/bare' },
    ],
  },
  {
    group: 'programs',
    items: [
      { id: 'git', name: 'Git', licence: 'GPL-2.0', url: 'https://git-scm.com' },
      { id: 'r', name: 'R', licence: 'GPL-2.0 or GPL-3.0', url: 'https://www.r-project.org' },
      { id: 'tinytex', name: 'TinyTeX', licence: 'MIT, with TeX Live’s free licences', url: 'https://yihui.org/tinytex/' },
      { id: 'libreoffice', name: 'LibreOffice', licence: 'MPL-2.0', url: 'https://www.libreoffice.org' },
      { id: 'podman', name: 'Podman', licence: 'Apache-2.0', url: 'https://podman.io' },
    ],
  },
];
