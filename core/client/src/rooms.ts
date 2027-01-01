// Documents' rooms, the core's (0423 §4, step 1: `kuraa.rooms` 1.0, App.vue's): each open document's room over the
// session, connected here (the person's token, name and colour, this browser's cache of it), whatever opens it. The
// core keeps every room's standing (connected, who is here, edits not sent, written, committed, saving), which the
// shell shows, and handles what the host says in it: a commit, the file gone or moved (followed in the panes), an
// outside edit's notice, saving paused, a component's word about the document, tools changed; a service's word (the run
// broker's of the document's runs) to whoever has the room and listens (`onWord`: Running code's runner, 1000 M2). What
// was typed in a room the host never had is carried into the room that replaced it, and across a rename to the room
// of the file where it went (0136). An editor opens its room through the service and reads none of that: it binds
// its view to the room with ProseMirror's adapter (`room.prosemirror`), and opens the document again where the person
// was when the room is replaced.
//
// Each room is held by what opened it: a pane (its group), whose standing the shell reads; or nothing (an editor inside
// a component's view, 0148), whose messages about the workspace are left to the pane's.
//
// Who may change a room's document (0066) is the room's too (`mayChange`, 0423 step 3): a pane's room has it as the
// pane does (paneAccess.ts: the host asked, its rules followed from other devices, the document's link, a draft, a
// document made here), which also draws the pane's access bar; a room held by none asks the host itself, now and then.
import { markRaw, onScopeDispose, shallowReactive, watch } from 'vue';
import { browserStorage, RUNS_WORD, type FeatureState, type Json, type Room, type RoomStanding, type RoomsService } from '@kuraa-writer/page-kit';
import type { ProseMirrorRoom } from '@kuraa-writer/prosemirror-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import { connectRoom, type RoomConnection, type RoomFeature, type RoomMessage } from '@kuraa-writer/session/client';
import { prosemirrorBinding, roomContent, typedHere, type Unsent } from '@kuraa-writer/session-prosemirror/client';
import { onCameBack } from './cameBack.js';
import { ApiError, wentOf } from './hostApi.js';
import { carryOver, carryOwn } from './carry.js';
import { lastText } from './lastAnswers.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { RoomStatus } from './types.js';
import { scopeKind, type WorkspaceScope } from './workspaceScope.js';

/**
 * What was done in a room that the host never had (0136): the document as the host last had it, and as it was here, of a
 * type; and what was done to one's own comments and the like (1153).
 */
export interface CarriedEdits extends Unsent {
  type: string;
}
/**
 * What was typed in rooms the host never had, by the path of the file whose room takes it in as it next opens: a room
 * replaced (the same path), a file renamed or moved (where it went). Each taken once; the workspace's whose room it was
 * (1000 R6): a file of the same path in another is another document.
 */
const CARRIED = scopeKind('edits carried to the next room', () => new Map<string, CarriedEdits[]>());

/**
 * The window's shared state (0635) gives the rest: the host, your token, name, email and colour, and whether the device
 * saves its battery (0389: the host asked again a minute apart, not ten seconds).
 */
export interface RoomsContext {
  /** A document's type, as the page opens it (a draft's by its name). */
  typeOf: (path: string) => DocumentType | undefined;
  /** Who you are to a component (its status's `me`), whose state in a room is yours; null where it keeps none for you. */
  me: (feature: string) => string | null;
  /** A pane's room said its document was committed. */
  committed(): void;
  /** A tool is being downloaded, changed or removed. */
  toolsChanged(): void;
  /** A component's host half told its page halves something (0082). */
  featureMessage(feature: string, message: Json, path: string | null): void;
  /** Someone changed a pane's file outside the app as it was edited here: their version kept beside it, at `savedAs`. */
  outsideConflict(savedAs: string, holder: string): void;
  /** A pane's file was renamed or moved (to `to`) or deleted (null), here or elsewhere: its tabs follow it. */
  gone(from: string, to: string | null): void;
  /**
   * Whether the person may change a pane's document (0066), as the pane has it (paneAccess.ts); undefined where the pane
   * shows another document now (its room closing).
   */
  paneMayChange(holder: string, path: string): boolean | undefined;
  /** For a room held by none, until the host has said who may change its document: whether it is typed in (a workspace not shared has no rules). */
  writableUntilKnown(): boolean;
}

