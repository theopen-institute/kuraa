// Your devices as Settings › You lists them (0433), each browser on a server within its server's row (decision 0533).
//
// Signing in from a browser on a server makes two keys of yours: the seat's, which the server holds and signs your
// edits with (0170, 0174), and the browser's own present key, kept in the browser and unlocked by its passkey (0174,
// 0454). Listed apart, one sign-in looked like two devices, the browser's never seen (it signs only changes to the
// workspace itself). So each browser goes within its seat's row: by your settings' word of which seat it signs in
// through (`browserSeats`, written as the app approves it), or, for one approved before, by its name ("Safari on macOS,
// on field-server") and the seat's ("On field-server"). A browser whose seat is not among your keys stays a row of
// its own.

/** One of your keys as the list has it: a device's, a seat's or a browser's. */
export interface KeyRow {
  key: string;
  name: string;
  /** The names of the devices signing with it, as your workspaces know them. */
  names: string[];
  here: boolean;
  /** Held by a server: a seat (0174). */
  seat: boolean;
  seen: number | null;
}

/** A browser signing in through a seat: its key, its whole name, and its name within the seat's row (without the server). */
export interface BrowserRow {
  key: string;
  name: string;
  label: string;
  seen: number | null;
}

/** A row of your devices: a device, or a seat with the browsers signing in through it. */
export interface DeviceRow extends KeyRow {
  browsers: BrowserRow[];
}

/** The server a seat is on, from its name ("On field-server"), or null. */
const serverOf = (seat: KeyRow): string | null => {
  for (const n of [seat.name, ...seat.names]) if (n.startsWith('On ') && n.length > 3) return n.slice(3);
  return null;
};

/**
 * Your keys as rows (in the order given), each browser within the row of the seat it signs in through: `seats`, your
 * settings' word, first; else its name ending ", on <server>" and exactly one seat on that server.
 */
export function devicesWithBrowsers(keys: KeyRow[], seats: Record<string, string> = {}): DeviceRow[] {
  const seatRows = new Map(keys.filter((k) => k.seat).map((k) => [k.key, k]));
  const within = new Map<string, KeyRow>();
  for (const k of keys) {
    if (k.seat || k.here) continue;
    const said = seatRows.get(seats[k.key] ?? '');
    const byName = said ? null : [...seatRows.values()].filter((s) => {
      const server = serverOf(s);
      return !!server && k.name.endsWith(`, on ${server}`);
    });
    const seat = said ?? (byName?.length === 1 ? byName[0] : null);
    if (seat) within.set(k.key, seat);
  }
  const rows: DeviceRow[] = [];
  for (const k of keys) {
    if (within.has(k.key)) continue;
    const browsers = keys.filter((b) => within.get(b.key)?.key === k.key).map((b): BrowserRow => {
      const server = serverOf(k);
      const suffix = server ? `, on ${server}` : null;
      return { key: b.key, name: b.name, label: suffix && b.name.endsWith(suffix) && b.name.length > suffix.length ? b.name.slice(0, -suffix.length) : b.name, seen: b.seen };
    });
    const seen = [k.seen, ...browsers.map((b) => b.seen)].reduce<number | null>((a, s) => (s === null ? a : a === null ? s : Math.max(a, s)), null);
    rows.push({ ...k, seen, browsers });
  }
  return rows;
}
