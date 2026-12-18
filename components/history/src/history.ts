// The history as people read it: runs of the host's own saves grouped into
// editing sessions, with named versions and merges standing out between them.
import type { DocumentVersion } from '@kuraa-writer/page-kit';

/** Saves this far apart or more start a new session. */
const SESSION_GAP_MS = 2 * 60 * 60 * 1000;

export type HistoryEntry =
  | { kind: 'version'; version: DocumentVersion }
  | { kind: 'session'; id: string; versions: DocumentVersion[] };

/** Group versions (newest first) into entries: consecutive saves close in time become one session. */
export function groupHistory(versions: DocumentVersion[]): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const v of versions) {
    const last = out[out.length - 1];
    if (v.kind === 'autosave') {
      if (last?.kind === 'session') {
        const earliest = last.versions[last.versions.length - 1]!;
        if (Date.parse(earliest.date) - Date.parse(v.date) < SESSION_GAP_MS) {
          last.versions.push(v);
          continue;
        }
      }
      out.push({ kind: 'session', id: v.id, versions: [v] });
    } else out.push({ kind: 'version', version: v });
  }
  // A session of one save is just that save.
  return out.map((e) => (e.kind === 'session' && e.versions.length === 1 ? { kind: 'version', version: e.versions[0]! } : e));
}

/**
 * Everyone who took part in some versions, each once, in order of appearance: whom each credits (0902), its co-authors,
 * else its author, as Sets and Words read them. A change made in the app names its maker as co-author, its author being
 * git's for the device, often a login name rather than anyone's name in the workspace.
 */
export function peopleOf(versions: DocumentVersion[]): string {
  return [...new Set(versions.flatMap((v) => (v.coAuthors.length ? v.coAuthors : [v.author]).map((a) => a.name || a.email)).filter(Boolean))].join(', ');
}

/** The parts of the document a session's saves changed, from their messages ("Edit Notes: Methods, Results (Ada)"). */
export function partsOf(versions: DocumentVersion[]): string[] {
  const parts: string[] = [];
  for (const v of [...versions].reverse()) {
    const m = /^(?:Edit|Create) .*?: (.*?)(?: and \d+ more)?(?: \([^)]*\))?$/.exec(v.subject);
    for (const p of m?.[1]?.split(', ') ?? []) if (p && !parts.includes(p)) parts.push(p);
  }
  return parts;
}
