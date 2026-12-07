// References' part for the person (0427 §3): the broker of reference libraries. It reads the sources its providers
// contribute (`references.sources`, each from a provider's person part, reached with the provider's own credential), and
// offers the person's libraries to the features that use them (`references.libraries`: the Library, Devices). What it
// holds, once for the person and every workspace:
//
// - each library opened, once, its copy brought up to date in the background as it is searched once stale, and on a
//   source's word that it changed;
// - the problem each last met bringing its copy up to date;
// - what the person chose of each library (searched, its notes edited from Kuraa, their devices' marks written to it):
//   References' settings for them (`libraries`, your settings, so on every computer of theirs), written by its panel;
//   and kept on this computer too (`kept('choices')`), for a host that keeps no settings of theirs, and for what was
//   kept beside the key before (moved there once by the core).
//
// Its routes, for its panel (./routes.ts):
//
//   GET  sources   each source, its provider's feature, whose account it reaches, its libraries as chosen, each switched
//                  on's copy here; and the choices, whole
//   POST choices   { libraries }: what the person chose, whole (the panel keeps it in their settings as well)
//   POST update    { source? }: the libraries switched on brought up to date now
import { offer, route, routeError, RouteError, type Json, type PersonContext, type PersonPart, type RouteCall } from '@kuraa-writer/host-kit';
import type { RouteDef } from '@kuraa-writer/feature-kit';
import { choicesIn, REFERENCE_LIBRARIES, REFERENCE_SOURCES, type LibraryChoices, type OpenedLibrary, type ReferenceAccount, type ReferenceLibraries, type ReferenceLibrary, type ReferenceLibraryInfo, type ReferenceSource } from './contract.js';
import { CHOOSE, SOURCES, UPDATE } from './routes.js';

/** Where the person switches their libraries, as what is said names it. */
export const PLACE = 'Settings › Components › You › Reference libraries';

/** How long a copy is used before it is brought up to date again, on its own, as it is searched. */
const STALE_MS = 5 * 60_000;

/** A source as contributed: the provider's feature, and the source. */
interface Source {
  from: string;
  source: ReferenceSource;
}

/** A handler whose failure, in words, is said as one (422). */
const inWords = <D extends RouteDef, R>(handle: (call: RouteCall<D>) => Promise<R>) => async (call: RouteCall<D>): Promise<R> => {
  try {
    return await handle(call);
  } catch (e) {
    throw e instanceof RouteError ? e : routeError('unprocessable', (e as Error).message);
  }
};

