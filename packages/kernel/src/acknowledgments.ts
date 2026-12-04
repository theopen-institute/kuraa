// An open-source project a part of Kuraa rests on, as Settings › Acknowledgments shows it (0267): the core's own in
// the client (acknowledgments.ts), and each component's beside them, said by the component (its run component, its
// feature or its block renderer: `acknowledges`), so that a project comes and goes with what brings it.

/** The groups Settings › Acknowledgments shows, by what the projects in each do in Kuraa: in its order, most important first. */
export const ACKNOWLEDGMENT_GROUPS = ['editing', 'together', 'documents', 'fonts', 'platform', 'programs'] as const;
export type AcknowledgmentGroup = (typeof ACKNOWLEDGMENT_GROUPS)[number];

export interface Acknowledgment {
  /** The project's name: `Pandoc`. */
  name: string;
  /** Its licence, as its project states it (SPDX where it has one). */
  licence: string;
  /** Its page: a web address (http, https). */
  url: string;
  /** What it does in Kuraa, in a sentence. */
  about: string;
  /** Where Settings shows it: `programs` for one used where it is installed, not part of the app. */
  group: AcknowledgmentGroup;
}

const LIMIT = 300;

/** What is wrong with an acknowledgment, in words, or null. */
export function acknowledgmentProblem(a: unknown): string | null {
  if (!a || typeof a !== 'object') return 'an acknowledgment is an object: { name, licence, url, about, group }';
  const o = a as Record<string, unknown>;
  for (const k of ['name', 'licence', 'about'] as const) {
    if (typeof o[k] !== 'string' || !o[k].trim() || o[k].length > LIMIT) return `an acknowledgment's "${k}" is words, up to ${LIMIT} characters`;
  }
  if (typeof o.url !== 'string' || !/^https?:\/\/\S+$/.test(o.url)) return `the acknowledgment of ${String(o.name)} has a web address (http, https) as its "url"`;
  if (!ACKNOWLEDGMENT_GROUPS.includes(o.group as AcknowledgmentGroup)) return `the acknowledgment of ${String(o.name)} is in one of the groups ${ACKNOWLEDGMENT_GROUPS.join(', ')}`;
  return null;
}

/** A component's acknowledgments, those that are not what they say left out (each said by `skipped`). */
export function acknowledgmentsOf(list: unknown, skipped: (why: string) => void = () => undefined): Acknowledgment[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    skipped('its "acknowledges" is a list');
    return [];
  }
  return list.filter((a): a is Acknowledgment => {
    const why = acknowledgmentProblem(a);
    if (why) skipped(why);
    return !why;
  });
}
