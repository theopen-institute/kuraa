// TRANSITION(0950, until 0.38): a server's two server-device switches (deviceBackups, deviceCredentials; seatBackups, seatCredentials before 0713) and their flags carried into what it sets for its people
// Before 0950, a server's settings had a switch of the core's for each of two components on its server devices: the
// personal backup (0382) and the kinds of device, the reMarkable (0385). Since, they are components like any other, set
// for its people by its owner (0699, for every server device since 0950). A switch kept off, or its flag given
// (--no-device-backups, --no-device-credentials), is that component set always off; the switch taken out of
// settings.json. Once: done again, it changes nothing.
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { writePrivate } from '@kuraa-writer/host';
import { deviceKinds } from '@kuraa-writer/own-components/node';

/** The personal backup's component (components/sync-git). */
const BACKUP = 'sync-git';
const SWITCHES = { backups: ['deviceBackups', 'seatBackups'], credentials: ['deviceCredentials', 'seatCredentials'] } as const;

async function readJson(file: string): Promise<Record<string, unknown> | null> {
  try {
    const v = JSON.parse(await readFile(file, 'utf8')) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/** The components each switch was, by their ids. */
export const switchedComponents = (): { backups: string[]; credentials: string[] } => ({ backups: [BACKUP], credentials: deviceKinds.map((f) => f.id) });

/**
 * The switches kept off in the server's settings, or given off on its command line, carried: each one's components
 * set always off for its people, where its owner set them no other way; the switches taken out of its settings. What
 * was carried, by component.
 */
export async function carryDeviceSwitches(data: string, flags: { backups?: boolean; credentials?: boolean } = {}, log?: (m: string) => void): Promise<string[]> {
  const settingsFile = join(data, 'settings.json');
  const kept = await readJson(settingsFile);
  const settings = (kept?.settings && typeof kept.settings === 'object' ? kept.settings : {}) as Record<string, unknown>;
  const off = {
    backups: !!flags.backups || SWITCHES.backups.some((k) => settings[k] === false),
    credentials: !!flags.credentials || SWITCHES.credentials.some((k) => settings[k] === false),
  };
  const ids = switchedComponents();
  const carried = [...(off.backups ? ids.backups : []), ...(off.credentials ? ids.credentials : [])];
  if (carried.length) {
    const peopleFile = join(data, 'for-people.json');
    const people = (await readJson(peopleFile)) ?? {};
    const components = { ...((people.components ?? {}) as Record<string, unknown>) };
    const added = carried.filter((id) => !(id in components));
    for (const id of added) components[id] = { on: false, fixed: true };
    if (added.length) {
      await writePrivate(peopleFile, JSON.stringify({ limits: { workspaces: null, bytes: null }, by: null, changed: null, keptFor: {}, ...people, components }));
      log?.(`settings: ${added.join(', ')} set always off for the people using this server, as its server devices kept no ${off.backups && off.credentials ? 'backups or credentials' : off.backups ? 'backups' : 'credentials'} (0950); changed under Your servers › For people using it`);
    }
  }
  const switches: string[] = [...SWITCHES.backups, ...SWITCHES.credentials].filter((k) => k in settings);
  if (kept && switches.length) {
    const rest = Object.fromEntries(Object.entries(settings).filter(([k]) => !switches.includes(k)));
    await writePrivate(settingsFile, `${JSON.stringify({ ...kept, settings: rest }, null, 1)}\n`);
  }
  return carried;
}
