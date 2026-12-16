// How the clock's rounds rest after rounds that failed (0287: reMarkable asking Kuraa to slow down): `first` after
// one such round, doubled by each in a row, to `most`; a round with no failure ends it. The rounds are the host's
// (ctx.every); what rests is the clock's alone: news of a change still starts a round. Devices' own, for its notebooks
// and its PDF links: no other feature rests so, so not an option of the host's rounds (which would be a new minor of
// `kuraa.host` that Devices would then require, for what two of its own clocks share).

/** The rest after one failed round, and the longest, in ms. */
export interface RestLimits {
  first: number;
  most: number;
}

/** A clock's rest: told how each round went (`after`), asked whether the clock's rounds rest now (`resting`). */
export interface Rest {
  after(failed: boolean): void;
  resting(): boolean;
}

export function restAfterFailures(limits: RestLimits): Rest {
  /** Rounds in a row where something failed, and until when the clock's rounds rest. */
  let failedRounds = 0;
  let until = 0;
  return {
    after(failed) {
      failedRounds = failed ? failedRounds + 1 : 0;
      until = failed ? Date.now() + Math.min(limits.first * 2 ** (failedRounds - 1), limits.most) : 0;
    },
    resting: () => Date.now() < until,
  };
}
