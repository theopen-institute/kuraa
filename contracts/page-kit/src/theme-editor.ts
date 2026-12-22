// `shell.theme-editor` (0212, 0405, 0557, 0559, 0563, 0566): a theme editor, and what the core gives it. Apart from
// index.ts since 0792 R7.
import type { Theme } from '@kuraa-writer/theme-kit';

/** A theme editor (0212): drawn in a window of the core's for it, opened from Settings › You's theme chooser (1008). */
export interface ThemeEditorPanel {
  /** What it is called where it is offered ("Theme editor"). */
  label: string;
  mount(element: HTMLElement, ctx: ThemeEditorContext): () => void;
}

/** A theme a theme editor's theme may be based on (0566): its key, its name, and the group it is listed in. */
export interface ThemeEditorBase {
  key: string;
  label: string;
  group?: string;
}

/**
 * What a theme editor is given (0212): the theme to start from and the core's ways of showing and keeping one. The
 * core keeps the themes, checks each before it is shown or kept (themeProblem), and chooses the one kept.
 */
export interface ThemeEditorContext {
  /**
   * What to start from: a copy of a theme (Kuraa's own is `{ label: … }` with nothing else), and its id if it is one
   * of the person's own, which `save` then replaces; null for a theme of theirs made anew.
   */
  start: {
    theme: Theme;
    own: string | null;
    /** The fonts it brings as files (0212, step 3), their bytes in its `fontFiles`' order, from wherever it is kept. */
    fonts(): Promise<ArrayBuffer[]>;
    /**
     * The scheme the page is in as the editor opens (light or dark, as chosen in Settings, else the system's): the one
     * to edit first, so the page stays as it was until the person picks the other (0563).
     * @since shell.theme-editor 1.2
     */
    scheme?: 'light' | 'dark';
    /**
     * The theme it is based on (0566), by its key in `bases` and its name: what the editor shows the theme's changes
     * from, and puts a value back to. Where its key is not in `bases` (gone, or not on this computer), Kuraa's own is
     * shown in its place, saying so. Unsaid: Kuraa's own.
     * @since shell.theme-editor 1.3
     */
    base?: ThemeEditorBase;
  };
  /**
   * The themes it may be based on (0566): Kuraa's own first (key ''), then Kuraa's others, a host's and the person's
   * own (but the one being edited), each with the group the theme chooser lists it in. Unsaid: Kuraa's own alone.
   * @since shell.theme-editor 1.3
   */
  bases?: ThemeEditorBase[];
  /**
   * One of `bases`, by its key: its theme and the fonts it brings (as `start.fonts`), for the editor to take what the
   * person has not changed from it; null where it is gone.
   * @since shell.theme-editor 1.3
   */
  base?(key: string): Promise<{ theme: Theme; fonts(): Promise<ArrayBuffer[]> } | null>;
  /**
   * The page shown in a theme while it is edited, in a scheme (light or dark, whatever the system is in), the fonts it
   * brings from the bytes given (in its `fontFiles`' order); null: as chosen.
   */
  preview(theme: Theme | null, scheme?: 'light' | 'dark', fonts?: ArrayBuffer[]): void;
  /**
   * Keep it as one of the person's own, with the fonts it brings (replacing `start.own`, if given), and choose it; else
   * what is wrong with it, in words. Called as often as it changes (Kuraa's editor saves as it goes, 0405), the
   * fonts written again only when they are other bytes; and as the editor is left, from its dispose, still kept.
   * Where only its colours cannot be read (0559), it is kept all the same: those of each such scheme held back as its
   * draft, which `start.theme` gives again, the version kept last's (or the app's own) in use meanwhile; `held` says
   * why, as the theme check does (since shell.theme-editor 1.1). `base`: the key in `bases` of the theme it is based
   * on now (0566), kept beside it, never in it (since shell.theme-editor 1.3; unsaid, as it was).
   */
  save(theme: Theme, fonts?: ArrayBuffer[], base?: string): Promise<{ id: string; held?: string } | { problem: string }>;
  /**
   * The theme of the person's own that `save` made while this editor was open (`start.own` null: a new theme, or a
   * copy) forgotten, with its fonts, and the theme chosen as the editor opened chosen again: for an editor back where
   * it started (Kuraa's, by Revert or Undo, 0409), as if nothing had been changed. Nothing where `save` made none; a
   * `save` after it makes one anew.
   */
  forget(): Promise<void>;
  /**
   * Whether it has changes it could not keep, and why, in words (`save` refused them: the theme's store not reached,
   * say; colours that cannot be read are kept as a draft, 0559); null once it has none. Told as that changes.
   * Its window's Done does not leave while there are such changes: it says why, beside a way to leave without them
   * (0557). Optional: an older core has none.
   * @since shell.theme-editor 1.1
   */
  unsaved?(why: string | null): void;
  /** Leave the editor: its window closed, the page shown in the theme chosen. */
  done(): void;
}
