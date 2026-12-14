// Your devices as Settings › You lists them (0433), each browser on a server within its server's row (decision 0533).
//
// Signing in from a browser on a server makes two keys of yours: the server device's, which the server holds and signs your
// edits with (0170, 0174), and the browser's own present key, kept in the browser and unlocked by its passkey (0174,
// 0454). Listed apart, one sign-in looked like two devices, the browser's never seen (it signs only changes to the
// workspace itself). So each browser goes within its server device's row: by your settings' word of which server device it signs in
// through (`browserServers`, written as the app approves it), or, for one approved before, by its name ("Safari on macOS,
// on field-server") and the server device's ("On field-server"). A browser whose server device is not among your keys stays a row of
// its own.

/** One of your keys as the list has it: a device's, a server device's or a browser's. */
export interface KeyRow {
  key: string;
  name: string;
  /** The names of the devices signing with it, as your workspaces know them. */
  names: string[];
  here: boolean;
  /** Held by a server: a server device (0174). */
  serverDevice: boolean;
  seen: number | null;
  /** Added before Kuraa 0.29 (addedBefore): in none of your workspaces, so removed and added again (0727). */
  before?: boolean;
}

/**
 * A key of yours vouched for before statements (0702: its vouch names no box key), as your workspaces say: since 0712
 * step 5 a member of none of them, your settings among them, so it can only be removed and added again by words (0727).
 * Never this device, nor a server device, as the list of 0723 had it.
 */
export const addedBefore = (k: { thisComputer: boolean; held?: boolean; stated?: boolean }): boolean => !k.thisComputer && !k.held && k.stated === false;

/**
 * The device keeping your identity, by its signing key (0454): this one where it has the key, else the one your settings
 * name (`said`, written by the holder). Your settings naming this device while it has not the key (0748: written when it
 * had it, and not yet told where it went, or the key gone from its key store) name no one: `goneHere` then, and the key
 * not known.
 */
export function identityHolder(o: { keyHere: boolean; signing: string; said: string | null }): { key: string | null; goneHere: boolean } {
  if (o.keyHere) return { key: o.signing, goneHere: false };
  if (o.said !== null && o.said === o.signing) return { key: null, goneHere: true };
  return { key: o.said, goneHere: false };
}

/** A browser signing in through a server device: its key, its whole name, and its name within the server device's row (without the server). */
export interface BrowserRow {
  key: string;
  name: string;
  label: string;
  seen: number | null;
}

/** A row of your devices: a device, or a server device with the browsers signing in through it. */
export interface DeviceRow extends KeyRow {
  browsers: BrowserRow[];
}

/** The server a server device is on, from its name ("On field-server"), or null. */
const serverOf = (serverDevice: KeyRow): string | null => {
  for (const n of [serverDevice.name, ...serverDevice.names]) if (n.startsWith('On ') && n.length > 3) return n.slice(3);
  return null;
};

/**
 * Your keys as rows (in the order given), each browser within the row of the server device it signs in through: `server devices`, your
 * settings' word, first; else its name ending ", on <server>" and exactly one server device on that server.
 */
export function devicesWithBrowsers(keys: KeyRow[], serverDevices: Record<string, string> = {}): DeviceRow[] {
  const serverDeviceRows = new Map(keys.filter((k) => k.serverDevice).map((k) => [k.key, k]));
  const within = new Map<string, KeyRow>();
  for (const k of keys) {
    if (k.serverDevice || k.here) continue;
    const said = serverDeviceRows.get(serverDevices[k.key] ?? '');
    const byName = said ? null : [...serverDeviceRows.values()].filter((s) => {
      const server = serverOf(s);
      return !!server && k.name.endsWith(`, on ${server}`);
    });
    const serverDevice = said ?? (byName?.length === 1 ? byName[0] : null);
    if (serverDevice) within.set(k.key, serverDevice);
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
