// Your settings and your workspaces where a hub keeps them (0831 R10e, L8; 0205, 0376, 0461, 0467, 0471, 0582, 0699):
// your settings, read and changed; your own themes and their fonts; the workspaces you are in that your other computers
// hold, asked of them, and one copied here. The host's hub-routes.ts answers them (the owner's; on a server device its
// person's), the page's hubYourSettings.ts and hubApi.ts ask them.
import type { Json } from '@kuraa-writer/feature-kit';
import type { NamedTheme, Theme, ThemeBase, ThemeDraft } from '@kuraa-writer/theme-kit';
import { BYTES, coreRoute, wire } from './route.js';
import type { ComponentSet } from './hub-servers.js';
import type { HubWorkspace } from './hub-workspaces.js';
import type { YouStep } from './you-steps.js';

/** Your settings as the hub keeps them (0205): each absent where never set. A type, sent as a record of settings. */
export type YouSettings = {
  name?: string;
  email?: string;
  color?: string;
  /** Formats whose documents open in the Source view (1019), by id. */
  editorsOff?: string[];
  /** Exceptions to that (0662): by workspace, each format's documents opened as formatted text there (true) or in the Source view. */
  editingIn?: Record<string, Record<string, boolean>>;
  /** Features you hid, by id. */
  /** The features for you (0417 §10: a person's) switched on or off, by id; one not named as its manifest's `onByDefault` says. */
  personFeatures?: Record<string, boolean>;
  /** Exceptions to that (0657): by workspace (its id where it syncs, else its id on the hub's list), each feature on or off there. */
  personFeaturesIn?: Record<string, Record<string, boolean>>;
  /**
   * Your shortcuts (0526): by slot (`core:settings`, `<feature>:<command>`, `editor:<its key>`), the keys you gave it, as
   * key bindings write them ('Mod-Shift-b'), or '' for none. Absent, or empty: every key as at first.
   */
  shortcuts?: Record<string, string>;
  /**
   * The kinds of notification you turned off or on (1113 §4; 1114 §7), by kind: one not named is as declared (on,
   * unless its declaration has it off until turned on). A kind off is none at all, on every device of yours.
   */
  noticeKinds?: Record<string, boolean>;
  /** Your name given as the author of the files you export, where a document names none (0458): yes (absent: yes). */
  nameInFiles?: boolean;
  /** Where reports are sent (0936): a server's address; absent or empty, none. */
  reportsTo?: string;
  /** A report sent each day, and after Kuraa stopped unexpectedly (0936). */
  reportsDaily?: boolean;
  /** Each feature's settings for you (0205, part 4), by its id; null in a change: taken away. */
  features?: Record<string, Record<string, Json> | null>;
  /**
   * Those set otherwise for a workspace (0669): by workspace (as `personFeaturesIn` names them), then by feature, what
   * differs from your default there (null: taken away there); a feature's null in a change: none set otherwise there.
   */
  featuresIn?: Record<string, Record<string, Record<string, Json | null> | null>>;
  /** Names for keys of yours no device names (0454: a browser's present key), by key; shown among your devices. */
  keyNames?: Record<string, string>;
  /** The devices of yours a recovery took back knowingly (1156), by their signing keys. */
  keptKeys?: Record<string, boolean>;
  /** Which server each browser signs in through (0533): a browser's present key, by key, and its server device's key there. */
  browserServers?: Record<string, string>;
  /** The device keeping your identity (0454), by its signing key: a word your devices say to each other, not a proof. */
  identityHolder?: string;
  /** The workspaces as you arranged them (0463), the first first, the first nine ⌘1 to ⌘9 (0532): each a workspace's ref (workspaceKeys.ts). */
  workspaceOrder?: string[];
  /** The workspaces hidden from the menu (0880), named as the order names them. */
  workspaceHidden?: string[];
  /** The theme you chose (0471, step 5): a host's, one of yours or one that comes with the app (0558), with the theme then; or the app's own. */
  theme?: { from: 'host' | 'own' | 'kuraa'; id: string; theme: Theme } | { from: 'app' };
};

