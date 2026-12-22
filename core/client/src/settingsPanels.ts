// What Settings draws of components' settings (0417, 0585, 1009): their panels, each perhaps for a place chosen (0669),
// on a component's page (ComponentPage) or as the cards of a topic (SettingsTopic).

/** A place your settings may be drawn for (0669): your default, this device, a workspace. */
export interface SettingsAt {
  key: string;
  label: string;
  /** Set otherwise there. */
  set: boolean;
  /** What it sets otherwise given up (not for your default). */
  reset?: () => void;
}
/** A place a component's panel may be drawn for. */
export interface PagePlace extends SettingsAt {
  /** The panel drawn for it: the same function each time, so it is not drawn again as the page is. */
  mount: (el: HTMLElement) => () => void;
}
/** A settings panel of a feature's, at one level (`shell.settings`, 0417). */
export interface PagePanel {
  key: string;
  /** Its feature's id: in its menu's test ids. */
  feature: string;
  /** Its own heading, as its component says it (`SettingsPanel.label`): a topic's card's (1009). */
  label: string;
  /** On a page, another feature's, listed with this one (0667): its name, over its panel. */
  title?: string;
  /** Whom it is for. */
  note: string;
  mount: (el: HTMLElement) => () => void;
  testid: string;
  /** Where it may be drawn for (0669), your default first: a *For* menu over it. */
  places?: PagePlace[];
}

/** A component's card in a topic (1009): its settings; or, where they cannot be shown, why, and its switch. */
export interface TopicCard {
  id: string;
  title: string;
  /** Whom its settings are for, where not you alone. */
  who: string | null;
  panels: PagePanel[];
  /** Not in use: what keeps it from being (null: only that it is off), turning it on where this person may, and whether that is set place by place, on its page. */
  off: { why: string | null; turnOn: (() => void) | null; byPlace: boolean } | null;
}

/** Formatting as you type, a card of Editor's (1009), for a place (0662): each format, on or off there. */
export interface FormattingPlace extends SettingsAt {
  on: (format: string) => boolean;
  /** Set otherwise somewhere (your default's alone). */
  mixed: (format: string) => boolean;
  toggle: (format: string, on: boolean) => void;
}
export interface FormattingFormat {
  id: string;
  label: string;
  title: string;
}
