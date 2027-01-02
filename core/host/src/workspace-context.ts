// A workspace part's context (0082, 0417): what a feature's part for the workspace is given, the base it shares with a
// person part's (componentBase, 0613 2G) and what is the workspace's alone: reading its files, writing only its own
// (this host's person's beside documents, and those it declares), moving, renaming and deleting as its manifest says it
// may (0417 §9), its settings, the rooms' clients told, what happened told after it happened. Out of features.ts (0613 2F).
import { lstat } from 'node:fs/promises';
import { documentOfFiles, inAppFolder } from '@kuraa-writer/kernel';
import { KEPT_NAME, companionFolder, documentOf, ownFile, ownerOf, type DataMessage, type DeviceDataShelf, type FeatureSettings, type Json, type PublishedData, type WorkspaceContext } from '@kuraa-writer/host-kit';
import type { HookBus, HookEvent } from './hook-bus.js';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { featureCacheDir } from './computer-cache.js';
import { CORE_STORED, asStored, editablePath, featurePath, isCoreFile, isFoldersOwn, nameMatches, pathMatches } from './feature-paths.js';
import { keptInWorkspace, present, readPlain, utf8OrNull } from './feature-disk.js';
import type { KnownFeature } from './feature-shape.js';
import { componentBase, type ComponentPort } from './component-base.js';
import type { PartLife } from './part-lifetime.js';
import type { Turn } from './base/serial.js';
import type { FeaturePort, HostFeatures } from './features.js';

/**
 * A shelf whose listeners a feature added are stopped as it closes, whether it stops them or not; what it publishes or
 * sends refused once it has (1000 K5).
 */
function trackedShelf(shelf: DeviceDataShelf, life: PartLife): DeviceDataShelf {
  const tracked = <A extends unknown[]>(add: (...a: A) => () => void) => (...a: A) => life.kept(add(...a));
  return {
    id: shelf.id,
    publish: (files) => {
      life.live();
      return shelf.publish(files);
    },
    mine: () => shelf.mine(),
    others: () => shelf.others(),
    read: (oids) => shelf.read(oids),
    members: () => shelf.members(),
    whose: (device, paths) => shelf.whose(device, paths),
    send: (message, path) => {
      life.live();
      return shelf.send(message, path);
    },
    sendTo: (device, message) => {
      life.live();
      return shelf.sendTo(device, message);
    },
    onOpened: tracked((fn: (device: string, path: string) => void) => shelf.onOpened(fn)),
    onTaken: tracked((fn: (d: PublishedData) => void) => shelf.onTaken(fn)),
    onGone: tracked((fn: (key: string) => void) => shelf.onGone(fn)),
    onReady: tracked((fn: () => void) => shelf.onReady(fn)),
    onMessage: tracked((fn: (from: string, m: DataMessage) => void) => shelf.onMessage(fn)),
    onDisconnected: tracked((fn: (key: string) => void) => shelf.onDisconnected(fn)),
  };
}

/**
 * A workspace part's context, in its part's `life` (part-lifetime.ts): once the part has closed (1000 K5), what would
 * change the workspace or reach beyond it refuses, checked again in its turn where it waits for one, so that a round
 * under way as the feature goes off commits nothing; what it listens to is its own, stopped as it closes.
 */
