// `platform.notify` (0391; 1.1 clear, 0402; 1.2 a person's, 0479; 1.3 withdraw, 0651; 1.4 badge, 1114; 1.5 openSettings, 1123): the system's
// notifications.
// A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * A notification (0391): what the system shows the person while Kuraa is not in front, in its own place for them
 * (Notification Centre, the lock screen).
 */
export interface SystemNotification {
  /** Its first line: what happened. */
  title: string;
  /** A line or two more. */
  body?: string;
  /** One of a kind at a time: showing another with the same tag takes the last one's place (sync trouble, say). */
  tag?: string;
  /**
   * What clicking it opens: a document of a workspace, by the workspace's id and the document's path; else the app. On
   * a device of several people (0479), whose workspace it is (`person`, as `SystemNotification.person`).
   */
  open?: { workspace: string; path?: string; person?: string };
  /**
   * Whose it is, on a device several people are signed in on at once (0479): a word of letters and digits naming them
   * on this device. Their own taken away as they sign out (`clear(person)`), and a tag is theirs alone.
   * @since platform.notify 1.2
   */
  person?: string;
}

/**
 * The system's notifications (0391), shown only while Kuraa is not in front (the system's own rule in an app; a
 * browser's page while it is not focused). Asked of the person the first time one would be shown. A click opens what it
 * is about: the page is told (`onOpen`) where it is open, the app opened first where it is not.
 */
export interface NotifyService {
  /** Show it: whether it was (false: the person has not allowed them, or Kuraa is in front). */
  show(notification: SystemNotification): Promise<boolean>;
  /**
   * Ask the person now whether Kuraa may show them, while Kuraa is in front (a phone asks only then, and `show` is for
   * while it is not; a browser asks only from a click): whether they allow them. Asked once; after, what they said.
   */
  allow(): Promise<boolean>;
  /** Told when one is clicked, with what it opens. Returns how to stop. Absent on the host's side: the app opens it. */
  onOpen?(fn: (open: { workspace: string; path?: string; person?: string }) => void): () => void;
  /**
   * Every one of Kuraa's taken away, those shown and those waiting (0402: someone signing out of the device, whose
   * they were); `person`, only theirs (0479: `SystemNotification.person`, since platform.notify 1.2). An app from
   * before does nothing. @since platform.notify 1.1
   */
  clear?(person?: string): Promise<void>;
  /**
   * The one shown with this tag taken away, if it is still there (0651: sync trouble that has ended); `person`, theirs
   * (0479), as it was shown. An app from before does nothing. @since platform.notify 1.3
   */
  withdraw?(tag: string, person?: string): Promise<void>;
  /**
   * The number on the app's icon (1114 §7): how many things are new; 0, none shown. Shown only where the person
   * allows it, as the system has it. An app from before does nothing. @since platform.notify 1.4
   */
  badge?(count: number): Promise<void>;
  /**
   * The system's own settings of Kuraa's notifications opened (1123), where the person has said no to them and only they
   * can say otherwise: whether they were. The page's side alone; absent in a browser, which has none a page can open. An
   * app from before opens nothing: false. @since platform.notify 1.5
   */
  openSettings?(): Promise<boolean>;
}
