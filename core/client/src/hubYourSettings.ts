// Your settings where a hub keeps them, as its API asks of them (0205, 0376, 0461, 0471, 0582, 0699): your settings,
// the workspaces you are in that your other computers hold, your own themes. One area of HubApi (hubApi.ts), as
// `hub.yourSettings` (0792 R8). Each route asked as its definition says (core-routes' HUB_YOURS: 0831 L8).
import type { Theme, ThemeBase, ThemeDraft } from '@kuraa-writer/theme-kit';
import { HUB_YOURS, type OwnTheme, type SetBy, type YouSettings, type YourWorkspace, type YoursNow, type YouStep } from '@kuraa-writer/core-routes';
import { ApiError, type HubAsk } from './hostApi.js';
export type { SetBy, YourWorkspace, YoursNow } from '@kuraa-writer/core-routes';

/** Your workspaces as the hub answered, what an older one leaves out filled in. */
const yoursNowOf = (r: Partial<YoursNow> & { workspaces: YourWorkspace[] }): YoursNow => ({
  workspaces: r.workspaces, arriving: r.arriving ?? false, ...(r.stalled ? { stalled: true } : {}), computers: r.computers ?? [], ...(r.where ? { where: r.where } : {}), ...(r.ask ? { ask: r.ask } : {}),
});

/** Whether a hub's refusal says that it awaits your settings from another device of yours (1092), not that it keeps none. */
export const settingsAwaited = (e: unknown): boolean => e instanceof ApiError && e.status === 404 && (e.body as { awaited?: unknown } | null | undefined)?.awaited === true;

/** Your settings where a hub keeps them (`hub.yourSettings`). */
export class HubYourSettings {
  constructor(private readonly hub: HubAsk) {}

  /** Your settings, where the hub keeps them (0205); null where it does not (the page keeps them, as before). */
  async you(): Promise<YouSettings | null> {
    try {
      return (await this.hub.call(HUB_YOURS.you)).settings;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * The workspaces you are in that another computer of yours holds and this one does not (0376), each with the computers
   * that hold it, by name; null where the hub keeps no settings of yours.
   */
  async yours(): Promise<YourWorkspace[] | null> {
    return (await this.yoursNow())?.workspaces ?? null;
  }

  /** The same, with whether your settings are still arriving and when this device last heard from your others (0461). */
  async yoursNow(): Promise<YoursNow | null> {
    try {
      return yoursNowOf(await this.hub.call(HUB_YOURS.yours));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Your settings awaited from another device no longer (1018): this device goes on with its own. */
  async startHere(): Promise<void> {
    await this.hub.call(HUB_YOURS.startHere);
  }

  /**
   * In a browser signed in to a server (0467): your computers connected to it asked for your workspaces, as you confirm
   * with your passkey; the list as they answered. Why not (thrown): none connected, not confirmed, none answered.
   */
  async askYours(): Promise<YoursNow> {
    return yoursNowOf(await this.hub.call(HUB_YOURS.ask));
  }

  /** Your own themes, kept with your settings (0471, step 5). */
  yourThemes(): Promise<OwnTheme[]> {
    // Null only where your settings stopped being read there between being asked and answering: passed on, as it came.
    return this.hub.call(HUB_YOURS.themes).then((r) => r.themes as OwnTheme[]);
  }

  /** One of your themes kept, with its fonts in its `fontFiles`' order (null: those it has), the colours it waits on (0559) and the theme it was based on (0566); your themes now. */
  saveYourTheme(id: string, theme: Theme, fonts: ArrayBuffer[] | null, draft: ThemeDraft | null = null, base: ThemeBase | null = null): Promise<OwnTheme[]> {
    const base64 = (b: ArrayBuffer) => {
      const bytes = new Uint8Array(b);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return this.hub.call(HUB_YOURS.saveTheme, { params: { id }, body: { theme, ...(fonts ? { fonts: fonts.map(base64) } : {}), ...(draft ? { draft } : {}), ...(base ? { base } : {}) } }).then((r) => r.themes as OwnTheme[]);
  }

  /** One of your themes taken away, with its fonts; your themes now. */
  removeYourTheme(id: string): Promise<OwnTheme[]> {
    return this.hub.call(HUB_YOURS.removeTheme, { params: { id } }).then((r) => r.themes as OwnTheme[]);
  }

  /** A font one of your themes brings, by its file. */
  async yourThemeFont(id: string, file: string): Promise<ArrayBuffer> {
    return (await this.hub.call(HUB_YOURS.themeFont, { params: { id }, query: { file } })).arrayBuffer();
  }

  /**
   * Your settings and whether the hub only reads them (0582: another process on that computer keeps them, or `pnpm dev`);
   * with `fill`, first filling in what is not set yet where it keeps them. Null where it keeps none; `awaited` where it
   * waits for them from another device of yours (1092).
   */
  async youAsKept(fill?: YouSettings): Promise<{ settings: YouSettings; readOnly: boolean; setBy: SetBy | null } | 'awaited' | null> {
    try {
      const r: { settings: YouSettings; readOnly?: true; setBy?: SetBy } = fill ? await this.hub.call(HUB_YOURS.change, { body: { change: fill, fill: true } }) : await this.hub.call(HUB_YOURS.you);
      return { settings: r.settings, readOnly: r.readOnly === true, setBy: r.setBy ?? null };
    } catch (e) {
      if (settingsAwaited(e)) return 'awaited';
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * Change some of your settings (with `fill`, only those not set yet); what they are now. `steps`, what was changed of
   * them, made over what the hub keeps, and how long `ago` where not now (1093).
   */
  changeYou(change: YouSettings, fill = false, made: { steps?: YouStep[]; ago?: number } = {}) {
    return this.hub.call(HUB_YOURS.change, { body: { change, ...(fill ? { fill } : {}), ...made } }).then((r) => r.settings);
  }
}
