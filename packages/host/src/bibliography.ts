// The workspace's own bibliography moved into .kuraa (0195). Until then, citing
// from a reference library (0177) wrote its entries into references.json at the
// workspace's top, shown among the documents, and named that file in the header
// of each document that cited. Now the entries are in .kuraa/references.json,
// which every document reads and no header names.
//
// A references.json at the top that is Kuraa's (every entry says the library it
// came from: `custom.<source>`) is moved there, its entries merged in where one
// is there already (cited since on a device of an older version), and the
// headers that name it no longer do: in one commit, as the codebook moved into
// .kuraa (0082). Left as it is: one of anyone's own (an entry from no library);
// one whose key is taken there by another item (a key once written never
// changes, so neither can give way); one this device may not change. A document
// this device may not change keeps naming it.
import { existsSync } from 'node:fs';
import { lstat, readFile, rm } from 'node:fs/promises';
import { bibliographyPaths } from '@kuraa/format-pandoc';
import { workspacePath } from '@kuraa/kernel';
import type { CslItem } from '@kuraa/run-kit';
import type { Host } from './host.js';
import { DEFAULT_BIBLIOGRAPHY, entriesText, readEntries, TOP_BIBLIOGRAPHY } from './references.js';

/** The address at a source of the item an entry was cited from (`custom.<source>`), if it says. */
function citedAs(e: CslItem, source: string): string | null {
  const v = (e.custom as Record<string, unknown> | undefined)?.[source];
  return typeof v === 'string' ? v : null;
}

/** The entries of a top-level bibliography merged into the workspace's own; null where a key is another item's there. */
export function mergedInto(own: CslItem[], top: CslItem[], sources: string[]): CslItem[] | null {
  const byKey = new Map(own.map((e) => [String(e.id), e]));
  const out = [...own];
  for (const e of top) {
    const have = byKey.get(String(e.id));
    if (!have) {
      out.push(e);
      byKey.set(String(e.id), e);
      continue;
    }
    // The same key: the same item (cited on both sides), or a key neither can give up.
    if (!sources.some((s) => citedAs(have, s) !== null && citedAs(have, s) === citedAs(e, s))) return null;
  }
  return out;
}

/** Whether a bibliography is Kuraa's: entries, each cited from one of the libraries this host knows. */
export function isKuraas(entries: CslItem[], sources: string[]): boolean {
  return entries.length > 0 && entries.every((e) => sources.some((s) => citedAs(e, s) !== null));
}

/** A header's bibliographies without those that are `path` (written relative to the document at `doc`); null where none is. */
export function withoutBibliography(fields: Record<string, unknown>, doc: string, path: string): { bibliography: unknown } | null {
  const named = bibliographyPaths(fields);
  const kept = named.filter((p) => workspacePath(doc, p) !== path);
  if (kept.length === named.length) return null;
  return { bibliography: kept.length === 0 ? null : Array.isArray(fields.bibliography) ? kept : kept[0] };
}

/**
 * The workspace's top-level references.json, where it is Kuraa's, moved into .kuraa and named in no header (0195).
 * Never throws: what stops it is logged, and everything is left as it was.
 */
export async function moveBibliography(host: Host): Promise<void> {
  const sources = [...host.referenceSources.keys()];
  if (!sources.length || !existsSync(host.resolvePath(TOP_BIBLIOGRAPHY, { link: 'self' }))) return;
  try {
    await host.serial(async () => {
      const topText = await textIfFile(host, TOP_BIBLIOGRAPHY);
      if (topText === null) return;
      let top: CslItem[];
      try {
        top = readEntries(topText, TOP_BIBLIOGRAPHY);
      } catch {
        return; // not a bibliography as it stands: anyone's own, or a hand edit to put right first
      }
      if (!isKuraas(top, sources)) return;
      if (host.peers) {
        for (const p of [TOP_BIBLIOGRAPHY, DEFAULT_BIBLIOGRAPHY]) if (!(await host.peers.access(p)).canWrite) return;
      }
      await host.requireWritable();
      const ownText = await textIfFile(host, DEFAULT_BIBLIOGRAPHY);
      const merged = mergedInto(ownText === null ? [] : readEntries(ownText, DEFAULT_BIBLIOGRAPHY), top, sources);
      if (!merged) return host.log(`${TOP_BIBLIOGRAPHY} not moved into .kuraa: a key in it is another item's in ${DEFAULT_BIBLIOGRAPHY}`);

      const finish = async () => {
        const changed: string[] = [];
        for (const doc of await host.listFiles()) {
          const header = host.typeFor(doc)?.header;
          if (!header || doc === TOP_BIBLIOGRAPHY || doc.startsWith('.kuraa/')) continue;
          const text = await textIfFile(host, doc);
          const fields = text === null ? null : header.read(text);
          const next = fields && withoutBibliography(fields, doc, TOP_BIBLIOGRAPHY);
          if (!next) continue;
          if (host.peers && !(await host.peers.access(doc)).canWrite) continue;
          try {
            if (await host.changeText(doc, (t) => header.write(t, next))) changed.push(doc);
          } catch (e) {
            host.log(`${doc} still names ${TOP_BIBLIOGRAPHY}: ${(e as Error).message}`);
          }
        }
        await host.dropRoom(TOP_BIBLIOGRAPHY);
        await rm(host.resolvePath(TOP_BIBLIOGRAPHY, { link: 'self' }), { force: true, maxRetries: 5 });
        return host.commitPaths([TOP_BIBLIOGRAPHY, DEFAULT_BIBLIOGRAPHY, ...changed], `Move ${TOP_BIBLIOGRAPHY} into .kuraa, read with every document (0195)`);
      };
      if (ownText === null) await host.makeFiles([{ path: DEFAULT_BIBLIOGRAPHY, abs: host.resolvePath(DEFAULT_BIBLIOGRAPHY), data: entriesText(merged) }], finish);
      else {
        await host.changeText(DEFAULT_BIBLIOGRAPHY, (t) => (merged.length === readEntries(t, DEFAULT_BIBLIOGRAPHY).length ? t : entriesText(merged)));
        await finish();
      }
    });
  } catch (e) {
    host.log(`${TOP_BIBLIOGRAPHY} not moved into .kuraa: ${(e as Error).message}`);
  }
}

/** A workspace file's text; null where there is no plain file (never through a link: 0037). */
async function textIfFile(host: Host, path: string): Promise<string | null> {
  const abs = host.resolvePath(path, { link: 'self' });
  const st = await lstat(abs).catch(() => null);
  return st?.isFile() ? readFile(abs, 'utf8') : null;
}
