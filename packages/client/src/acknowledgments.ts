// Settings › Acknowledgments (decision 0267): the larger open-source projects the core is built on, by what they do
// in Kuraa; each with its licence and a link to it. What each does here is said in strings.ts
// (S.acknowledgments.about). Kept to the projects a part of the app rests on, not every library: a project added or
// dropped by a change is added or dropped here by it too. A component's are its own (`acknowledges`: Pandoc and
// Typst the renderer's, R its engine's, Mermaid its block renderer's …), shown beside these while it is loaded. The
// programs last are not part of the app: each runs where it is installed.
import { ACKNOWLEDGMENT_GROUPS, type Acknowledgment, type AcknowledgmentGroup } from '@kuraa/kernel';
import { S } from './strings.js';

export type AcknowledgedId = keyof typeof S.acknowledgments.about;
export type AcknowledgedGroup = AcknowledgmentGroup;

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
      { id: 'pdfjs', name: 'PDF.js', licence: 'Apache-2.0', url: 'https://mozilla.github.io/pdf.js/' },
      { id: 'pdfLib', name: 'pdf-lib', licence: 'MIT', url: 'https://pdf-lib.js.org' },
    ],
  },
  {
    group: 'fonts',
    items: [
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
      { id: 'unified', name: 'micromark and mdast', licence: 'MIT', url: 'https://unifiedjs.com' },
      { id: 'franc', name: 'franc', licence: 'MIT', url: 'https://github.com/wooorm/franc' },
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
    ],
  },
];

/** A project as Settings shows it: the core's, or a component's in its own words. */
export interface ShownAcknowledgment {
  /** The core's id, or `component-` and its name, lower case, for a component's (its test id). */
  key: string;
  name: string;
  licence: string;
  url: string;
  about: string;
}

/**
 * The core's projects and the components' (the hub's run components and features, the page's block renderers), in
 * groups: a component's after the core's in its group, and a project already shown (by its name) not again.
 */
export function acknowledgmentGroups(components: readonly Acknowledgment[]): { group: AcknowledgedGroup; items: ShownAcknowledgment[] }[] {
  const shown = new Set(ACKNOWLEDGED.flatMap((g) => g.items.map((a) => a.name.toLowerCase())));
  return ACKNOWLEDGMENT_GROUPS.map((group) => {
    const core = ACKNOWLEDGED.find((g) => g.group === group)?.items ?? [];
    const items: ShownAcknowledgment[] = core.map((a) => ({ key: a.id, name: a.name, licence: a.licence, url: a.url, about: S.acknowledgments.about[a.id] }));
    for (const a of components) {
      if (a.group !== group || shown.has(a.name.toLowerCase())) continue;
      shown.add(a.name.toLowerCase());
      items.push({ key: `component-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: a.name, licence: a.licence, url: a.url, about: a.about });
    }
    return { group, items };
  }).filter((g) => g.items.length);
}