/** The part, as the person's Kuraa starts it. */
export function referencesPart(ctx: PersonContext): PersonPart {
  let sources: Source[] = [];
  /** Each library opened, by `<source>:<library>`. */
  const open = new Map<string, ReferenceLibrary>();
  /** What went wrong bringing each one's copy up to date last, by the same. */
  const failed = new Map<string, string>();
  /** Those told as the libraries or the choices change, and the watches of the sources that can tell while any are. */
  const told = new Set<() => void>();
  /** Those told only as the choices, the sources or their credentials change (`onChoices`). */
  const choiceTold = new Set<() => void>();
  const watching = new Map<string, () => void>();
  /** How each source's word of its credential is stopped. */
  const accountStops = new Map<string, () => void>();
  const kept = ctx.kept('choices');

  let choices: LibraryChoices = {};
  const settingsHave = (s: { [k: string]: Json }) => s.libraries !== undefined;
  // Your settings, where they say; else what this computer kept (a host keeping none of yours, or what was moved here).
  const ready: Promise<void> = (async () => {
    const s = ctx.settings();
    if (settingsHave(s)) choices = choicesIn(s.libraries);
    else choices = choicesIn(((await kept.json().catch(() => null)) as { libraries?: Json } | null)?.libraries);
  })();

  const key = (source: string, library: string) => `${source}:${library}`;
  const tell = (choices = false) => {
    for (const fn of [...told, ...(choices ? choiceTold : [])]) {
      try {
        fn();
      } catch (e) {
        ctx.log(`one told of a change of your libraries failed: ${(e as Error).message}`);
      }
    }
  };
  const choiceOf = (source: string, library: string) => choices[source]?.[library] ?? {};
  const isOn = (source: string, l: ReferenceLibraryInfo) => l.read && choiceOf(source, l.id).on !== false;

  /** A source's libraries closed (its credential changed, it went, or they were switched off). */
  const closeOf = (source: string, only?: (library: string) => boolean) => {
    for (const [id, lib] of open) {
      if (!id.startsWith(`${source}:`) || (only && !only(id.slice(source.length + 1)))) continue;
      lib.close();
      open.delete(id);
      failed.delete(id);
    }
  };
  /** Those switched off, closed: not searched, nor brought up to date (their copies stay for when they are on again). */
  const closeOff = () => {
    for (const { source } of sources) closeOf(source.id, (library) => choiceOf(source.id, library).on === false);
  };

  /** The account a source's credential reaches; null where none (or the provider failed, said in the log). */
  const accountOf = async (s: ReferenceSource): Promise<ReferenceAccount | null> => {
    const a = await s.account();
    return a && Array.isArray(a.libraries) ? a : null;
  };

  /** The sources that can tell, watched while anyone listens and their credential reaches something. */
  const rewatch = async () => {
    for (const [id, stop] of watching) {
      if (told.size && sources.some((s) => s.source.id === id)) continue;
      stop();
      watching.delete(id);
    }
    if (!told.size) return;
    for (const { source } of sources) {
      if (!source.watch || watching.has(source.id)) continue;
      if (!(await accountOf(source))) continue;
      if (watching.has(source.id) || !told.size) continue;
      const stop = source.watch(() => tell());
      if (typeof stop === 'function') watching.set(source.id, stop);
    }
  };
  const rewatchSoon = () => void rewatch().catch((e: Error) => ctx.log(`could not watch your reference libraries for changes: ${e.message}`));

  /** The sources as contributed now: those gone, their libraries closed; each new one's credential listened to. */
  const readSources = () => {
    const next: Source[] = ctx.contributions(REFERENCE_SOURCES).map((c) => ({ from: c.from, source: c.value }));
    for (const { source } of sources) {
      if (next.some((n) => n.source.id === source.id)) continue;
      closeOf(source.id);
      accountStops.get(source.id)?.();
      accountStops.delete(source.id);
    }
    for (const { source } of next) {
      if (accountStops.has(source.id)) continue;
      const stop = source.onAccount(() => {
        // Its credential entered, changed or removed: what it reaches may differ, and is opened again as asked.
        closeOf(source.id);
        rewatchSoon();
        tell(true);
      });
      accountStops.set(source.id, typeof stop === 'function' ? stop : () => undefined);
    }
    sources = next;
    rewatchSoon();
    tell(true);
  };
  readSources();
  ctx.onContributions(readSources);

  /** What the person chose, taken: used at once, kept here, and those told. */
  const take = async (next: LibraryChoices) => {
    choices = next;
    closeOff();
    await kept.setJson({ libraries: choices as Json }).catch((e: Error) => ctx.log(`could not keep your choice of libraries on this computer: ${e.message}`));
    tell(true);
  };
  ctx.onSettings(async (s) => {
    await ready;
    if (settingsHave(s)) await take(choicesIn(s.libraries));
  });

  const sourceNamed = (id: string) => sources.find((s) => s.source.id === id)?.source;

  /** A library the credential reaches, opened once; null where it reaches none such, or the source failed to open it. */
  const libraryOf = async (s: ReferenceSource, info: ReferenceLibraryInfo): Promise<ReferenceLibrary | null> => {
    const id = key(s.id, info.id);
    const have = open.get(id);
    if (have) return have;
    const lib = await s.open(info.id);
    if (!lib) return null;
    // Asked for twice at once: the one opened meanwhile is the one.
    const meanwhile = open.get(id);
    if (meanwhile) {
      lib.close();
      return meanwhile;
    }
    open.set(id, lib);
    return lib;
  };

  /**
   * A library's copy brought up to date: waited for if it never was (or `now`), else in the background once stale;
   * with `background`, never waited for (a copy never made is begun, and shown as it comes).
   */
  const refresh = async (s: { id: string; label: string }, lib: ReferenceLibrary, library: string, o: { now?: boolean; background?: boolean } = {}) => {
    const id = key(s.id, library);
    const run = () => lib.update().then(() => {
      failed.delete(id);
    }, (e: Error) => {
      failed.set(id, e.message);
      ctx.log(`${s.label}: could not bring ${library} up to date: ${e.message}`);
    });
    if (o.now) return run();
    const updated = lib.updated();
    if (!updated) return o.background ? void run() : run();
    if (Date.now() - Date.parse(updated) > STALE_MS) void run();
  };

  const opened = async (): Promise<OpenedLibrary[]> => {
    await ready;
    const out: OpenedLibrary[] = [];
    for (const { source } of sources) {
      const account = await accountOf(source);
      for (const info of account?.libraries ?? []) {
        if (!isOn(source.id, info)) continue;
        const library = await libraryOf(source, info);
        if (library) out.push({ source: { id: source.id, label: source.label }, info, library });
      }
    }
    return out;
  };

  const whyNone = async (): Promise<string> => {
    await ready;
    if (!sources.length) return 'No reference library can be reached here: Kuraa reaches Zotero, or a CSL JSON file, on a computer of yours.';
    for (const { source } of sources) if (await accountOf(source)) return `Every library your key reaches is switched off, in ${PLACE}.`;
    return `Add your ${sources.map((s) => s.source.label).join(' or ')} key in ${PLACE} to cite from your library.`;
  };

  const service: ReferenceLibraries = {
    sources: () => sources.map(({ source }) => ({ id: source.id, label: source.label })),
    opened,
    refresh: async (l, o) => {
      await refresh(l.source, l.library, l.info.id, o?.now ? { now: true } : { background: true });
    },
    problem: (l) => failed.get(key(l.source.id, l.info.id)) ?? null,
    whyNone,
    editsOn: async (l) => {
      await ready;
      return choiceOf(l.source.id, l.info.id).edits === true;
    },
    marksOn: async (l) => {
      await ready;
      return choiceOf(l.source.id, l.info.id).marks === true;
    },
    library: async (sourceId, library) => {
      const source = sourceNamed(sourceId);
      const account = source ? await accountOf(source) : null;
      const info = account?.libraries.find((l) => l.id === library);
      const lib = source && info?.read ? await libraryOf(source, info) : null;
      if (!source || !info || !lib) return null;
      // Its copy as it is now, once it is old: made first where it never was.
      await refresh(source, lib, library);
      return { source: { id: source.id, label: source.label }, info, library: lib };
    },
    account: async (sourceId) => {
      await ready;
      const source = sourceNamed(sourceId);
      const account = source ? await accountOf(source) : null;
      if (!source || !account) return null;
      return {
        name: account.name,
        libraries: account.libraries.map((l) => ({ ...l, on: isOn(source.id, l), edits: choiceOf(source.id, l.id).edits === true, marks: choiceOf(source.id, l.id).marks === true })),
      };
    },
    watch: (onChange) => {
      told.add(onChange);
      rewatchSoon();
      return () => {
        told.delete(onChange);
        rewatchSoon();
      };
    },
    onChoices: (fn) => {
      choiceTold.add(fn);
      return () => void choiceTold.delete(fn);
    },
  };

  return {
    services: [offer(REFERENCE_LIBRARIES, service)],
    routes: [
      route(SOURCES, inWords(async () => {
        // The libraries switched on, opened (a copy never made is not waited for: it is shown as it comes).
        const on = await opened();
        const listed = await Promise.all(sources.map(async ({ from, source }) => {
          const account = await service.account(source.id);
          const libraries = (account?.libraries ?? []).map((l) => {
            const o = l.on ? on.find((x) => x.source.id === source.id && x.info.id === l.id) : undefined;
            // Looked at: brought up to date in the background, if it never was or is stale.
            if (o) void service.refresh(o);
            return { ...l, copy: o ? { updated: o.library.updated(), size: o.library.size(), problem: service.problem(o) } : null };
          });
          return { id: source.id, label: source.label, description: source.description ?? '', feature: from, account: account ? { name: account.name, libraries } : null };
        }));
        return { sources: listed, choices };
      })),

      route(CHOOSE, inWords(async ({ body }) => {
        await ready;
        await take(choicesIn(body.libraries as Json));
      })),

      route(UPDATE, inWords(async ({ body: { source } }) => {
        const libs = (await opened()).filter((l) => !source || l.source.id === source);
        if (!libs.length) throw routeError('conflict', await whyNone());
        await Promise.all(libs.map((l) => service.refresh(l, { now: true })));
        const problems = libs.map((l) => service.problem(l)).filter((p): p is string => !!p);
        // The library not reached, or refusing: said as its words.
        if (problems.length) throw routeError('unavailable', [...new Set(problems)].join(' '));
        return { libraries: libs.map((l) => ({ source: l.source.id, library: l.info.id, updated: l.library.updated(), size: l.library.size() })) };
      })),
    ],
    close: () => {
      for (const stop of watching.values()) stop();
      watching.clear();
      for (const stop of accountStops.values()) stop();
      accountStops.clear();
      for (const lib of open.values()) lib.close();
      open.clear();
      told.clear();
      choiceTold.clear();
    },
  };
}
