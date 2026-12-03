// The keeper of the person's PDF links (0251; pdf-links.ts), one for every workspace a process serves, as their keys
// and pairings are (personReferences, personDevices): its links kept beside their key (`pdf-links.json`, readable only
// by them), never in a workspace. It reaches their devices and libraries through the host that started it last of
// those that manage their person, and a PDF's glyphs through that host's PDF format; it runs while one of them does.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { shownTypeFor } from '@kuraa/kernel';
import type { Host } from './host.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { personDevices } from './devices.js';
import { personReferences } from './references.js';
import { referencesService } from './references-service.js';
import { PdfLinks, type PdfLinkWorld } from './pdf-links.js';

/** The longest a PDF's glyphs may take to read. */
const GLYPHS_MS = 60_000;

/** What the keeper reaches, through a host. */
export function worldOf(host: Host): PdfLinkWorld {
  const refs = personReferences((m) => host.log(m));
  const devs = personDevices((m) => host.log(m), () => host.shown);
  return {
    device: async (id) => {
      const d = host.devices.get(id);
      return d ? devs.connection(d) : null;
    },
    library: async (source, library) => {
      const s = host.referenceSources.get(source);
      const lib = s ? await refs.library(s, library) : null;
      // Its copy as it is now, once it is old: what its files are, and their MD5.
      if (s && lib) await refs.refresh(s, lib, library);
      return lib;
    },
    mayWrite: async (source, library) => {
      const s = host.referenceSources.get(source);
      const label = s?.label ?? source;
      const k = await refs.credential(source);
      if (!s || !k) return `Add your ${label} key first, in Settings › Components › Reference libraries.`;
      const info = k.account.libraries.find((l) => l.id === library);
      if (!info) return `Your ${label} key does not reach that library.`;
      if (!info.write) return `Your ${label} key may not write to ${info.name}: give it write access in ${label}’s settings.`;
      if (!(await refs.marksOn(source, library))) return `Writing your devices’ marks to ${info.name} is off: switch it on in Settings › Components › Reference libraries.`;
      return null;
    },
    glyphs: async (pdf) => {
      const type = shownTypeFor(host.shown.filter((t) => !!t.glyphs), 'linked.pdf');
      if (!type?.glyphs) throw new Error('No format here reads PDFs: the PDF format is off, or not here.');
      return type.glyphs(pdf, { signal: AbortSignal.timeout(GLYPHS_MS) });
    },
    label: (kind, id) => (kind === 'device' ? host.devices.get(id)?.label : host.referenceSources.get(id)?.label) ?? id,
    watch: (onChange) => {
      const stops = [...host.devices.values()].map((d) => devs.onChange(d, onChange));
      stops.push(referencesService(host).watch(onChange));
      return () => {
        for (const stop of stops) stop();
      };
    },
    log: (m) => host.log(m),
  };
}

const keepers = new Map<string, { links: PdfLinks; hosts: Host[] }>();

function keeperFor(host: Host): { links: PdfLinks; hosts: Host[] } {
  const file = join(dirname(personFile()), 'pdf-links.json');
  let k = keepers.get(file);
  if (!k) {
    const store = { read: () => readFile(file, 'utf8').catch(() => null), write: (text: string) => writePrivate(file, text) };
    keepers.set(file, (k = { links: new PdfLinks(store, worldOf(host)), hosts: [] }));
  }
  return k;
}

/** The person's PDF links, for a host that manages its person. */
export function pdfLinks(host: Host): PdfLinks {
  return keeperFor(host).links;
}

/** Kept in step while this host runs (with any other that manages its person). Returns how to stop. */
export function startPdfLinks(host: Host): () => void {
  const k = keeperFor(host);
  k.hosts.push(host);
  k.links.use(worldOf(host));
  k.links.stop();
  k.links.start();
  return () => {
    k.hosts = k.hosts.filter((h) => h !== host);
    k.links.stop();
    const other = k.hosts.at(-1);
    if (other) {
      k.links.use(worldOf(other));
      k.links.start();
    }
  };
}
