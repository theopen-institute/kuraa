// Notices (0391, step 1): what features and the core say the person should hear of while Kuraa is not in front, shown
// as the system's notifications where the System notifications component is on for this device (a device's feature,
// 0417 §10: Settings › This device) and the person has not turned the kind off (their settings: `features.notifications`). Shown through the device's own app (the
// host's platform `notify`) where there is one; where there is none (a server, a browser's host), the workspace's
// pages are told, and the component's client half shows it through the page's own. Said and forgotten.
import { randomBytes } from './crypto.js';
import { NOTIFICATIONS_FEATURE, noticeKindOn, noticeOf, type Notice } from '@kuraa-writer/feature-kit';
import type { Platform, SystemNotification } from '@kuraa-writer/platform-kit';
import type { YouSettings } from './you.js';

export interface NoticesOptions {
  /** The device's platform, as its app offers it to the host. */
  platform: Platform;
  /** Whose they are, on a device several people are signed in on (0479): `SystemNotification.person`. */
  person?(): string;
  /** The person's settings, where the hub keeps them; null: none (each kind on). */
  you(): Promise<YouSettings | null>;
  /** Whether the component is on here (this device has it on: a device's feature, 0417 §10), the notice of a workspace or of none. */
  on(workspace: string | null): boolean;
  /** Tell a workspace's pages to show it (no notify of the host's own): false where none of them is open. */
  tellPages(workspace: string, notification: SystemNotification): boolean;
  log(message: string): void;
}

/** What became of a notice: shown by the system, told to the pages, or neither (`off`: not wanted; `unshown`: Kuraa is in front, or not allowed). */
export type NoticeOutcome = 'shown' | 'told' | 'off' | 'unshown';

export class Notices {
  constructor(private readonly o: NoticesOptions) {}

  /** A notice of a workspace's (a click opens its document), or of none (an update). */
  async say(workspace: string | null, given: Notice): Promise<NoticeOutcome> {
    const notice = noticeOf(given);
    if (!notice || !this.o.on(workspace)) return 'off';
    const you = await this.o.you().catch(() => null);
    if (!noticeKindOn(you?.features?.[NOTIFICATIONS_FEATURE], notice.kind)) return 'off';
    const person = this.o.person?.();
    const n: SystemNotification = {
      title: notice.title,
      ...(notice.body ? { body: notice.body } : {}),
      // Each with a tag: told to several pages at once (a browser's tabs), it is shown once.
      tag: notice.tag ?? `${notice.kind}:${randomBytes(9).toString('base64url')}`,
      ...(workspace ? { open: { workspace, ...(notice.path ? { path: notice.path } : {}), ...(person ? { person } : {}) } } : {}),
      ...(person ? { person } : {}),
    };
    const notify = this.o.platform.get('notify');
    if (notify) {
      const shown = await notify.show(n).catch((e: Error) => {
        this.o.log(`a notification could not be shown: ${e.message}`);
        return false;
      });
      return shown ? 'shown' : 'unshown';
    }
    return workspace && this.o.tellPages(workspace, n) ? 'told' : 'unshown';
  }
}
