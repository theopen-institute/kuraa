// What Check for Updates… shows as updating goes (update-view.ts): a bar while
// it looks and downloads, how far and how fast, then Restart Now or Later.
import { describe, expect, it } from 'vitest';
import { bytes, updateView } from '../src/update-view.js';

describe('the updates window', () => {
  it('shows a bar that goes while it looks, and while a download has not said its size', () => {
    expect(updateView({ kind: 'checking' }, '0.1.6')).toMatchObject({ message: 'Checking for updates…', progress: null, buttons: [{ choice: 'hide' }] });
    expect(updateView({ kind: 'downloading', version: '0.1.7', progress: null }, '0.1.6')).toMatchObject({ message: 'Downloading Kuraa 0.1.7…', detail: 'Starting the download…', progress: null });
  });

  it('shows how far a download has come, how much of how much, and how fast, staying open with Hide', () => {
    const v = updateView({ kind: 'downloading', version: '0.1.7', progress: { percent: 42.5, transferred: 41_700_000, total: 98_100_000, bytesPerSecond: 4_150_000 } }, '0.1.6');
    expect(v.progress).toBeCloseTo(0.425);
    expect(v.detail).toBe('42 MB of 98 MB · 4.2 MB a second');
    expect(v.buttons).toEqual([{ choice: 'hide', label: 'Hide' }]);
    // No speed yet: not said.
    expect(updateView({ kind: 'downloading', version: '0.1.7', progress: { percent: 1, transferred: 900, total: 90_000, bytesPerSecond: 0 } }, '0.1.6').detail).toBe('900 B of 90 KB');
  });

  it('offers Restart Now, then Later, once ready; says the latest, failures and a copy that does not update', () => {
    expect(updateView({ kind: 'ready', version: '0.1.7' }, '0.1.6')).toMatchObject({ message: 'Kuraa 0.1.7 is ready.', progress: 1, buttons: [{ choice: 'restart', label: 'Restart Now' }, { choice: 'later', label: 'Later' }] });
    expect(updateView({ kind: 'none' }, '0.1.6')).toMatchObject({ message: 'Kuraa 0.1.6 is the latest version.', buttons: [{ choice: 'ok' }] });
    expect(updateView({ kind: 'none' }, '0.1.6').progress).toBeUndefined();
    expect(updateView({ kind: 'failed', message: 'net::ERR_INTERNET_DISCONNECTED' }, '0.1.6')).toMatchObject({ tone: 'warning', detail: 'net::ERR_INTERNET_DISCONNECTED', buttons: [{ choice: 'ok' }] });
    expect(updateView({ kind: 'off', why: 'run from the repository' }, '0.1.6').message).toBe('This copy of Kuraa does not update itself (run from the repository).');
  });

  it('warns of a release that would leave servers behind, Later first, Update Anyway beside it, its notes too (0293)', () => {
    const one = updateView({ kind: 'held', version: '0.23.0', servers: [{ server: 'hub', workspace: 'Notes', release: '0.19.2' }], notes: 'https://github.com/someone/kuraa/releases/tag/v0.23.0' }, '0.22.0');
    expect(one).toMatchObject({ message: 'Kuraa 0.23.0 is out.', tone: 'warning', notes: 'Release Notes', buttons: [{ choice: 'later', label: 'Later' }, { choice: 'anyway', label: 'Update Anyway' }] });
    expect(one.detail).toBe('It can’t sync with the server hub (Notes): it runs an older Kuraa and doesn’t update itself. Update the server first, or that workspace stops syncing with it. It installs anyway in a week.');
    expect(one.progress).toBeUndefined();
    const two = updateView({ kind: 'held', version: '0.23.0', servers: [{ server: 'hub', workspace: 'Notes', release: '0.19.2' }, { server: 'box', workspace: 'Book', release: null }] }, '0.22.0');
    expect(two.detail).toBe('It can’t sync with the servers hub (Notes) and box (Book): they run an older Kuraa and don’t update themselves. Update the servers first, or those workspaces stop syncing with them. It installs anyway in a week.');
    // One server holding several workspaces is named once, with each of them (0937).
    const same = updateView({ kind: 'held', version: '0.23.0', servers: [{ server: 'hub', workspace: 'Notes', release: '0.19.2' }, { server: 'hub', workspace: 'Book', release: '0.19.2' }, { server: 'hub', workspace: 'Misc.', release: '0.19.2' }] }, '0.22.0');
    expect(same.detail).toBe('It can’t sync with the server hub (Notes, Book and Misc.): it runs an older Kuraa and doesn’t update itself. Update the server first, or those workspaces stop syncing with it. It installs anyway in a week.');
  });

  it('says a release not downloaded while the device saves data, Download Now first, its notes too (0389)', () => {
    const view = updateView({ kind: 'waiting', version: '0.23.0', notes: 'https://github.com/someone/kuraa/releases/tag/v0.23.0' }, '0.22.0');
    expect(view).toMatchObject({ message: 'Kuraa 0.23.0 is out.', tone: 'info', notes: 'Release Notes', buttons: [{ choice: 'download', label: 'Download Now' }, { choice: 'later', label: 'Later' }] });
    expect(view.detail).toContain('to save data');
    expect(view.progress).toBeUndefined();
  });

  it('offers Release Notes while downloading and once ready, when the release says where its notes are (0143)', () => {
    const notes = 'https://github.com/someone/kuraa/releases/tag/v0.1.7';
    expect(updateView({ kind: 'downloading', version: '0.1.7', progress: null, notes }, '0.1.6').notes).toBe('Release Notes');
    expect(updateView({ kind: 'ready', version: '0.1.7', notes }, '0.1.6')).toMatchObject({ notes: 'Release Notes', buttons: [{ choice: 'restart' }, { choice: 'later' }] });
    expect(updateView({ kind: 'ready', version: '0.1.7', notes: null }, '0.1.6').notes).toBeUndefined();
    expect(updateView({ kind: 'ready', version: '0.1.7' }, '0.1.6').notes).toBeUndefined();
  });

  it('shows the notes themselves where the release has them, their page then a link beside them (0262)', () => {
    const notes = 'https://github.com/someone/kuraa/releases/tag/v0.1.7';
    const v = updateView({ kind: 'ready', version: '0.1.7', notes, text: '## New\n\n- Kept in the menu bar\n\n<b>bold?</b>' }, '0.1.6');
    expect(v.whatsNew).toContain('<h2>New</h2>');
    expect(v.whatsNew).toContain('&lt;b&gt;');
    expect(v.notes).toBe('View on GitHub');
    expect(updateView({ kind: 'downloading', version: '0.1.7', progress: null, text: '- Things' }, '0.1.6')).toMatchObject({ whatsNew: '<ul>\n<li>Things</li>\n</ul>\n' });
    expect(updateView({ kind: 'downloading', version: '0.1.7', progress: null, text: '- Things' }, '0.1.6').notes).toBeUndefined();
    expect(updateView({ kind: 'ready', version: '0.1.7', notes, text: null }, '0.1.6')).toMatchObject({ notes: 'Release Notes' });
    expect(updateView({ kind: 'ready', version: '0.1.7', notes }, '0.1.6').whatsNew).toBeUndefined();
  });

  it("shows the notes of each release since the version running, newest first, each under its version (0296)", () => {
    const page = (v: string) => `https://github.com/someone/kuraa/releases/tag/v${v}`;
    const v = updateView(
      { kind: 'ready', version: '0.1.9', notes: page('0.1.9'), text: '- Nine', earlier: [{ version: '0.1.8', notes: page('0.1.8'), text: '- Eight' }, { version: '0.1.7<b>', notes: 'javascript:alert(1)', text: '- Seven' }] },
      '0.1.6',
    );
    expect(v.whatsNew?.match(/<h2 class="version">.*?<\/h2>/g)).toEqual([`<h2 class="version"><a href="${page('0.1.9')}">Kuraa 0.1.9</a></h2>`, `<h2 class="version"><a href="${page('0.1.8')}">Kuraa 0.1.8</a></h2>`, '<h2 class="version">Kuraa 0.1.7&lt;b&gt;</h2>']);
    expect(v.whatsNew?.indexOf('Nine')).toBeLessThan(v.whatsNew!.indexOf('Eight'));
    expect(v.notes).toBe('View on GitHub');
    // Without notes of its own, the earlier ones still; one release alone, under no heading.
    expect(updateView({ kind: 'ready', version: '0.1.9', earlier: [{ version: '0.1.8', text: '- Eight' }] }, '0.1.7').whatsNew).toBe('<ul>\n<li>Eight</li>\n</ul>\n');
  });

  it('says sizes as people read them', () => {
    expect([bytes(512), bytes(840_000), bytes(1_250_000), bytes(98_100_000), bytes(2_400_000_000)]).toEqual(['512 B', '840 KB', '1.3 MB', '98 MB', '2.4 GB']);
  });
});
