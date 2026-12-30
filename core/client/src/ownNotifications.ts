// What the window itself knows waits for you (0514: an update; 0949: your recovery key not saved elsewhere), as
// entries of the device's list (1114 §1, §2): so the mark counts one list and the list shows all that waits. The
// window's until the hub keeps them (1113's step 4): of this window alone, never carried, and dismissed (out of the
// mark, in the list while true) for as long as the window is open.
import { computed, ref, watch, type Ref } from 'vue';
import { NOTIFICATION_ACTIONS_MOST, type NotificationAction, type NotificationListed } from '@kuraa-writer/feature-kit';
import type { UpdateWaiting } from './appKeys.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';

/** Their keys in the list: no hub's (a hub's are `source:workspace:key`). */
export const OWN_UPDATE = 'page::update';
export const OWN_RECOVERY = 'page::recovery';

export interface OwnNotificationsOptions {
  /** An update waiting (0514), its notice said again where it is opened. */
  updateWaiting: Readonly<Ref<UpdateWaiting | null>>;
  /** Your recovery key on this device only (0577, 0949), and Save it… in Settings › You, where it is opened. */
  recoveryHere: Readonly<Ref<boolean>>;
  openRecovery: () => void;
}

/** The window's own that wait: as listed, opened, dismissed. */
export function useOwnNotifications(o: OwnNotificationsOptions) {
  const { notice } = useShellState();
  /** Since when each is true, as this window saw it. */
  const since = new Map<string, number>();
  const dismissed = ref<ReadonlySet<string>>(new Set());
  const one = (key: string, kind: string, title: string, body: string, actions: NotificationAction[]): NotificationListed => {
    if (!since.has(key)) since.set(key, Date.now());
    return { key, source: 'core', kind, nature: 'condition', importance: 'normal', title, body, actions, at: since.get(key)!, ...(dismissed.value.has(key) ? { dismissed: true as const } : {}) };
  };
  /** The update's buttons: its notice's own (Restart now, Update anyway, its release notes), by their place. */
  const updateActions = (w: UpdateWaiting): NotificationAction[] => (w.notice.actions ?? []).slice(0, NOTIFICATION_ACTIONS_MOST).map((a, i) => ({ id: String(i), label: a.label }));
  /** An update first; then your recovery key. */
  const listed = computed((): NotificationListed[] => {
    const w = o.updateWaiting.value;
    return [
      ...(w ? [one(OWN_UPDATE, 'update', w.kind === 'ready' ? S.app.updateReadySign : S.app.updateHeldSign, w.kind === 'ready' ? S.app.updateReadySignTip(w.version) : S.app.updateHeldSignTip(w.version), updateActions(w))] : []),
      ...(o.recoveryHere.value ? [one(OWN_RECOVERY, 'recovery', S.app.recoverySign, S.account.recoveryHere, [{ id: 'save', label: S.account.saveRecovery }])] : []),
    ];
  });
  // One over is another when true again: not dismissed, and since then.
  watch(listed, (now) => {
    const keys = new Set(now.map((n) => n.key));
    for (const key of [...since.keys()]) if (!keys.has(key)) since.delete(key);
    if ([...dismissed.value].some((key) => !keys.has(key))) dismissed.value = new Set([...dismissed.value].filter((key) => keys.has(key)));
  });
  const own = (key: string) => key === OWN_UPDATE || key === OWN_RECOVERY;
  return {
    listed,
    own,
    /** One of them opened: the update's notice said again (Restart now, or Update anyway); your recovery key, Save it…. */
    open(key: string): void {
      if (key === OWN_UPDATE && o.updateWaiting.value) notice.value = o.updateWaiting.value.notice;
      else if (key === OWN_RECOVERY && o.recoveryHere.value) o.openRecovery();
    },
    /** A button of one pressed, in the list: the update's own; your recovery key's Save it…. */
    act(key: string, action: string): void {
      if (key === OWN_UPDATE) o.updateWaiting.value?.notice.actions?.[Number(action)]?.run();
      else if (key === OWN_RECOVERY && o.recoveryHere.value) o.openRecovery();
    },
    dismiss(key: string): void {
      if (own(key)) dismissed.value = new Set([...dismissed.value, key]);
    },
  };
}
