// What the window itself knows waits, as entries of the one list (ownNotifications.ts; 1114 §1–§3): each a key, its
// words and its buttons done by the window; what is urgent of them takes the bar, not the mark; dismissed for good
// where the window remembers that itself, else while it is open and while it stays true.
import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';
import type { UpdateWaiting } from '../src/appKeys.js';
import { waitingOf } from '../src/notificationList.js';
const OWN_BACKUP = 'page::backup';
import { notKeptEntry, OWN_NOT_KEPT, OWN_UPDATE, updateEntry, useOwnNotifications, type OwnEntry } from '../src/ownNotifications.js';

describe('the window’s own that wait (1114)', () => {
  it('are entries of the one list: an update and a backup wanted in the mark, changes not kept in the bar; their buttons done by the window', async () => {
    const did: string[] = [];
    const update = ref<UpdateWaiting | null>({ kind: 'ready', version: '9.0.0', notice: { kind: 'info', text: 'Kuraa 9 is ready', actions: [{ label: 'Restart now', run: () => void did.push('restart') }] } } as UpdateWaiting);
    const backup = ref(true);
    const backupEntry: OwnEntry = { key: OWN_BACKUP, kind: 'backup', title: 'No backup', actions: [{ id: 'add', label: 'Add a backup…', run: () => void did.push('add a backup') }] };
    const notKept = ref(2);
    const own = useOwnNotifications(() => [
      ...(update.value ? [updateEntry(update.value, () => void did.push('update said'))] : []),
      ...(backup.value ? [backupEntry] : []),
      ...(notKept.value ? [notKeptEntry(notKept.value, () => void did.push('see'), () => void (notKept.value = 0))] : []),
    ]);
    expect(own.listed.value.map((n) => [n.key, n.importance, n.nature, (n.actions ?? []).map((a) => a.label).join('|')])).toEqual([
      [OWN_UPDATE, 'normal', 'condition', 'Restart now'],
      [OWN_BACKUP, 'normal', 'condition', expect.any(String)],
      [OWN_NOT_KEPT, 'urgent', 'condition', 'See them…'],
    ]);
    expect(own.listed.value[2]!.title).toBe('Your changes to 2 files were not kept.');
    const keys = () => {
      const { urgent, waits } = waitingOf(own.listed.value);
      return [urgent.map((n) => n.key), waits.map((n) => n.key)];
    };
    expect(keys()).toEqual([[OWN_NOT_KEPT], [OWN_UPDATE, OWN_BACKUP]]);
    expect([own.own(OWN_NOT_KEPT), own.own('core:w1:held')]).toEqual([true, false]);
    // Opened from the mark: what the window shows for it, else its first button. A button pressed: done by the window.
    own.open(OWN_UPDATE);
    own.open(OWN_BACKUP);
    own.act(OWN_UPDATE, '0');
    own.act(OWN_NOT_KEPT, 'see');
    own.act(OWN_NOT_KEPT, 'other');
    expect(did).toEqual(['update said', 'add a backup', 'restart', 'see']);
    // Dismissed: the update for as long as the window is open and it waits (in the list still); changes not kept for
    // good, as the window remembers them seen, so they are over.
    own.dismiss(OWN_UPDATE);
    own.dismiss(OWN_NOT_KEPT);
    expect(keys()).toEqual([[], [OWN_BACKUP]]);
    expect(own.listed.value.map((n) => [n.key, !!n.dismissed])).toEqual([[OWN_UPDATE, true], [OWN_BACKUP, false]]);
    // Over, and true again later: another, not dismissed.
    update.value = null;
    await nextTick();
    update.value = { kind: 'held', version: '9.1.0', notice: { kind: 'info', text: 'Held' } } as UpdateWaiting;
    await nextTick();
    expect(keys()).toEqual([[], [OWN_UPDATE, OWN_BACKUP]]);
  });
});