const fresh = (): RoomStatus => ({ connection: 'connecting', peers: [], room: null, unsynced: 0, lastFlushAt: null, lastCommitAt: null, lastCommit: null, notice: null, saving: null });

/** The standing as a page part reads it (`kuraa.rooms`): the core's, without what is the shell's alone. */
function standingOf(s: RoomStatus): RoomStanding {
  return {
    connection: s.connection,
    peers: s.peers.map((p) => ({ name: p.name, color: p.color, self: p.self })),
    unsent: s.unsynced,
    written: s.lastFlushAt,
    committed: s.lastCommit ? { commit: s.lastCommit, at: s.lastCommitAt } : null,
    saving: s.saving,
  };
}

/** A room as the core holds it: the service's, with what the shell and the client read of it. */
interface CoreRoom extends Room {
  readonly holder: string | null;
  status(): RoomStatus;
  /** Try to connect again now (Try again, while offline). */
  reconnect(o?: { stale?: boolean }): void;
  /** The person's name or colour changed. */
  setUser(user: { name: string; email: string; color: string }): void;
  /** The person's access code changed: opened again with it. */
  retoken(): void;
}

/** A day as a document has it: 2026-12-30. */
const isoDay = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/**
 * A room as a page part is given it (1000 K5): its members as `kuraa.rooms` says them, a view of the core's own and not
 * that object, so that what is the shell's (`status`, `retoken`, `reconnect`) is out of its reach. A view of
 * its own for each `open`, so that the part's context may close it with the part.
 */
export function roomView(room: Room): Room {
  return {
    path: room.path,
    ready: room.ready,
    standing: () => room.standing(),
    onStanding: (fn) => room.onStanding(fn),
    state: (feature) => room.state(feature),
    onSeeded: (fn) => room.onSeeded(fn),
    onWord: (word, fn) => room.onWord(word, fn),
    mayChange: () => room.mayChange(),
    onMayChange: (fn) => room.onMayChange(fn),
    mayChangeSaid: room.mayChangeSaid,
    fileText: () => room.fileText(),
    companions: (suffix) => room.companions(suffix),
    onReplaced: (fn) => room.onReplaced(fn),
    onGone: (fn) => room.onGone(fn),
    prosemirror: (options) => room.prosemirror(options),
    close: () => room.close(),
  };
}

