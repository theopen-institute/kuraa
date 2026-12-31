// Notifications' page part (0391; 0417 §3): a person's feature (1114 §6), on or off in Settings › Components;
// on its page there, whether this device interrupts you (1114 §7; the kinds' switches are the core's, one of your
// settings), and asking you once,
// while Kuraa is in front, whether the system may show them (a phone asks only then; a browser only from a click, so
// its panel has a button for it). Where the host has no app of its own (a server, a browser's), it tells the pages of
// the workspace, and this shows it through the page's own notifications, only while the page is not in front. And the
// list of the device's notifications (1114 §2; list.ts), drawn in the frame the shell opens from its mark; and a dot
// in the file list beside each document something new is about (§5), as a mark on its file.
//
// Sealed (0426): it imports only the page's kit and its own files; what it draws is its own (`notifications-…`,
// styles.css) or feature-ui's common classes (`pref-check`, `pref-hint`, `muted`, `empty`).
// dev/tools/component-test/test/sealed.test.ts checks it as a component from elsewhere.
import { contribute, definePage, KURAA_FILE_MARKS, KURAA_PAGE_NOTIFICATIONS, SHELL_NOTIFICATIONS, SHELL_SETTINGS, type FileMark, type PageContext, type PageNotificationsService } from '@kuraa-writer/page-kit';
import type { SystemNotification } from '@kuraa-writer/platform-kit';
import { freshPaths, mountList } from './list.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

/** A notification the host told the pages to show: `{ notification }`, or null. */
export function toldOf(message: unknown): SystemNotification | null {
  const n = (message as { notification?: unknown } | null)?.notification as SystemNotification | undefined;
  return n && typeof n.title === 'string' && n.title ? n : null;
}

/** A notification the host told the pages to take away (0651): `{ withdraw: tag }`, its tag, or null. */
export function withdrawnOf(message: unknown): string | null {
  const tag = (message as { withdraw?: unknown } | null)?.withdraw;
  return typeof tag === 'string' && tag ? tag : null;
}

/** What is this device's (1114 §7): whether it interrupts you, and asking the system where it can. The kinds' switches are the core's. */
function mountSettings(el: HTMLElement, ctx: PageContext, list: PageNotificationsService | null): () => void {
  el.classList.add('notifications-settings');
  let stopped = false;
  let unlisten = () => {};
  // Notifications on this device (1114 §7), the device's: whether it interrupts you; the list stays. Where it is
  // this page's to say.
  const here = document.createElement('label');
  here.className = 'pref-check';
  here.hidden = true;
  const hereBox = document.createElement('input');
  hereBox.type = 'checkbox';
  hereBox.dataset.testid = 'notifications-here';
  hereBox.addEventListener('change', () => {
    const on = hereBox.checked;
    void list?.setHere(on).catch(() => (hereBox.checked = !on));
  });
  here.append(hereBox, ` ${S.here}`);
  el.append(here);
  void list?.here().then(
    (on) => {
      if (on === null || stopped) return;
      hereBox.checked = on;
      here.hidden = false;
    },
    () => undefined,
  );
  const notify = ctx.platform('notify');
  const said = document.createElement('p');
  said.className = 'pref-hint';
  if (notify) {
    const allow = document.createElement('button');
    allow.type = 'button';
    allow.textContent = S.allow;
    allow.dataset.testid = 'notifications-allow';
    // Refused, only the person can say otherwise, in the system's own settings: the button opens them, where the app can
    // (1123), and what they said there is read as they come back.
    let refused = false;
    const told = (yes: boolean) => {
      refused = !yes;
      allow.hidden = yes;
      allow.textContent = refused && notify.openSettings ? S.openSettings : S.allow;
      said.textContent = yes ? S.allowed : notify.openSettings ? S.refused : S.notAllowed;
    };
    allow.addEventListener('click', () => {
      if (refused && notify.openSettings) {
        void notify.openSettings().then((opened) => {
          if (!opened) said.textContent = S.notAllowed;
        });
        return;
      }
      void notify.allow().then((yes) => {
        told(yes);
        ctx.you.set({ ...ctx.you.get(), asked: true });
      });
    });
    const back = () => {
      if (refused && notify.openSettings) void notify.allow().then((yes) => { if (yes && !stopped) told(true); }, () => undefined);
    };
    window.addEventListener('focus', back);
    unlisten = () => window.removeEventListener('focus', back);
    el.append(allow);
  } else {
    said.textContent = S.none;
  }
  el.append(said);
  return () => {
    stopped = true;
    unlisten();
  };
}

export const notificationsClient = definePage('notifications', (ctx) => {
  // Asked once, while Kuraa is in front: on a phone, the only time the system asks; in a browser, where it may ask
  // without a click (else the panel's button asks).
  const notify = ctx.platform('notify');
  if (notify && ctx.you.get().asked !== true) {
    void notify.allow().then(() => ctx.you.set({ ...ctx.you.get(), asked: true }), () => undefined);
  }
  ctx.onMessage((message) => {
    const n = toldOf(message);
    if (n) void ctx.platform('notify')?.show(n);
    const tag = withdrawnOf(message);
    if (tag) void ctx.platform('notify')?.withdraw?.(tag);
  });
  // The documents something new is about (1114 §5), of the open workspace: marked wherever files are shown, until
  // each is seen (its document opened, the list opened) or dismissed.
  // Where the page gives no list (the fakes, unsaid), none is marked.
  const list: PageNotificationsService | null = ctx.service(KURAA_PAGE_NOTIFICATIONS);
  let fresh = list ? freshPaths(list.now(), list.workspaceOf) : new Set<string>();
  list?.onChange((now) => {
    const next = freshPaths(now, list.workspaceOf);
    const same = next.size === fresh.size && [...next].every((p) => fresh.has(p));
    fresh = next;
    if (!same) ctx.files.marksChanged();
  });
  return {
    contributes: [
      contribute(KURAA_FILE_MARKS, { mark: (path): FileMark | null => (fresh.has(path) ? { label: S.freshHere, color: 'var(--accent)', testid: `new:${path}` } : null) }),
      contribute(SHELL_SETTINGS, { place: 'device', label: S.label, inline: true, mount: (el) => mountSettings(el, ctx, list) }),
      // The list (1114 §2): the device's notifications, asked for as it is opened.
      contribute(SHELL_NOTIFICATIONS, { mount: (el, frame) => mountList(el, frame, ctx.service(KURAA_PAGE_NOTIFICATIONS)) }),
    ],
    styles: STYLES,
  };
});

export const clients = { notifications: notificationsClient };

// Its manifest's page module (0333): the feature's page part.
export default notificationsClient;
