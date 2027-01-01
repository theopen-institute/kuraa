// The person's devices in the page (0181; `CoreHost.devices` until 0298): the service the Devices feature's page part
// offers (`devices.devices`, ./contract), made from its own context and asking its own routes (its workspace part's,
// index.ts; its part for the person's, person-part.ts). A device that synced is told by its person part to every page
// (`{ type: 'changed' }`, PageContext.onMessage): what shows its marks asks again.
import type { PageContext } from '@kuraa-writer/page-kit';
import type { DeviceDocument, DeviceLibraryEntry, DevicePageEdit, DevicePages, DeviceService, DeviceView } from './contract.js';
import { CAPTURES, DOCUMENT, EDIT, FILE_PART_BYTES, FOLDER_LINK, FOLDER_LINKS, FOLDER_UNLINK, LIBRARY, LIBRARY_FILE, LIBRARY_FOLDER, LIBRARY_MOVE, LIBRARY_RENAME, LIBRARY_RESTORE, LIBRARY_TRASH, LINK, MARKS, OVERVIEW, PAGES, PAIRED, SEND, TAKE } from './routes.js';

/** What is said where a file sent in parts came to nothing. */
const NOT_ADDED = 'The file was not added. Add it again.';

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
function onChanged(ctx: PageContext, fn: () => void): () => void {
  settingsListeners.add(fn);
  const stop = ctx.onCredentialsChange(fn);
  return () => {
    settingsListeners.delete(fn);
    stop();
  };
}

export function deviceService(ctx: PageContext): DeviceService {
  const signal = (o?: { signal?: AbortSignal }) => (o?.signal ? { signal: o.signal } : {});
  return {
    list: async (): Promise<DeviceView[]> => {
      // None where devices are not paired here (a host open to the network: its person part is not there).
      const r = await ctx.route(PAIRED).catch(() => ({ devices: [] }));
      return r.devices.flatMap((d) => (d.account && d.send ? [{ id: d.id, label: d.label, formats: d.send.formats }] : []));
    },
    send: (device, path, comments) => ctx.route(SEND, { body: { device, path, ...(comments ? { comments } : {}) } }),
    marks: (path, fresh) => ctx.route(MARKS, { query: { path, ...(fresh ? { fresh: '1' as const } : {}) } }),
    captures: async () => (await ctx.route(CAPTURES)).captures,
    take: (device, id, folder) => ctx.route(TAKE, { body: { device, id, folder } }),
    link: (device, id, folder) => ctx.route(LINK, { body: { device, id, folder } }),
    overview: async (fresh) => (await ctx.route(OVERVIEW, { query: fresh ? { fresh: '1' } : {} })).devices,
    library: (device) => ctx.route(LIBRARY, { query: { device } }),
    makeFolder: (device, parent, name) => ctx.route(LIBRARY_FOLDER, { body: { device, parent, name } }),
    trash: (device, ids) => ctx.route(LIBRARY_TRASH, { body: { device, ids } }),
    restore: (device, ids) => ctx.route(LIBRARY_RESTORE, { body: { device, ids } }),
    move: (device, ids, parent) => ctx.route(LIBRARY_MOVE, { body: { device, ids, parent } }),
    rename: (device, id, name) => ctx.route(LIBRARY_RENAME, { body: { device, id, name } }),
    addFile: async (device, parent, name, file) => {
      const query = { device, parent, name };
      const bytes = file instanceof Blob ? file : new Blob([file as Uint8Array<ArrayBuffer>]);
      let added: DeviceLibraryEntry | null = null;
      if (bytes.size <= FILE_PART_BYTES) added = await ctx.route(LIBRARY_FILE, { query, body: bytes });
      else {
        const upload = crypto.randomUUID();
        for (let start = 0; start < bytes.size; start += FILE_PART_BYTES) added = await ctx.route(LIBRARY_FILE, { query: { ...query, upload, start, size: bytes.size }, body: bytes.slice(start, start + FILE_PART_BYTES) });
      }
      if (!added) throw new Error(NOT_ADDED);
      return added;
    },
    folderLinks: async () => (await ctx.route(FOLDER_LINKS)).links,
    linkFolder: (device, folder, path) => ctx.route(FOLDER_LINK, { body: { device, folder, path } }),
    unlinkFolder: async (path) => void (await ctx.route(FOLDER_UNLINK, { body: { path } })),
    open: async (device, id, o) => {
      const res = await ctx.route(DOCUMENT, { query: { device, id }, ...signal(o) });
      const type = res.headers.get('content-type') ?? '';
      if (type.startsWith('application/json')) return (await res.json()) as DeviceDocument;
      // Its name as the file is given (a feature's route names a file so: 0196, step 10).
      const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? '').replace(/\.epub$/, '');
      return { name, format: type === 'application/pdf' ? 'pdf' : 'epub', blob: await res.blob() };
    },
    pages: async (device, id, o) => (await ctx.route(PAGES, { query: { device, id }, ...signal(o) })) as DevicePages | null,
    edit: (device, id, edits: DevicePageEdit[]) => ctx.route(EDIT, { body: { device, id, edits } }),
    onMarks: (fn) => ctx.onMessage((m, path) => {
      if (path === null && (m as { type?: unknown } | null)?.type === 'changed') fn();
    }),
    onChange: (fn) => onChanged(ctx, fn),
  };
}
