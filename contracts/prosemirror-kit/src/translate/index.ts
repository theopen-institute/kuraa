// The translations that serve prosemirror-kit's older majors (0434 §4; SERVED, in points.ts): one step from each served major to
// the next, each in a file of its own beside this one (`shell-tabs-1.ts`: `translation<Tab2, Tab>('shell.tabs', 1, …)`),
// pure functions over the two majors' declarations, listed here. None yet: no point has had a major since the kits
// were first published (none has been yet). Each step as feature-kit's `PointTranslation`
// says it, written out here, as this kit depends on no other (0434 §1).
/** Every step of prosemirror-kit's translations. */
export const TRANSLATIONS: readonly {
  readonly point: string;
  readonly from: number;
  readonly given?: (newer: never) => unknown;
  readonly contributed?: (older: never) => unknown;
}[] = [];