/** A theme of your own (0471, step 5), with the colours it waits on (0559) and the theme it was based on (0566). */
export type OwnTheme = NamedTheme & { draft?: ThemeDraft; base?: ThemeBase };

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
  /** They are awaited still after a try that reached no device holding them: this device may go on without them (startHere). */
  stalled?: boolean;
  /** Your other devices, as your settings' syncing knows them: connected now, else when last (ms; null: never here). */
  computers: { name: string; online: boolean; lastSeen: number | null }[];
  /** Where else each workspace on this device's list is (1025), by its id on the list: your other devices, then its servers, by name. */
  where?: Record<string, string[]>;
  /**
   * In a browser signed in to a server (0467), which cannot read your list: `ask`, your computers are to be asked (none
   * listed yet); `asked`, listed as they answered; `no-key`, this browser cannot confirm, so cannot ask.
   */
  ask?: 'ask' | 'asked' | 'no-key';
}

/** Your settings as kept, and whether the hub only reads them (0582: another process on that computer keeps them). */
const KEPT = wire<{ settings: YouSettings; readOnly?: true }>();
/** A theme of yours, by its id. */
const THEME = { id: '[a-z0-9][a-z0-9-]{0,63}' } as const;
/** Your themes now; null only where your settings stopped being read here between being asked and answering. */
const THEMES = wire<{ themes: OwnTheme[] | null }>();

export const HUB_YOURS = {
  /** Your settings, where the hub keeps them (0205; 404 where it does not, `awaited` where they are to come from another device of yours, 1092; 503 where they are not open yet, 1090), with what the server keeping your identity sets for you (0699). */
  you: coreRoute({ method: 'GET', path: '/hub/api/you', reply: wire<{ settings: YouSettings; readOnly?: true; setBy?: SetBy }>() }),
  /**
   * Some of your settings changed (with `fill`, only those not set yet); what they are now. `steps`, what was changed of
   * them, made over what the hub keeps (1093; `change`, the same with each setting whole, is for a hub from before);
   * `ago`, how long before (ms), so that nothing set since is undone. Refused (409) where the hub only reads them.
   */
  change: coreRoute({ method: 'PATCH', path: '/hub/api/you', body: wire<{ change: YouSettings; fill?: boolean; steps?: YouStep[]; ago?: number }>(), reply: KEPT }),
  /** Your own themes, kept with your settings (0471, step 5). */
  themes: coreRoute({ method: 'GET', path: '/hub/api/you/themes', reply: THEMES }),
  /** A font one of your themes brings, by its file: its bytes. */
  themeFont: coreRoute({ method: 'GET', path: '/hub/api/you/themes/:id/font', params: THEME, query: wire<{ file: string }>(), reply: BYTES }),
  /**
   * One of your themes kept, with its fonts as base64 in its `fontFiles`' order (none: those it has), the colours it waits
   * on (0559) and the theme it was based on (0566); your themes now.
   */
  saveTheme: coreRoute({ method: 'PUT', path: '/hub/api/you/themes/:id', params: THEME, body: wire<{ theme: Theme; fonts?: string[]; draft?: ThemeDraft; base?: ThemeBase }>(), reply: THEMES }),
  /** One of your themes taken away, with its fonts; your themes now. */
  removeTheme: coreRoute({ method: 'DELETE', path: '/hub/api/you/themes/:id', params: THEME, reply: THEMES }),
  /** The workspaces you are in that another computer of yours holds and this one does not (0376, 0461). */
  yours: coreRoute({ method: 'GET', path: '/hub/api/yours', reply: wire<YoursNow>() }),
  /** Your settings, awaited from another device of yours and not reached, awaited no longer: this device goes on with its own (1018). */
  startHere: coreRoute({ method: 'POST', path: '/hub/api/yours/start-here', reply: wire<{ ok: true }>() }),
  /** In a browser signed in to a server (0467): your computers connected to it asked for your workspaces, as you confirm with your passkey. */
  ask: coreRoute({ method: 'POST', path: '/hub/api/yours/ask', reply: wire<YoursNow>() }),
  /**
   * One of your workspaces copied here (0376, 201); `backup`: the backup it was copied from, where it was (0445);
   * `waiting`: copied sealed from a server, its files still to come (0789).
   */
  open: coreRoute({ method: 'POST', path: '/hub/api/yours/:id', params: { id: '[0-9a-f]{16,128}' }, reply: wire<{ workspace: HubWorkspace; backup?: string; waiting?: true }>() }),
} as const;