export function contextFor(features: HostFeatures, port: FeaturePort, base: ComponentPort, f: KnownFeature, busOf: () => HookBus, life: PartLife): WorkspaceContext {
  const { live, kept } = life;
  /** A workspace path a feature names, to rename or delete (0465): refused where it is none, the repository's, or the core's own. */
  const workspaceFile = (given: string) => {
    const p = featurePath(given);
    if (p === null) throw new HttpError(400, `${given} is not a file in the workspace`);
    if (/^\.git(\/|$)/.test(p) || isCoreFile(p) || inAppFolder(p)) throw new HttpError(403, `${f.label} may not change ${p}`);
    return p;
  };
  // What it may do (0417 §9), as its manifest says: anything else refused, saying which entry it needs.
  const may = (entry: string, doing: string) => {
    if (!features.pointsOf(f.id).may.includes(entry)) throw new NotAllowed(`The feature ${f.id} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
  };
  // Its own: this host's person's own files beside documents, and the files it declares.
  // Its own: called with a path as featurePath gives it, checked as the host will write it.
  const own = (path: string) => {
    const doc = documentOf(path, f.companions ?? []);
    if (doc !== null) return features.person() && ownerOf(path) === features.person() ? { doc } : null;
    // Never the core's (its files in .kuraa/, a folder's order), nor what is kept beside a document by any other
    // feature, whatever it declares or a name of its matches (0189: `*.json`).
    const stored = asStored(path);
    if (CORE_STORED.has(stored) || isFoldersOwn(stored) || features.documentOf(path) !== null) return null;
    if ((f.files?.(features.settings(f.id)) ?? []).some((p) => pathMatches(p, path))) return { doc: null };
    // A file by its name, wherever it is (0088).
    const name = path.slice(path.lastIndexOf('/') + 1);
    return (f.names ?? []).some((n) => nameMatches(n, name)) ? { doc: null } : null;
  };
  /** One of its own files written (null: removed) and committed, saying what it changed; `doc`: the document it is beside. */
  const writeOwn = async (turn: Turn, path: string, doc: string | null, before: string | null, text: string | null, by: Parameters<FeaturePort['commitPaths']>[3]) => {
    const message = features.describe([{ path, before, after: text }])[0] ?? `${text === null ? 'Remove' : before === null ? 'Add' : 'Change'} ${path}`;
    if (text === null) await features.removeOwn(path);
    else await port.writeAtomic(port.resolvePath(path), text);
    // A new file of its own that is no document's: where its folder's, or its document's, files go (0938, 1b), not
    // onto the workspace's own branch whoever reads its folder.
    const space = doc !== null ? port.spaceOf(doc) : text !== null && before === null ? await port.spaceForNewFile(path) : null;
    if (text !== null && doc !== null && space && port.spaceOf(path) === null) await port.commitBeside(turn, space, path, message);
    else if (text !== null && before === null && space && port.spaceOf(path) !== space) await port.commitIntoSpace(turn, space, [path], message);
    else await port.commitPaths(turn, [path], message, by);
  };
  return {
    // What a person part is given too (0613 2G): services, contributions, downloads, credentials, the network,
    // notices, the budget, clocks and queues.
    ...componentBase(f, base, life),
    settings: () => features.settings(f.id),
    onSettings: (fn) => kept(busOf().on('settings' as HookEvent, {
      after: async (payload: unknown) => {
        try {
          await fn((payload as { settings: FeatureSettings }).settings);
        } catch (e) {
          port.log(`${f.id}: told of its settings: ${(e as Error).message}`);
        }
      },
    })),
    // Null for whatever is not a file of text here: a link (resolvePath refuses it), a folder, bytes not in UTF-8.
    read: async (path, o) => {
      // A file shown as it is (0198: a PDF) is not text, even where its bytes are UTF-8 (0213: its text is shownText's).
      if (port.isShown(path)) return null;
      try {
        return utf8OrNull(await port.readPlainPath(path, o?.maxBytes));
      } catch {
        return null;
      }
    },
    // Null for whatever is not a file here (a link, a folder), as read's.
    readBytes: async (path, o) => {
      try {
        const bytes = await port.readPlainPath(path, o?.maxBytes);
        return bytes ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : null;
      } catch {
        return null;
      }
    },
    live: async (path) => (await port.liveText(path)) ?? null,
    stamp: async (path) => {
      try {
        const s = await lstat(port.resolvePath(path));
        return s.isFile() ? `${s.mtimeMs}:${s.size}` : null;
        // eslint-disable-next-line kuraa/read-not-absent -- not known to be as it was: its file is read
      } catch {
        return null;
      }
    },
    fileTimes: async (path) => {
      try {
        const s = await lstat(port.resolvePath(path));
        if (!s.isFile()) return null;
        // A disk that keeps no time of making says 0, or one after the last change (a file copied with its times).
        const made = s.birthtimeMs > 0 ? Math.min(s.birthtimeMs, s.mtimeMs) : s.mtimeMs;
        return { created: new Date(made).toISOString(), modified: new Date(s.mtimeMs).toISOString() };
        // eslint-disable-next-line kuraa/read-not-absent -- nothing known of when: shown as nothing
      } catch {
        return null;
      }
    },
    exportStyles: async () => port.exportStyles?.() ?? [],
    otherWorkspaces: {
      styles: async () => {
        may('workspaces.styles', 'reads the export styles of your other workspaces');
        return (await port.otherStyles?.styles()) ?? [];
      },
      styleFiles: async (workspace, id) => {
        may('workspaces.styles', 'reads the export styles of your other workspaces');
        return (await port.otherStyles?.styleFiles(workspace, id)) ?? null;
      },
      keepsYours: async () => {
        may('workspaces.styles', 'reads the export styles of your other workspaces');
        return (await port.otherStyles?.keepsYours()) ?? false;
      },
      ownFiles: async () => {
        may('workspaces.own', 'reads its own files in your other workspaces');
        return (await port.otherStyles?.ownFiles(f.id)) ?? [];
      },
      keepYours: async (style) => {
        live();
        may('you.styles', 'keeps an export style as one of yours');
        if (!port.otherStyles) throw new HttpError(404, 'Your own styles are not kept by this host');
        return port.otherStyles.keepYours(style);
      },
      removeYours: async (id) => {
        live();
        may('you.styles', 'takes away an export style of yours');
        if (!port.otherStyles) throw new HttpError(404, 'Your own styles are not kept by this host');
        return port.otherStyles.removeYours(id);
      },
    },
    // Null for whatever is not a file shown as it is here, or has no text its format reads (0213).
    shownText: async (path) => {
      try {
        return await port.shownText(path);
      } catch {
        return null;
      }
    },
    fields: async (path) => {
      try {
        const header = port.typeFor(path)?.header;
        if (!header) return await port.fileFields(path);
        const text = (await port.liveText(path)) ?? utf8OrNull(await port.readPlainPath(path));
        // As JSON has them (a date YAML read as one, as its text).
        return text === null ? null : (JSON.parse(JSON.stringify(header.read(text) ?? {})) as { [field: string]: Json });
      } catch {
        return null;
      }
    },
    write: async (given, text, o) => {
      live();
      const path = featurePath(given);
      const mine = path === null ? null : own(path);
      if (path === null || !mine) throw new HttpError(403, `${f.label} writes only your own files and those it keeps, not ${given}`);
      may(text === null ? 'workspace.delete' : 'workspace.edit', text === null ? `deletes ${given}` : `writes ${given}`);
      // Checked in its turn (0189): a room opened while it waited would seed from the file as it was, and write that back over it.
      const check = async () => {
        live();
        // Beside a file that is there, whatever it holds (0202: a PDF, which is not text), as the gate has it.
        // eslint-disable-next-line kuraa/read-not-absent -- refused
        if (mine.doc !== null && text !== null && !(await lstat(port.resolvePath(mine.doc)).then((s) => s.isFile(), () => false))) throw new HttpError(404, `No document ${mine.doc} for ${path} to be beside`);
        if (mine.doc !== null && port.roomOpen(mine.doc)) throw new HttpError(409, `${mine.doc} is open: what is kept beside it is changed in its room`);
        if (mine.doc === null && port.roomOpen(path)) throw new HttpError(409, `${path} is open: close it to change it from here`);
        if (!(await port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
      };
      await check();
      await port.serial(async (turn) => {
        await check();
        await port.requireWritable();
        const before = await readPlain(port.resolvePath(path));
        if (before === text) return;
        await writeOwn(turn, path, mine.doc, before, text, creditFor(o?.by));
      });
    },
    changeOwn: async (given, change) => {
      live();
      may('workspace.edit', `changes what you keep beside ${given}`);
      const doc = featurePath(given);
      const me = features.person();
      if (doc === null || !f.room) throw new HttpError(400, `${f.label} keeps nothing in the room of ${given}`);
      if (!me) throw new HttpError(409, 'Set your name in Settings first');
      const path = ownFile(doc, f.room.companion, me, f.room.extension);
      await port.serial(async (turn) => {
        live();
        if (!(await port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
        if (await port.changeInRoom(doc, f.id, change)) return;
        await port.requireWritable();
        const before = await readPlain(port.resolvePath(path));
        const text = change(before);
        if (text !== before) await writeOwn(turn, path, doc, before, text, undefined);
      });
    },
    setHeader: async (given, fields, o) => {
      live();
      may('workspace.header', `changes the header of ${given}`);
      const path = featurePath(given);
      if (path === null) throw new HttpError(400, `${given} is not a file in the workspace`);
      if (!port.typeFor(path)?.header) throw new HttpError(400, `${path} is not a document with a header`);
      if ((await readPlain(port.resolvePath(path))) === null) throw new HttpError(404, `No ${path} here`);
      if (!(await port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
      await port.serial(async (turn) => {
        live();
        await port.requireWritable();
        if (!(await port.setHeader(turn, path, fields))) return;
        const by = creditFor(o?.by);
        await port.commitPaths(turn, [path], o?.message ?? `Change ${Object.keys(fields).join(', ')} of ${path}`, by);
      });
    },
    move: async (fromGiven, toGiven) => {
      live();
      // Its declared files only: companions move with their documents, never on their own.
      const kept = (given: string) => {
        const p = featurePath(given);
        if (p === null || own(p)?.doc !== null) throw new HttpError(403, `${f.label} moves only the files it keeps, not ${given}`);
        return p;
      };
      const [from, to] = [kept(fromGiven), kept(toGiven)];
      may('workspace.move', `moves ${fromGiven}`);
      if (port.spaceOf(from) !== port.spaceOf(to)) throw new HttpError(409, `${from} and ${to} are read by different people: not moved`);
      // Checked again in its turn (0189). A file open in a room is the room's: moved from under it, the room would write it back where it was.
      const check = async () => {
        live();
        for (const p of [from, to]) if (port.roomOpen(p)) throw new HttpError(409, `${p} is open: close it to move it`);
        for (const p of [from, to]) if (!(await port.canWrite(p))) throw new NotAllowed(`You may not change ${p}`);
      };
      await check();
      await port.serial(async (turn) => {
        await check();
        await port.requireWritable();
        const text = utf8OrNull(await port.readPlainPath(from));
        if (text === null) throw new HttpError(404, `No ${from} to move`);
        // Anything there at all, text or not (a picture, a folder): never written over.
        if (await present(port.resolvePath(to))) throw new HttpError(409, `${to} is there already: ${from} not moved`);
        await port.writeAtomic(port.resolvePath(to), text);
        await features.removeOwn(from);
        await port.commitPaths(turn, [from, to], `Move ${from} to ${to}`);
      });
    },
    // Any file or folder the person may change (0465), as the file tree renames and deletes (file-moves.ts); not the
    // repository's, nor the core's own files.
    rename: async (fromGiven, toGiven, o) => {
      live();
      may('workspace.move', `renames ${fromGiven}`);
      const [from, to] = [workspaceFile(fromGiven), workspaceFile(toGiven)];
      for (const p of new Set([from, to])) if (!(await port.canWrite(p))) throw new NotAllowed(`You may not change ${p}`);
      await port.renameFile(from, to, { ...(o?.title !== undefined ? { title: o.title } : {}), ...(o?.message ? { message: o.message } : {}), by: o?.by ?? null });
    },
    renameAll: async (given, o) => {
      live();
      may('workspace.move', `renames ${given.map((m) => m.from).join(', ')}`);
      const refused: { from: string; why: string }[] = [];
      const moves: { from: string; to: string }[] = [];
      for (const m of given) {
        try {
          const move = { from: workspaceFile(m.from), to: workspaceFile(m.to) };
          for (const p of [move.from, move.to]) if (!(await port.canWrite(p))) throw new NotAllowed(`You may not change ${p}`);
          moves.push(move);
        } catch (e) {
          refused.push({ from: m.from, why: (e as Error).message });
        }
      }
      return [...refused, ...(await port.renameFiles(moves, { ...(o?.message ? { message: o.message } : {}), by: o?.by ?? null }))];
    },
    remove: async (given, o) => {
      live();
      may('workspace.delete', `deletes ${given}`);
      const path = workspaceFile(given);
      if (!(await port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
      await port.deleteFile(path, { ...(o?.message ? { message: o.message } : {}), by: o?.by ?? null });
    },
    // Several documents' headers set as setHeader sets one, in one commit (0465).
    setHeaders: async (changes, o) => {
      live();
      may('workspace.header', `changes the headers of ${changes.map((c) => c.path).join(', ')}`);
      const checked: { path: string; fields: { [field: string]: Json } }[] = [];
      for (const c of changes) {
        const path = featurePath(c.path);
        if (path === null) throw new HttpError(400, `${c.path} is not a file in the workspace`);
        if (!port.typeFor(path)?.header) throw new HttpError(400, `${path} is not a document with a header`);
        if ((await readPlain(port.resolvePath(path))) === null) throw new HttpError(404, `No ${path} here`);
        if (!(await port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
        checked.push({ path, fields: c.fields });
      }
      if (!checked.length) return;
      await port.serial(async (turn) => {
        live();
        await port.requireWritable();
        const changed: string[] = [];
        for (const c of checked) if (await port.setHeader(turn, c.path, c.fields)) changed.push(c.path);
        if (changed.length) await port.commitPaths(turn, changed, o?.message ?? `Change the headers of ${changed.join(', ')}`, creditFor(o?.by));
      });
    },
    list: () => port.list(),
    workspaceName: () => port.workspaceName(),
    typeOf: (path) => port.typeFor(path),
    belongsTo: (path) => features.documentOf(path) ?? documentOfFiles(path),
    history: port.history,
    edited: () => port.edited(),
    // Beside the person's keys for this workspace (0427 §5), or in the repository's own folder.
    kept: ((name: string, o?: { yours?: boolean }) => {
      if (!o?.yours) return keptInWorkspace(f.id, () => port.gitDir(), name);
      if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept by ${f.id} (${KEPT_NAME})`);
      return port.keptYours?.(f.id, name) ?? null;
    }) as WorkspaceContext['kept'],
    deviceData: f.deviceData ? trackedShelf(port.deviceShelf(f.id, f.deviceData.maxBytes), life) : null,
    convert: (name, bytes, o) => {
      live();
      may('workspace.create', `converts ${name} to add it`);
      return port.convert(name, bytes, o);
    },
    // New files only, never one it would overwrite; checked, cleaned and committed by the host (0116). Never the core's
    // own (1000 K4), as every other way of writing refuses them: a part that may only add would set what runs, or what is on.
    create: (files, o) => {
      live();
      may('workspace.create', `adds ${files.map((x) => x.path).join(', ')}`);
      for (const x of files) {
        const p = featurePath(x.path);
        if (p !== null && isCoreFile(p)) throw new HttpError(403, `${f.label} may not add ${p}`);
      }
      return port.create(files, { message: o.message, by: o.by ?? null });
    },
    // A folder's files made these (0471, step 4): never the repository's, nor a folder holding the core's own files.
    replaceFolder: async (given, files, o) => {
      live();
      may('workspace.delete', `replaces the files of ${given}`);
      const folder = featurePath(given);
      if (folder === null) throw new HttpError(400, `${given} is not a folder of the workspace`);
      const stored = asStored(folder);
      if (/^\.git(\/|$)/.test(folder) || stored === '.kuraa' || [...CORE_STORED].some((c) => c.startsWith(`${stored}/`))) throw new HttpError(403, `${f.label} may not replace the files of ${folder}`);
      if (!(await port.canWrite(folder))) throw new NotAllowed(`You may not change ${folder}`);
      return port.replaceFolder(folder, files, { message: o.message, by: o.by ?? null });
    },
    me: () => features.person(),
    companionOf: (doc, o) => ownFile(doc, o?.suffix ?? f.room?.companion ?? f.companions?.[0] ?? `.${f.id}`, o?.person ?? features.person() ?? '', o?.extension ?? f.room?.extension ?? '.json'),
    companions: async (doc, suffix) => {
      const wanted = suffix ?? f.room?.companion ?? f.companions?.[0];
      const out: { person: string; path: string; text: string }[] = [];
      for (const p of await features.filesOf(doc)) {
        if (wanted && !p.startsWith(`${companionFolder(doc, wanted)}/`)) continue;
        if (!(f.companions ?? []).some((s) => p.startsWith(`${companionFolder(doc, s)}/`))) continue;
        const text = utf8OrNull(await port.readPlainPath(p));
        if (text !== null) out.push({ person: ownerOf(p)!, path: p, text });
      }
      return out;
    },
    documentOf: (path) => documentOf(path, f.companions ?? []),
    on: (event, fn) => kept(busOf().on(event as HookEvent, {
      after: async (payload: unknown) => {
        try {
          await fn(payload as never);
        } catch (e) {
          port.log(`${f.id}: after ${event}: ${(e as Error).message}`);
        }
      },
    })),
    tell: (message, path) => {
      live();
      port.tell(f.id, message, path ?? null);
    },
    cacheDir: () => featureCacheDir(f.id),
    folderText: (folder, names) => features.folderText(folder, names),
    edit: async (given, change, o) => {
      live();
      may('workspace.edit', `changes ${given}`);
      const path = editablePath(given, f.label);
      return port.edit(path, change, { message: o.message, by: o.by ?? null, ...(o.files ? { files: o.files } : {}) });
    },
  };
}
