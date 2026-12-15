// An error that carries the HTTP status to answer with. Anything else thrown
// while answering a request is a 500. The errors the host and the sync core share, in the sync core's leaf (peers/base,
// 0792 R2).
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** A join turned away by the workspace's devices (a link used, revoked or expired), not one that reached none (0702, low). */
export class LinkRefused extends HttpError {
  constructor(message: string) {
    super(400, message);
    this.name = 'LinkRefused';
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
