// The person's devices in the page (0181; `CoreHost.devices` until 0298): the service the Devices feature's client half
// offers (`devices.devices`, ./contract), made from its own context and asking its own routes (its workspace part's,
// index.ts; its part for the person's, person-part.ts). A device that synced is told by its person part to every page
// (`{ type: 'changed' }`, FeatureClientContext.onMessage): what shows its marks asks again.
import type { FeatureClientContext, Json } from '@kuraa/feature-kit/client';
import type { CaptureView, DeviceDocument, DeviceLibraryEntry, DeviceMark, DeviceOverview, DevicePages, DeviceService, DeviceView } from './contract.js';

/** A device as its person part lists it (GET paired). */
interface PairedListed {
  id: string;
  label: string;
  account: { name: string; limits?: string } | null;
  send: { formats: string[] } | null;
  writes: boolean | null;
}

const q = encodeURIComponent;

/** Told when the person's settings kept with a credential change here (its settings panel): one set for the page. */
const settingsListeners = new Set<() => void>();

/** Its settings changed (a switch in its panel): whatever its service told of changes looks again. */
export function settingsChanged(): void {
  for (const fn of [...settingsListeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a view failed on a change of settings', e);
    }
  }
}

/** Told of a credential's change, or of its settings'. Returns how to stop. */
function onChanged(ctx: FeatureClientContext, fn: () => void): () => void {
  settingsListeners.add(fn);
  const stop = ctx.onCredentialsChange(fn);
  return () => {
    settingsListeners.delete(fn);
    stop();
  };
}

export function deviceService(ctx: FeatureClientContext): DeviceService {
  const get = async <T>(path: string, o?: { signal?: AbortSignal }) => (await ctx.request('GET', path, undefined, o)) as unknown as T;
  const post = async <T>(path: string, body: object) => (await ctx.request('POST', path, body as Json)) as unknown as T;
  return {
    list: async (): Promise<DeviceView[]> => {
      // None where devices are not paired here (a host open to the network: its person part is not there).
      const r = await get<{ devices: PairedListed[] }>('paired').catch(() => ({ devices: [] as PairedListed[] }));
      return r.devices.filter((d) => d.account && d.send).map((d) => ({ id: d.id, label: d.label, formats: d.send!.formats }));
    },
    send: (device, path, comments) => post<{ name: string; folder: string[]; device: string; inMargin?: number; atEnd?: number }>('send', { device, path, ...(comments ? { comments } : {}) }),
    marks: (path, fresh) => get<{ marks: DeviceMark[]; problems: string[] }>(`marks?path=${q(path)}${fresh ? '&fresh=1' : ''}`),
    captures: async () => (await get<{ captures: CaptureView[] }>('captures')).captures,
    take: (device, id, folder) => post<{ path: string; files: number }>('take', { device, id, folder }),
    link: (device, id, folder) => post<{ path: string; already?: boolean }>('link', { device, id, folder }),
    overview: async (fresh) => (await get<{ devices: DeviceOverview[] }>(`overview${fresh ? '?fresh=1' : ''}`)).devices,
    library: (device) => get<{ entries: DeviceLibraryEntry[]; own: string | null; changes: boolean; linked: string[] }>(`library?device=${q(device)}`),
    makeFolder: (device, parent, name) => post<DeviceLibraryEntry>('library/folder', { device, parent, name }),
    trash: (device, ids) => post<{ trashed: number }>('library/trash', { device, ids }),
    open: async (device, id, o) => {
      const res = await ctx.fetch(`document?device=${q(device)}&id=${q(id)}`, o?.signal ? { signal: o.signal } : {});
      const type = res.headers.get('content-type') ?? '';
      if (type.startsWith('application/json')) return (await res.json()) as DeviceDocument;
      // Its name as the file is given (a feature's route names a file so: 0196, step 10).
      const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? '').replace(/\.epub$/, '');
      return { name, format: type === 'application/pdf' ? 'pdf' : 'epub', blob: await res.blob() };
    },
    pages: (device, id, o) => get<DevicePages | null>(`pages?device=${q(device)}&id=${q(id)}`, o?.signal ? { signal: o.signal } : undefined),
    edit: (device, id, edits) => post<{ version: string; added: string[] }>('edit', { device, id, edits }),
    onMarks: (fn) => ctx.onMessage((m, path) => {
      if (path === null && (m as { type?: unknown } | null)?.type === 'changed') fn();
    }),
    onChange: (fn) => onChanged(ctx, fn),
  };
}
