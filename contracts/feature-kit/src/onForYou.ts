// Whether a person's feature (`"scope": "person"`, 0417 §10) is on for you (1000 R7): one function, the page's and the
// host's, so that what the page runs and what the host runs for you are said the same way. Your choices (0657, 0699):
// what the server keeping your identity sets for you always (`fixed`), over every switch of yours; else as set on this
// device, else for the open workspace, else your default; where you never switched it, as that server sets it at
// first, else as its manifest's `onByDefault` says. A feature listed with another (0667) is switched as that one.

/** What is switched for you, as the page and the host read it: each a feature's id (as `switchedAs` says it) and on or off. */
export interface PersonChoices {
  /** Your default, everywhere (0657): the switch in Settings › Components' list. */
  person: Readonly<Record<string, boolean>>;
  /** Set otherwise for the open workspace (0657), over your default; none where no workspace is open. */
  workspace?: Readonly<Record<string, boolean>>;
  /** Set otherwise on this device (0657), over the workspace's and your default. */
  here?: Readonly<Record<string, boolean>>;
  /**
   * What the server keeping your identity sets for you (0699): a component on or off at first, under your own switch;
   * or always (`fixed`), over every switch of yours.
   */
  server?: Readonly<Record<string, Readonly<{ on: boolean; fixed: boolean }>>>;
}

/** A feature as its choice is read: its id, the feature it is listed with, and its manifest's `onByDefault`. */
export interface SwitchedFeature {
  id: string;
  listedWith?: string;
  onByDefault?: boolean;
}

/**
 * The id a feature's choice is kept under (0667): the feature it is listed with, where its manifest names one
 * (`listedWith`: Library sources, the Library's), so that it is switched with it; its own otherwise.
 */
export const switchedAs = (f: Pick<SwitchedFeature, 'id' | 'listedWith'>): string => f.listedWith ?? f.id;

/** A person's feature the server keeping your identity set always on or off (0699): how; null where it did not. */
export function fixedForYou(f: Pick<SwitchedFeature, 'id' | 'listedWith'>, choices: PersonChoices): boolean | null {
  const set = choices.server?.[switchedAs(f)];
  return set?.fixed ? set.on : null;
}

/**
 * A person's feature as your default has it (0657), before any exception: as that server fixed it; else as you
 * switched it; else as that server sets it at first; else as its manifest says.
 */
export function defaultForYou(f: SwitchedFeature, choices: PersonChoices): boolean {
  const id = switchedAs(f);
  const set = choices.server?.[id];
  return (set?.fixed ? set.on : undefined) ?? choices.person[id] ?? set?.on ?? f.onByDefault === true;
}

/** Whether a person's feature is on for you (1000 R7): as fixed for you; else this device's, the workspace's, your default. */
export function onForYou(f: SwitchedFeature, choices: PersonChoices): boolean {
  const id = switchedAs(f);
  return fixedForYou(f, choices) ?? choices.here?.[id] ?? choices.workspace?.[id] ?? defaultForYou(f, choices);
}
