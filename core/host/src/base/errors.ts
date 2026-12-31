// An error that carries the HTTP status to answer with. Anything else thrown
// while answering a request is a 500. The errors the host and the sync core share, in the sync core's leaf (src/base,
// 0792 R2).
export class HttpError extends Error {
  /**
   * `cause`: what failed beneath it, where its message is passed on (a git or file system error answered as a 400): the
   * kind of the answer is that one's (error-kinds.ts, 1000 K7); one of the host's own words has none.
   */
  constructor(readonly status: number, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
  }
}

/** No such file, as its room was closed when it was renamed (to `to`) or deleted (null): said to a page that asks for it late (1125). */
export class FileWent extends HttpError {
  constructor(path: string, readonly to: string | null) {
    super(404, `No such file: ${path}`);
    this.name = 'FileWent';
  }
}

/**
 * A join turned away by the workspace's devices (a link used, revoked or expired), not one that reached none (0702, low).
 * `lasting`: for a reason that trying again will not change (the link itself refused), so a join cut short is not gone
 * on with (1040); not where the device letting it in could not just now, or none that may was online. `removed`: turned
 * away because this device's key was removed from the workspace, so it joins as a new device.
 */
export class LinkRefused extends HttpError {
  readonly lasting: boolean;
  readonly removed: boolean;
  /** Where `removed`: said by the device that made the link, not by another that answered. */
  readonly byMaker: boolean;
  constructor(message: string, o: { lasting?: boolean; removed?: boolean; byMaker?: boolean } = {}) {
    super(400, message);
    this.name = 'LinkRefused';
    this.lasting = o.lasting === true;
    this.removed = o.removed === true;
    this.byMaker = o.byMaker === true;
  }
}

/** Refused (403) where the person did not say it was them when asked (0578): nothing was done. Its kind, for the page's words. */
export class IdentityNotConfirmed extends HttpError {
  readonly code = 'KURAA_NOT_CONFIRMED';
  constructor() {
    super(403, 'You did not confirm it was you, so nothing was done');
  }
}

/** Refused by the workspace's policy: this person is not an admin (decision 0066). */
export class NotAllowed extends Error {
  // Named, so that a feature passing on what the host refused can tell it from its own failures (0196, step 10).
  override name = 'NotAllowed';
}
