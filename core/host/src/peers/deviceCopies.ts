// One device, one entry (the iPhone of 21 December): a device that joined a workspace again, a copy made afresh each
// time, leaves the copies before it in the workspace's records, each with a device key of its own. They sign with the
// device's one key, so People listed one phone as five "iPhone"s, and removing one as a duplicate revoked the key they
// share: the phone itself, in use, was removed.
//
// So a person's copies that sign with one key are one device in the list: the copy connected, else the one seen last,
// else the one that said last which key it signs with (a copy made later), with when any of them was last seen and
// synced. This computer's own copies (0138: said apart, never removed from here) and servers' are listed as they are.

/** What is needed of a device in the list to fold its copies. */
export interface CopyOf {
  key: string;
  /** Whose device it is; null: no person's (a server, or not said). */
  person: string | null;
  server: boolean;
  thisComputer: boolean;
  online: boolean;
  lastSeen: number | null;
  lastSynced: number | null;
}

/**
 * The devices with each person's copies signing with one key folded into one (above): `signing`, the key each signs
 * with (null: not known, listed as it is); `said`, when each said so (its latest binding's number or time).
 */
export function oneEachDevice<D extends CopyOf>(devices: readonly D[], signing: (key: string) => string | null, said: (key: string) => number): D[] {
  const groups = new Map<string, D[]>();
  for (const d of devices) {
    const k = signing(d.key);
    if (!k || d.server || d.thisComputer || !d.person) continue;
    const id = `${d.person}\0${k}`;
    groups.set(id, [...(groups.get(id) ?? []), d]);
  }
  // Each copy folded: the one shown in its place, or null where another is shown for it.
  const folded = new Map<string, D | null>();
  for (const copies of groups.values()) {
    if (copies.length < 2) continue;
    const first = [...copies].sort((a, b) => Number(b.online) - Number(a.online) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0) || said(b.key) - said(a.key))[0]!;
    const latest = (get: (d: D) => number | null) => copies.map(get).reduce<number | null>((m, t) => (t === null ? m : m === null ? t : Math.max(m, t)), null);
    for (const d of copies) folded.set(d.key, d === first ? { ...first, lastSeen: latest((c) => c.lastSeen), lastSynced: latest((c) => c.lastSynced) } : null);
  }
  return devices.flatMap((d) => {
    if (!folded.has(d.key)) return [d];
    const one = folded.get(d.key);
    return one ? [one] : [];
  });
}
