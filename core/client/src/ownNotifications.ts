// What the window itself knows waits for you, as entries of the device's list (1114 §1, §2, §3): so the mark counts
// one list, the one bar takes what is urgent of it, and the list shows all that waits. Each is a key, its words and
// its buttons, done by the window: an update (0514), your recovery key not saved elsewhere (0949), changes of yours
// that were not kept (1084), a claim of ownership or the workspace gone on as two copies (1074), a copy with no
// backup (1077). The window's where the window alone knows the fact or answers it (what was seen of your
// changes not kept is this browser's, one answer with the document's own bar; a hub's own are raised by its hosts,
// 1113 §5): of this window alone, never carried. Dismissed, one is out of the mark and the bar: for good where the
// window remembers that itself (`dismiss`), else for as long as the window is open, in the list while true.
import { computed, ref, watch } from 'vue';
import { NOTIFICATION_ACTIONS_MOST, type NotificationListed } from '@kuraa-writer/feature-kit';
import type { UpdateWaiting } from './appKeys.js';
import { S } from './strings.js';

/** Their keys in the list begin so: no hub's does (a hub's are `source:workspace:key`). */
const OWN = 'page::';
export const OWN_UPDATE = `${OWN}update`;
/**
 * Your recovery key on this device only, as the hub raises it (1113 §5: the core's, of no workspace). Its button is
 * the window's to do (`windowAnswers`).
 */
export const CORE_RECOVERY = 'recovery';
/** A server you run that could be updated, as the hub raises it: its key in your list after this. */
export const CORE_SERVER_NEWER = 'server-newer/';
/** A component you added that could be updated (1142), as the hub raises it: its id after this. */
export const CORE_COMPONENT_NEWER = 'component-newer/';
/** Whether one is the core's own of this key as given (`id`), or beginning so: told by its fields, its list key never taken apart. */
export const coreOwn = (n: Pick<NotificationListed, 'source' | 'id'>, id: string): boolean => n.source === 'core' && (id.endsWith('/') ? n.id.startsWith(id) : n.id === id);
export const OWN_NOT_KEPT = `${OWN}notkept`;

/** One of the window's own that waits. */
export interface OwnEntry {
  /** Its key in the list (`page::…`). */
  key: string;
  kind: string;
  /** Urgent: in the one bar, not the mark. */
  urgent?: boolean;
  title: string;
  body?: string;
  /** Its buttons, each done by the window. */
  actions?: { id: string; label: string; run: () => void }[];
  /** Opened from the mark or its row; none: its first button. */
  open?: () => void;
  /** Dismissed for good, as the window remembers it itself; none: for as long as the window is open. */
  dismiss?: () => void;
  /** Dismissed already, as the window remembers: out of the mark, in the list while true. */
  dismissed?: boolean;
}

/** An update waiting (0514): its notice's own buttons (Restart now, Update anyway, its release notes), by their place; opened, its notice said again. */
export function updateEntry(w: UpdateWaiting, say: () => void): OwnEntry {
  return {
    key: OWN_UPDATE,
    kind: 'update',
    title: w.kind === 'ready' ? S.app.updateReadySign : S.app.updateHeldSign,
    body: w.kind === 'ready' ? S.app.updateReadySignTip(w.version) : S.app.updateHeldSignTip(w.version),
    actions: (w.notice.actions ?? []).slice(0, NOTIFICATION_ACTIONS_MOST).map((a, i) => ({ id: String(i), label: a.label, run: () => a.run() })),
    open: say,
  };
}

/** Your recovery key on this device only (0577, 0949): Save it…, in Settings › You. */

/** Changes of yours that were not kept, in `files` files not yet seen here (1084): work of yours at risk, so urgent; See them…; dismissed, they are seen. */
export function notKeptEntry(files: number, see: () => void, seen: () => void): OwnEntry {
  return { key: OWN_NOT_KEPT, kind: 'needs', urgent: true, title: S.notKept.title(files), actions: [{ id: 'see', label: S.notKept.see, run: see }], dismiss: seen };
}

/** The window's own that wait: as listed, opened, dismissed. */
export function useOwnNotifications(entries: () => readonly OwnEntry[]) {
  /** Since when each is true, as this window saw it. */
  const since = new Map<string, number>();
  const dismissed = ref<ReadonlySet<string>>(new Set());
  const now = computed(() => entries());
  const listed = computed((): NotificationListed[] =>
    now.value.map((e) => {
      if (!since.has(e.key)) since.set(e.key, Date.now());
      const actions = (e.actions ?? []).map(({ id, label }) => ({ id, label }));
      return {
        key: e.key,
        id: e.key.slice(OWN.length),
        source: 'page',
        kind: e.kind,
        nature: 'condition' as const,
        importance: e.urgent ? ('urgent' as const) : ('normal' as const),
        title: e.title,
        ...(e.body ? { body: e.body } : {}),
        ...(actions.length ? { actions } : {}),
        at: since.get(e.key)!,
        ...(dismissed.value.has(e.key) || e.dismissed ? { dismissed: true as const } : {}),
      };
    }),
  );
  // One over is another when true again: not dismissed, and since then.
  watch(listed, (list) => {
    const keys = new Set(list.map((n) => n.key));
    for (const key of [...since.keys()]) if (!keys.has(key)) since.delete(key);
    if ([...dismissed.value].some((key) => !keys.has(key))) dismissed.value = new Set([...dismissed.value].filter((key) => keys.has(key)));
  });
  const one = (key: string) => now.value.find((e) => e.key === key);
  return {
    listed,
    own: (key: string) => key.startsWith(OWN),
    /** One of them opened: what the window shows for it, else its first button's. */
    open(key: string): void {
      const e = one(key);
      (e?.open ?? e?.actions?.[0]?.run)?.();
    },
    /** A button of one pressed, in the bar or the list. */
    act(key: string, action: string): void {
      one(key)?.actions?.find((a) => a.id === action)?.run();
    },
    dismiss(key: string): void {
      const e = one(key);
      if (e?.dismiss) e.dismiss();
      else if (e) dismissed.value = new Set([...dismissed.value, key]);
    },
  };
}
