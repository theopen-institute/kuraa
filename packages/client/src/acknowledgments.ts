// Settings › Acknowledgments (decision 0267): the larger open-source projects the core is built on, by what they do
// in Kuraa; each with its licence and a link to it. What each does here is said in strings.ts
// (S.acknowledgments.about). Kept to the projects a part of the app rests on, not every library: a project added or
// dropped by a change is added or dropped here by it too. A component's are its own (`acknowledges`: Pandoc and
// Typst the renderer's, R its engine's, Mermaid its block renderer's, the emoji picker the editor's manifest's: 0474 …),
// shown beside these while it is loaded. The
// programs last are not part of the app: each runs where it is installed.
//
// In each group, most important first: by how central a project is to what Kuraa is and does (ProseMirror before
// Vue), not by how much of the app it makes up. A component's project the core knows of has its place here too
// (`{ component }`), filled while the component is loaded; one it does not know of comes last in its group.
import { ACKNOWLEDGMENT_GROUPS, type Acknowledgment, type AcknowledgmentGroup } from '@kuraa-writer/kernel/acknowledgments';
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

/** Where a component's project goes, by its name, when the component says it is in this group. */
export interface ComponentPlace {
  component: string;
}

export const ACKNOWLEDGED: { group: AcknowledgedGroup; items: (Acknowledged | ComponentPlace)[] }[] = [
  {
    group: 'editing',
    items: [
      { id: 'prosemirror', name: 'ProseMirror', licence: 'MIT', url: 'https://prosemirror.net' },
      { id: 'codemirror', name: 'CodeMirror', licence: 'MIT', url: 'https://codemirror.net' },
      { id: 'pdfjs', name: 'PDF.js', licence: 'Apache-2.0', url: 'https://mozilla.github.io/pdf.js/' },
      { component: 'Mermaid' },
      { id: 'pdfLib', name: 'pdf-lib', licence: 'MIT', url: 'https://pdf-lib.js.org' },
      { id: 'vue', name: 'Vue', licence: 'MIT', url: 'https://vuejs.org' },
      { id: 'reka', name: 'Reka UI', licence: 'MIT', url: 'https://reka-ui.com' },
      { id: 'dragAndDrop', name: 'Pragmatic drag and drop', licence: 'Apache-2.0', url: 'https://atlassian.design/components/pragmatic-drag-and-drop/' },
      { id: 'lucide', name: 'Lucide', licence: 'ISC', url: 'https://lucide.dev' },
      { component: 'emoji-picker-element' },
    ],
  },
  {
    group: 'together',
    items: [
      { id: 'yjs', name: 'Yjs', licence: 'MIT', url: 'https://yjs.dev' },
      { id: 'libgit2', name: 'libgit2', licence: 'GPL-2.0 with linking exception', url: 'https://libgit2.org' },
      { id: 'hyperswarm', name: 'Hyperswarm and HyperDHT', licence: 'MIT', url: 'https://github.com/holepunchto/hyperswarm' },
      { id: 'libsodium', name: 'libsodium', licence: 'ISC', url: 'https://doc.libsodium.org' },
      { id: 'hocuspocus', name: 'Hocuspocus', licence: 'MIT', url: 'https://hocuspocus.dev' },
      { id: 'opaque', name: 'OPAQUE', licence: 'MIT', url: 'https://github.com/serenity-kit/opaque' },
      { id: 'webauthn', name: 'SimpleWebAuthn', licence: 'MIT', url: 'https://simplewebauthn.dev' },
    ],
  },
  {
    group: 'documents',
    items: [
      { component: 'Pandoc' },
      { component: 'Typst' },
      { id: 'unified', name: 'micromark and mdast', licence: 'MIT', url: 'https://unifiedjs.com' },
      { component: 'MiniSearch' },
      { component: 'Kokoro' },
      { component: 'franc' },
      { component: 're2js' },
    ],
  },
  {
    group: 'fonts',
    items: [
      { id: 'plex', name: 'IBM Plex', licence: 'OFL-1.1', url: 'https://github.com/IBM/plex' },
      { id: 'atkinson', name: 'Atkinson Hyperlegible', licence: 'OFL-1.1', url: 'https://www.brailleinstitute.org/freefont/' },
      { id: 'literata', name: 'Literata', licence: 'OFL-1.1', url: 'https://github.com/googlefonts/literata' },
      { id: 'sourceSerif', name: 'Source Serif', licence: 'OFL-1.1', url: 'https://github.com/adobe-fonts/source-serif' },
      { id: 'charis', name: 'Charis SIL', licence: 'OFL-1.1', url: 'https://software.sil.org/charis/' },
      { id: 'newsreader', name: 'Newsreader', licence: 'OFL-1.1', url: 'https://github.com/productiontype/Newsreader' },
      { id: 'inter', name: 'Inter', licence: 'OFL-1.1', url: 'https://rsms.me/inter/' },
      { id: 'courierPrime', name: 'Courier Prime', licence: 'OFL-1.1', url: 'https://github.com/quoteunquoteapps/CourierPrime' },
      { id: 'dmMono', name: 'DM Mono', licence: 'OFL-1.1', url: 'https://github.com/googlefonts/dm-mono' },
      { id: 'draftingMono', name: 'Drafting Mono', licence: 'OFL-1.1', url: 'https://github.com/indestructible-type/Drafting' },
      { id: 'recursive', name: 'Recursive', licence: 'OFL-1.1', url: 'https://github.com/arrowtype/recursive' },
      { id: 'fontsource', name: 'Fontsource', licence: 'MIT', url: 'https://fontsource.org' },
    ],
  },
  {
    group: 'platform',
    items: [
      { id: 'node', name: 'Node.js', licence: 'MIT', url: 'https://nodejs.org' },
      { id: 'tauri', name: 'Tauri', licence: 'MIT or Apache-2.0', url: 'https://tauri.app' },
      { id: 'bare', name: 'Bare', licence: 'Apache-2.0', url: 'https://github.com/holepunchto/bare' },
    ],
  },
  {
    group: 'programs',
    items: [
      { component: 'R' },
      { id: 'git', name: 'Git', licence: 'GPL-2.0', url: 'https://git-scm.com' },
      { component: 'TinyTeX' },
      { component: 'LibreOffice' },
      { component: 'Podman' },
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
 * The core's projects and the components' (the hub's features and devices, the page's block renderers), in
 * groups: a component's in the place the core keeps for it, or else after the others in its group; a project already
 * shown (by its name) not again.
 */
export function acknowledgmentGroups(components: readonly Acknowledgment[]): { group: AcknowledgedGroup; items: ShownAcknowledgment[] }[] {
  const shown = new Set(ACKNOWLEDGED.flatMap((g) => g.items.flatMap((a) => ('id' in a ? [a.name.toLowerCase()] : []))));
  const fromComponent = (a: Acknowledgment): ShownAcknowledgment => {
    shown.add(a.name.toLowerCase());
    return { key: `component-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: a.name, licence: a.licence, url: a.url, about: a.about };
  };
  const unshown = (group: AcknowledgedGroup, name?: string) =>
    components.find((a) => a.group === group && !shown.has(a.name.toLowerCase()) && (name === undefined || a.name.toLowerCase() === name.toLowerCase()));
  return ACKNOWLEDGMENT_GROUPS.map((group) => {
    const items: ShownAcknowledgment[] = [];
    for (const a of ACKNOWLEDGED.find((g) => g.group === group)?.items ?? []) {
      if ('id' in a) {
        items.push({ key: a.id, name: a.name, licence: a.licence, url: a.url, about: S.acknowledgments.about[a.id] });
        continue;
      }
      const loaded = unshown(group, a.component);
      if (loaded) items.push(fromComponent(loaded));
    }
    for (let a = unshown(group); a; a = unshown(group)) items.push(fromComponent(a));
    return { group, items };
  }).filter((g) => g.items.length);
}
