// Your settings where a hub keeps them, as its API asks of them (0205, 0376, 0461, 0471, 0582, 0699): your settings,
// the workspaces you are in that your other computers hold, your own themes. One area of HubApi (hubApi.ts), as
// `hub.yourSettings` (0792 R8).
import type { Theme, ThemeBase, ThemeDraft } from '@kuraa-writer/theme-kit';
import type { YouSettings } from './apiTypes.js';
import type { ComponentSet } from './hubServers.js';
import type { OwnTheme } from './theme.js';
import { ApiError, type HubAsk } from './hostApi.js';

/** What the server keeping your identity sets for you (0699), by its name; laid over your settings as they are drawn. */
export interface SetBy {
  server: string;
  sets: { components: Record<string, ComponentSet> };
}

/** A workspace you are in, held by another computer of yours and not by this one (0376): offered in the workspaces' menu. */
export interface YourWorkspace {
  /** The workspace's own id (not a hub's id for it: it has none here). */
  id: string;
  name: string;
  /** The computers of yours that hold it, by name, the latest to say so first. */
  on: string[];
  /** Where your personal backups of it are (0445): what it is copied from where none of those answers, or none holds it. */
  backups?: string[];
}

/** Your workspaces offered here, with how far this device has heard from your others (0461). */
export interface YoursNow {
  workspaces: YourWorkspace[];
  /** Your settings are still being brought from another device of yours: none of your workspaces are known yet. */
  arriving: boolean;
  /** Your other devices, as your settings' syncing knows them: connected now, else when last (ms; null: never here). */
  computers: { name: string; online: boolean; lastSeen: number | null }[];
  /**
   * In a browser signed in to a server (0467), which cannot read your list: `ask`, your computers are to be asked (none
   * listed yet); `asked`, listed as they answered.
   */
  ask?: 'ask' | 'asked';
}

/** Your workspaces as the hub answered, what an older one leaves out filled in. */
const yoursNowOf = (r: Partial<YoursNow> & { workspaces: YourWorkspace[] }): YoursNow => ({
  workspaces: r.workspaces, arriving: r.arriving ?? false, computers: r.computers ?? [], ...(r.ask ? { ask: r.ask } : {}),
});

/** Your settings where a hub keeps them (`hub.yourSettings`). */
export class HubYourSettings {
  constructor(private readonly hub: HubAsk) {}

  /** Your settings, where the hub keeps them (0205); null where it does not (the page keeps them, as before). */
  async you(): Promise<YouSettings | null> {
    try {
      return (await this.hub.json<{ settings: YouSettings }>('/hub/api/you')).settings;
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
      return yoursNowOf(await this.hub.json<Partial<YoursNow> & { workspaces: YourWorkspace[] }>('/hub/api/yours'));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * In a browser signed in to a server (0467): your computers connected to it asked for your workspaces, as you confirm
   * with your passkey; the list as they answered. Why not (thrown): none connected, not confirmed, none answered.
   */
  async askYours(): Promise<YoursNow> {
    return yoursNowOf(await this.hub.json<Partial<YoursNow> & { workspaces: YourWorkspace[] }>('/hub/api/yours/ask', { method: 'POST' }));
  }

  /** Your own themes, kept with your settings (0471, step 5). */
  yourThemes(): Promise<OwnTheme[]> {
    return this.hub.json<{ themes: OwnTheme[] }>('/hub/api/you/themes').then((r) => r.themes);
  }

  /** One of your themes kept, with its fonts in its `fontFiles`' order (null: those it has), the colours it waits on (0559) and the theme it was based on (0566); your themes now. */
  saveYourTheme(id: string, theme: Theme, fonts: ArrayBuffer[] | null, draft: ThemeDraft | null = null, base: ThemeBase | null = null): Promise<OwnTheme[]> {
    const base64 = (b: ArrayBuffer) => {
      const bytes = new Uint8Array(b);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return this.hub.json<{ themes: OwnTheme[] }>(`/hub/api/you/themes/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ theme, ...(fonts ? { fonts: fonts.map(base64) } : {}), ...(draft ? { draft } : {}), ...(base ? { base } : {}) }) }).then((r) => r.themes);
  }

  /** One of your themes taken away, with its fonts; your themes now. */
  removeYourTheme(id: string): Promise<OwnTheme[]> {
    return this.hub.json<{ themes: OwnTheme[] }>(`/hub/api/you/themes/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) => r.themes);
  }

  /** A font one of your themes brings, by its file. */
  async yourThemeFont(id: string, file: string): Promise<ArrayBuffer> {
    return (await this.hub.req(`/hub/api/you/themes/${encodeURIComponent(id)}/font?file=${encodeURIComponent(file)}`)).arrayBuffer();
  }

  /**
   * Your settings and whether the hub only reads them (0582: another process on that computer keeps them, or `pnpm dev`);
   * with `fill`, first filling in what is not set yet where it keeps them. Null where it keeps none.
   */
  async youAsKept(fill?: YouSettings): Promise<{ settings: YouSettings; readOnly: boolean; setBy: SetBy | null } | null> {
    try {
      const r = await this.hub.json<{ settings: YouSettings; readOnly?: boolean; setBy?: SetBy }>('/hub/api/you', fill ? { method: 'PATCH', body: JSON.stringify({ change: fill, fill: true }) } : undefined);
      return { settings: r.settings, readOnly: r.readOnly === true, setBy: r.setBy ?? null };
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Change some of your settings (with `fill`, only those not set yet); what they are now. */
  changeYou(change: YouSettings, fill = false) {
    return this.hub.json<{ settings: YouSettings }>('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change, ...(fill ? { fill } : {}) }) }).then((r) => r.settings);
  }
}
