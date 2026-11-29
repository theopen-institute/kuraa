// The annotations feature's words: those said since 0136 (the rest are still where they are used).

export const S = {
  /** Who made an annotation, where neither its file's owner nor the annotation names anybody. */
  someone: 'Someone',
  /**
   * Said quietly (a title) where an annotation names a writer other than whose own file it is in (0136): shown as the
   * file's owner, the one who wrote it; a name changed since in Settings › You says so too.
   */
  namedOther: (name: string) => `It names its writer “${name}”: shown is whose own file it is in, which only they may change.`,
};
