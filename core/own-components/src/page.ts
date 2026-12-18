// Kuraa's own components' page halves (0841), for the page (mountApp): each format's, which carries its type; each
// other component's by its id; each block renderer's. A page half is its manifest's `page` module's default export.
import { isFormat, type BlockRenderer } from '@kuraa-writer/format-kit';
import type { FormatType } from '@kuraa-writer/kernel';
import type { Page } from '@kuraa-writer/page-kit';
import type { EditorFormat } from '@kuraa-writer/prosemirror-kit';
import { manifests } from '../made/manifests.js';
import { pages } from '../made/page.js';
import { isFormatManifest, providerOf } from './manifest.js';
import { placed } from './order.js';

export { standardFormatManifests, standardManifests } from './index.js';

const own = placed(pages.map(({ folder, page }) => {
  const manifest = manifests.find((m) => m.folder === folder)?.manifest;
  if (!manifest) throw new Error(`own components: ${folder} has a page half but no manifest among those made`);
  return { manifest, page };
}), (x) => x.manifest.id);

/** The formats' page halves (0428 §1): what each does in the page, its editor or view module and the neutral members. */
export const standardPages: EditorFormat[] = own.filter(({ manifest }) => isFormatManifest(manifest)).flatMap(({ manifest, page }) => {
  const items = Array.isArray(page) ? (page as unknown[]) : [page];
  if (!items.every(isFormat)) throw new Error(`own components: ${manifest.id}'s page half is no format, though its manifest requires kuraa.format`);
  return items as EditorFormat[];
});

/** The formats' types, as their page halves carry them. */
export const standardTypes: FormatType[] = standardPages.map((f) => f.type);

/** The other components' page halves, by their ids: the block renderers' aside. */
export const standardFeatureClients: Record<string, Page> = Object.fromEntries(
  own.filter(({ manifest }) => !isFormatManifest(manifest) && providerOf(manifest) !== 'block').map(({ manifest, page }) => [manifest.id, page as Page]),
);

/** The block renderers (kuraa.block), each with the component it is: drawn in the page. */
export const standardBlocks: { renderer: BlockRenderer; component: string }[] = own
  .filter(({ manifest }) => providerOf(manifest) === 'block')
  .map(({ manifest, page }) => ({ renderer: page as BlockRenderer, component: manifest.id }));
