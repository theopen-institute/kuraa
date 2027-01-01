// One note at a time (notices.ts): one that holds its place (an Undo) is not put away by plain news, which comes after it.
import { describe, expect, it } from 'vitest';
import { useNotices } from '../src/notices.js';

describe('the app’s note', () => {
  it('that holds its place stays over plain news, which is shown after it; a warning takes its place (1154)', () => {
    const { notice, notify } = useNotices();
    notice.value = { kind: 'info', text: 'Deleted', holds: true };
    notify('Synced');
    notify('3 new files');
    expect(notice.value?.text).toBe('Deleted');
    notice.value = null;
    expect(notice.value).toMatchObject({ text: '3 new files' });
    notice.value = null;
    expect(notice.value).toBeNull();
    notice.value = { kind: 'info', text: 'Deleted', holds: true };
    notify('Could not save', 'warn');
    expect(notice.value?.text).toBe('Could not save');
    notice.value = { kind: 'info', text: 'Deleted', holds: true };
    notice.value = { kind: 'info', text: 'Put back', holds: true };
    expect(notice.value?.text).toBe('Put back');
  });
});
