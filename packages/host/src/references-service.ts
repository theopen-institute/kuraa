// The core's `references` service (0196 §5, step 10): the person's reference libraries, with their own key, for the
// feature that cites, browses and reads notes with them (the Library). Apart from the routes (reference-routes.ts),
// which the host's HTTP table holds: the host makes this service as it starts, before that table is there.
import type { ReferencesService } from '@kuraa/run-kit';
import type { Host } from './host.js';
import { personReferences } from './references.js';

export const refs = (host: Host) => personReferences((m) => host.log(m));

export const NOT_HERE = 'Reference libraries are reached with your own key, only on the computer running this host, while it is not open to the network.';

/** Why nothing can be searched, where nothing can: not here, no key, or every library switched off. */
export async function whyNone(host: Host): Promise<string> {
  if (!host.options.managePerson) return NOT_HERE;
  const labels = [...host.referenceSources.values()].map((s) => s.label);
  for (const s of host.referenceSources.values()) if (await refs(host).credential(s.id)) return 'Every library your key reaches is switched off, in Settings › Components › Reference libraries.';
  return labels.length ? `Add your ${labels.join(' or ')} key in Settings › Components › Reference libraries to cite from your library.` : 'This host has no reference libraries.';
}

/** The service, for one host: given (Host.coreServices) only where it manages its person. */
export function referencesService(host: Host): ReferencesService {
  return {
    sources: () => [...host.referenceSources.values()].map((s) => ({ id: s.id, label: s.label })),
    opened: async () => (await refs(host).onOpened(host.referenceSources.values())).map((l) => ({ source: { id: l.source.id, label: l.source.label }, info: l.info, library: l.lib })),
    refresh: async (l, o) => {
      const source = host.referenceSources.get(l.source.id);
      if (source) await refs(host).refresh(source, l.library, l.info.id, o?.now ? { now: true } : { background: true });
    },
    problem: (l) => refs(host).problem(l.source.id, l.info.id),
    whyNone: () => whyNone(host),
  };
}