export function useRooms(ctx: RoomsContext) {
  const state = useShellState();
  const open = new Set<CoreRoom>();
  /** Each pane's room, by its group: the last one it opened. */
  const held = new Map<string, CoreRoom>();
  /** Each pane's room's standing, by its group, as the shell reads it. */
  const standings = shallowReactive(new Map<string, RoomStatus>());
  /** What is carried in the workspace of a room (CARRIED), by its scope. */
  const carriedIn = (scope: WorkspaceScope) => scope.of(CARRIED);
  const carry = (scope: WorkspaceScope, path: string, edits: CarriedEdits) => {
    const carried = carriedIn(scope);
    carried.set(path, [...(carried.get(path) ?? []), markRaw(edits)]);
  };

  const user = () => {
    const s = state.settings.value;
    return { name: s.name, email: s.email, color: s.color };
  };
  function openRoom(path: string, draft: boolean, holder: string | null): CoreRoom {
    const type = ctx.typeOf(path);
    const api = state.api.value;
    /** The workspace it is opened in: what it carries goes to a room of that workspace's, never another's (1000 R6). */
    const scope = state.scope.value;
    // What was typed in rooms this one replaces (or under the file's name before a rename) and the host never had,
    // taken as it opens: of the same kind of file only (a document renamed into another kind, notes.md to notes.txt, is
    // read differently).
    const carried = carriedIn(scope);
    const given = (carried.get(path) ?? []).filter((x) => x.type === type?.id);
    carried.delete(path);
    let closed = false;
    let conn: RoomConnection | null = null;
    let status = fresh();
    /** Where the host said this room's file went, when it closed the room (`gone`: renamed or moved there). */
    let wentTo: string | null = null;
    let moving = false;
    const told = { standing: new Set<(s: RoomStanding) => void>(), replaced: new Set<() => void>(), gone: new Set<(to: string | null) => void>(), may: new Set<(may: boolean) => void>() };
    /** Who hears a service's word of the document (`onWord`, 1000 M2), by the word. */
    const words = new Map<string, Set<(message: Json) => void>>();
    const states = new Map<string, RoomFeature>();
    const tell = <A extends unknown[]>(fns: Set<(...a: A) => void>, ...a: A) => {
      for (const fn of [...fns]) {
        try {
          fn(...a);
        } catch (e) {
          console.error(`[kuraa] what follows the room of ${path} failed`, e);
        }
      }
    };
    // News from a room already closed (its last status, as it goes) is not this one's.
    const update = (patch: Partial<RoomStatus>) => {
      if (closed) return;
      status = { ...status, ...patch };
      if (holder !== null && held.get(holder) === room) standings.set(holder, status);
      if (told.standing.size) tell(told.standing, standingOf(status));
    };

    /**
     * Moved to the room that replaced this one. A branch switched (`why`): the old room stays, on its branch, and edits
     * on their way still reach it. Otherwise (another device's room taken in its place, or the room started again): the
     * old one is gone, and the edits the host did not have are carried into the new one; nothing opens the old one
     * again, so its cache here goes once the new one has them (its settle). Whoever opened it opens the document again.
     */
    const replaced = async (why: string | null) => {
      const c = conn;
      if (closed || moving || !c || !type) return;
      moving = true;
      if (why) await c.settled(2000);
      const unsent = why ? null : prosemirrorBinding(c, type.schema).unsent(ctx.me);
      // Closed, its cache kept: the new room lets it go once it has taken in what is carried (settle). Forgotten here,
      // a page loaded again before then (as a reconnect lands just before the reload) lost what was typed offline: the
      // carried edits held only in memory, the cache that held them gone (polish.spec's offline reload, in WebKit).
      if (!why) c.destroy();
      if (unsent) carry(scope, path, { type: type.id, ...unsent });
      if (!closed) tell(told.replaced);
    };

    /** Closed for good: the panes open where its file went, if anywhere (which closes this room). */
    const gone = (to: string | null) => {
      wentTo = to;
      tell(told.gone, to);
      if (holder !== null) ctx.gone(path, to);
    };

    const onMessage = (m: RoomMessage) => {
      if (closed) return;
      // A service's word of the document (1000 M2: the run broker's, on its own word), to whoever listens for it.
      if (m.type === 'feature') {
        const hear = words.get(m.feature);
        if (hear?.size) tell(hear, m.message);
      }
      // The run broker's word (0627: the document's runs, its session, packages) is Running code's runner's alone (1000 M2).
      if (m.type === 'feature' && m.feature === RUNS_WORD) return;
      const pane = holder !== null;
      if (m.type === 'flushed') update({ lastFlushAt: m.at });
      else if (m.type === 'committed') {
        update({ lastCommitAt: m.at, lastCommit: m.commit });
        if (pane) ctx.committed();
      } else if (m.type === 'outside-change') update({ notice: { kind: 'info', text: m.restored ? S.editor.outsideRestored : m.merged ? S.editor.outsideMerged : S.editor.outsideApplied } });
      else if (m.type === 'conflict') {
        if (pane) ctx.outsideConflict(m.savedAs, holder);
      } else if (m.type === 'reseeded') {
        // The room was replaced (joined with another device's): moved to the new one.
        update({ notice: { kind: 'info', text: m.why ?? S.editor.joinedOther } });
        setTimeout(() => void replaced(m.why ?? null), 50);
      } else if (m.type === 'files-changed') {
        if (pane) state.treeSoon();
      } else if (m.type === 'gone') {
        gone(m.to);
      } else if (m.type === 'tools') {
        if (pane) ctx.toolsChanged();
      } else if (m.type === 'feature') {
        // A device paired here synced (0181): what shows its marks asks again.
        if (pane) ctx.featureMessage(m.feature, m.message, m.path);
      } else if (m.type === 'save-status') {
        // Paused or failing stays in a banner until it is over (App.vue); then a note says so.
        const was = status.saving;
        update(m.state === 'ok' ? { saving: null, ...(was ? { notice: { kind: 'info', text: m.message } } : {}) } : { saving: { state: m.state, message: m.message } });
      }
    };

    // Who makes a new document, and their day: what its folder's template fills in (0211).
    const by = draft ? { name: user().name, date: isoDay(new Date()) } : null;
    const ready = (async () => {
      if (!type) throw new Error(S.editor.cannotEmbed(path));
      // Asked again while the host is not reached (1125): a browser drops what it asked as its network changes, this
      // computer's own host's too, and the document stayed unopened until the page was loaded again. That the host is
      // not there is said beside Files meanwhile.
      const asked = async () => {
        for (let wait = 250; ; wait = Math.min(wait * 2, 4000)) {
          try {
            return await api.room(path, by);
          } catch (e) {
            const went = wentOf(e);
            if (went && !closed) gone(went.to);
            if (closed || !(e instanceof ApiError) || e.status !== 0) throw e;
            await new Promise((go) => setTimeout(go, wait));
          }
        }
      };
      const info = await asked();
      if (closed) return;
      update({ room: info, lastFlushAt: info.lastFlushAt, lastCommitAt: info.lastCommitAt, lastCommit: info.lastCommit });
      const c = connectRoom({
        url: api.collabUrl,
        room: info.room,
        cacheKey: `${api.baseUrl}|${info.branch}|${path}`,
        // Cached for whoever is signed in here, and not at all on a shared computer (0173).
        storage: (() => {
          const s = browserStorage();
          return { get: (k: string) => s.local.get(k), set: (k: string, v: string) => s.local.set(k, v), database: (r: string) => s.database(r) };
        })(),
        token: state.settings.value.token,
        user: user(),
        onStatus: (s) => {
          if (s !== 'unauthorized') return update({ connection: s });
          // Refused: perhaps the room was replaced while this was away from it (a laptop asleep, a room the host let
          // go of), and the host knows only the new one. Then moved to it, with the edits made meanwhile, as when told
          // so. Said as a code refused only once the host says it is still this room, or refuses the code itself:
          // until then connecting, not the banner for a code refused, which flashed as the client moved (0188).
          update({ connection: 'connecting' });
          void api.room(path, by).then((now) => {
            if (closed) return;
            if (now.room !== info.room) void replaced(null);
            else update({ connection: 'unauthorized' });
          }, (e: unknown) => {
            if (closed) return;
            // Its file went as this was on its way to the room, which was closed with nobody in it to tell (1125).
            if (e instanceof ApiError && e.status === 404) gone(wentOf(e)?.to ?? null);
            else update({ connection: 'unauthorized' });
          });
        },
        onPeers: (peers) => update({ peers }),
        onUnsynced: (n) => update({ unsynced: n }),
        onMessage,
        // This person's typing, said in their presence (0436): the editor's edits and undo, ProseMirror's binding says.
        typed: typedHere,
      });
      conn = c;
      await c.ready;
      if (closed) return;
      // What was carried to it; else what an earlier room held here when the page was closed or loaded again (0136: made
      // offline, the host having let go of that room meanwhile).
      const pm = prosemirrorBinding(c, type.schema);
      const before = given.length ? given : [await pm.left(ctx.me)].filter((x) => x !== null);
      if (closed) return;
      for (const b of before) {
        // Before an editor shows it: the edits the room this one replaced never had, made again here.
        const doc = carryOver(type, b.base, b.ours, pm.snapshot(), [{ by: user().name || S.editor.yourEdits }, { by: S.editor.joinedSide }]);
        if (doc) pm.apply(doc);
        carryOwn(c, roomContent(type.schema), b, pm.snapshot(), ctx.me);
      }
      c.settle();
    })();
    // Said by whoever waits for it; none here.
    ready.catch(() => undefined);

    // Who may change the document (0066): a pane's room as its pane has it, followed; a room held by none asks the host
    // now and then (rules come from other devices too), a minute apart while the device saves its battery (0389).
    let may = true;
    const setMay = (now: boolean) => {
      if (closed || now === may) return;
      may = now;
      tell(told.may, now);
    };
    let stopMay = () => {};
    /** The host has said it, or could not be asked. */
    let maySaid = Promise.resolve();
    if (holder !== null) {
      may = ctx.paneMayChange(holder, path) ?? true;
      stopMay = watch(() => ctx.paneMayChange(holder, path), (now) => {
        if (now !== undefined) setMay(now);
      });
    } else if (!draft) {
      may = ctx.writableUntilKnown();
      let known = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ask = async () => {
        try {
          const a = await api.access(path);
          known = true;
          setMay(a.canWrite !== false);
        } catch {
          // Not answered (offline, say): typed in, as a pane's document is then; the host keeps only what may be changed.
          if (!known) setMay(true);
        }
      };
      const askAgain = () => {
        timer = setTimeout(() => {
          void ask();
          askAgain();
        }, state.savingBattery() ? 60_000 : 10_000);
      };
      maySaid = ask();
      askAgain();
      stopMay = () => clearTimeout(timer);
    }

    const live = (): RoomConnection => {
      if (!conn || closed) throw new Error(`The room of ${path} is not open yet`);
      return conn;
    };
    const room: CoreRoom = {
      path,
      holder,
      ready,
      status: () => status,
      standing: () => standingOf(status),
      onStanding: (fn) => {
        told.standing.add(fn);
        return () => void told.standing.delete(fn);
      },
      state: (feature): FeatureState | null => {
        if (!conn || !type) return null;
        let f = states.get(feature);
        if (!f) {
          const me = ctx.me(feature);
          if (!me) return null;
          f = conn.feature(feature, me, roomContent(type.schema));
          states.set(feature, f);
        }
        return f.seeded() ? f : null;
      },
      onSeeded: (fn) => live().onSeeded(fn),
      onWord: (word, fn) => {
        let hear = words.get(word);
        if (!hear) words.set(word, (hear = new Set()));
        hear.add(fn);
        return () => void hear.delete(fn);
      },
      mayChange: () => may,
      onMayChange: (fn) => {
        told.may.add(fn);
        return () => void told.may.delete(fn);
      },
      mayChangeSaid: maySaid,
      // As it was left, where the page starts on it (1100): what is typed in it is merged into the room, whatever that
      // holds. Only of a format with a merge of its own, which keeps both where both changed the same words; another's
      // is waited for, as what was typed would be let go of there.
      fileText: async () => (draft ? '' : (type?.merge ? lastText(api.baseUrl, path) : null) ?? api.fileText(path)),
      companions: async (suffix) => (await api.companions(path, suffix)).map((c) => ({ person: c.person, text: c.text })),
      onReplaced: (fn) => {
        told.replaced.add(fn);
        return () => void told.replaced.delete(fn);
      },
      onGone: (fn) => {
        told.gone.add(fn);
        return () => void told.gone.delete(fn);
      },
      prosemirror: ({ schema }): ProseMirrorRoom => {
        // ProseMirror's binding (0627: the session's engine-neutral room, bound here as 0423 §4's adapter).
        const pm = prosemirrorBinding(live(), schema);
        return { plugins: pm.plugins, undo: pm.undo, redo: pm.redo, isRemote: pm.isRemote, snapshot: pm.snapshot, presence: pm.presence };
      },
      close: () => {
        if (closed) return;
        // Its file renamed or moved, and the room here closed: what was typed here that the host never had goes to the
        // room of the file where it went, and this room's cache is let go of (nothing opens it again). Done as it is
        // closed, not when the room is told, so it holds what was typed up to then (0136).
        const c = conn;
        if (c && wentTo && type) {
          const unsent = prosemirrorBinding(c, type.schema).unsent(ctx.me);
          c.forget();
          if (unsent) carry(scope, wentTo, { type: type.id, ...unsent });
        } else c?.destroy();
        closed = true;
        stopMay();
        conn = null;
        open.delete(room);
        if (holder !== null && held.get(holder) === room) {
          held.delete(holder);
          standings.delete(holder);
        }
        told.standing.clear();
        told.replaced.clear();
        told.gone.clear();
        told.may.clear();
        words.clear();
      },
      reconnect: (o) => conn?.reconnect(o),
      setUser: (u) => conn?.setUser(u),
      retoken: () => {
        if (!closed && !moving) tell(told.replaced);
      },
    };
    open.add(room);
    if (holder !== null) {
      held.set(holder, room);
      standings.set(holder, status);
    }
    return room;
  }

  watch(() => JSON.stringify(user()), () => {
    const u = user();
    for (const r of open) r.setUser(u);
  });
  // Another access code: every room opened again with it, where the person was.
  watch(() => state.settings.value.token, () => {
    for (const r of [...open]) r.retoken();
  });
  // Back to the front (0943): every room connected again now, not at the end of the wait its tries grew to meanwhile.
  onScopeDispose(onCameBack((stale) => {
    for (const r of open) r.reconnect({ stale });
  }));

  const services = new Map<string | null, RoomsService>();
  const rooms = {
    /** The service as an editor is given it (a page part's context would give it so), its rooms held by `holder`: a pane's group, or none. */
    serviceFor(holder: string | null): RoomsService {
      let s = services.get(holder);
      if (!s) {
        s = { open: (path, options) => roomView(openRoom(path, !!options?.draft, holder)), opens: (path) => !!ctx.typeOf(path) };
        services.set(holder, s);
      }
      return s;
    },
    /** A pane's room's standing, by its group: null while it has none open. */
    standing: (holder: string): RoomStatus | null => standings.get(holder) ?? null,
    /** Edits not yet sent, in every pane's room (0178: a document not shown in the active pane has edits on their way too). */
    unsent: (): number => [...standings.values()].reduce((n, s) => n + s.unsynced, 0),
    /** Connect a pane's room again now (Try again, while offline). */
    reconnect: (holder: string) => held.get(holder)?.reconnect(),
    /** Why saving a pane's document is paused (git busy outside the app), if it is. */
    savePaused: (holder: string): string | null => {
      const s = standings.get(holder)?.saving;
      return s?.state === 'paused' ? s.message : null;
    },
    /** What was carried for files other than `path` let go of: a file opened elsewhere, the renamed one's tab not followed (0136). */
    letGoOfCarried(path: string) {
      const carried = carriedIn(state.scope.value);
      for (const p of [...carried.keys()]) if (p !== path) carried.delete(p);
    },
  };
  state.rooms.value = rooms;
  return rooms;
}

export type Rooms = ReturnType<typeof useRooms>;
