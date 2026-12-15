// Kuraa and the apps around it, the page's side (out of App.vue): a workspace and a document in it opened from outside
// the page (0391: a notification clicked, a `kuraa:` link from another app, followed one at a time), a file's row
// dragged out of the page into the Finder or another app (0469), and a link to the open document copied for another app
// to follow (0502). App.vue holds the workspaces, the files and the open document; this follows what comes from outside.
import { onBeforeUnmount, watch } from 'vue';
import { DOCUMENT_ID_FIELD, documentIdIn, type TypeRegistry } from '@kuraa-writer/kernel';
import type { OpenDocument } from '@kuraa-writer/page-kit';
import type { Platform } from '@kuraa-writer/platform-kit';
import type { HostApi, HubApi, HubWorkspace, TreeFile, WorkspaceInfo } from './api.js';
import { followLink, linksAllowed, linkTo, setLinksAllowed, type LinkPlace } from './appLinks.js';
import { askConfirm, askConfirmChecked } from './ask.js';
import { followDragsOut } from './dragOut.js';
import type { FeatureHost } from './featureHost.js';
import { S } from './strings.js';
import { fileTypeChoices } from './tree.js';

/** What the page gives for what comes from outside it. */
export interface ExternalOpenOptions {
  /** What the device offers (the shell's platform): its notifications, links and drags out. */
  platform: () => Platform | undefined;
  hubApi: () => HubApi;
  /** The hub's workspaces. */
  workspaces: () => readonly HubWorkspace[] | null;
  /** The workspace open. */
  chosen: () => string | null;
  /** What the host says of the open workspace, once it is open. */
  workspace: () => WorkspaceInfo | null;
  api: () => HostApi;
  switchWorkspace: (id: string) => Promise<void>;
  /** A file of the open workspace opened. */
  openAtText: (p: string) => Promise<void>;
  /** The open workspace's files, and the same by path. */
  files: () => readonly TreeFile[];
  fileByPath: () => ReadonlyMap<string, TreeFile>;
  /** The document types the host has on: a new document's kind, and its title written in. */
  registry: () => TypeRegistry;
  /** You, as a line a link appends is credited. */
  person: () => { name: string; email: string };
  fh: FeatureHost;
  openSettingsAt: (place: LinkPlace) => void;
  refreshTree: () => Promise<unknown>;
  /** The open document: its path, as its surface gave it, and its name. */
  path: () => string | null;
  document: () => OpenDocument | null;
  fileName: () => string | null;
  notify: (text: string, kind?: 'info' | 'warn') => void;
}

/** Opened from outside the page, and handed out of it. */
export function useExternalOpen(o: ExternalOpenOptions) {
  /**
   * A workspace opened from outside the page (0391: a notification clicked, a link from another app): switched to where
   * another is open, waited for, and a document in it opened: whether it is open. One this hub does not list is not.
   */
  async function openIn(id: string, p?: string): Promise<boolean> {
    if (o.chosen() !== id) {
      if (!o.workspaces()?.some((w) => w.id === id)) return false;
      await o.switchWorkspace(id);
    }
    const open = () => o.chosen() === id && !!o.workspace();
    if (!open()) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => (stop(), resolve()), 30_000);
        const stop = watch(open, (now) => {
          if (!now) return;
          clearTimeout(timer);
          stop();
          resolve();
        });
      });
    }
    if (!open()) return false;
    if (p) await o.openAtText(p);
    return true;
  }

  // A notification clicked (0391): its workspace, and its document; someone else's signed in here not opened in this
  // window's person's (0479).
  const stopNoticeOpen = o.platform()?.get('notify')?.onOpen?.(({ workspace: id, path: p, person }) => {
    void (async () => {
      const w = person ? await o.hubApi().peopleHere.whose({ person }).catch(() => 'mine' as const) : 'mine';
      if (w === 'mine') return void (await openIn(id, p));
      if (w) o.notify(S.links.theirs(w.name), 'warn');
    })();
  });
  if (stopNoticeOpen) onBeforeUnmount(stopNoticeOpen);

  // A workspace file's row dragged out of the page, into the Finder or another app, copies the file there (0469): where
  // the app gives drags files and the workspace is on this computer.
  onBeforeUnmount(
    followDragsOut({
      service: () => (o.workspace()?.opensFiles ? (o.platform()?.get('dragOut') ?? null) : null),
      where: (p) => o.api().dragOut(p),
    }),
  );

  // Links to Kuraa from other apps (0391, step 2: appLinks.ts), one at a time, in the order they came.
  let following = Promise.resolve();
  const stopLinks = o.platform()?.get('links')?.onLink((url) => {
    following = following.then(() =>
      followLink(url, {
        workspaces: () => o.workspaces() ?? [],
        current: () => o.chosen(),
        whose: (w) => o.hubApi().peopleHere.whose(w),
        openIn,
        exists: (p) => o.fileByPath().has(p),
        // By its id (0182), as a `doc:` link in a document is followed: the Links component's, where it is on.
        openDocument: (id) => o.fh.openLink(`doc:${id}`, null),
        openSettings: (place) => o.openSettingsAt(place),
        createFile: async (p, content) => {
          await o.api().createFile(p, content);
          await o.refreshTree();
        },
        paths: () => o.files().map((f) => f.path),
        newExtension: () => fileTypeChoices(o.registry()).find((c) => c.isDefault)?.extension ?? '.md',
        titled: (text, title) => {
          const kind = fileTypeChoices(o.registry()).find((c) => c.isDefault);
          const header = kind ? o.registry().get(kind.id)?.header?.title : undefined;
          return header ? header.write(text, title) : text;
        },
        appendToFile: (p, text) => o.api().appendToFile(p, text, { name: o.person().name, email: o.person().email }),
        commands: () => o.fh.commands.value,
        run: (c) => o.fh.runCommand(c),
        confirm: async (message, ok, c) => {
          if (c?.always) return askConfirm(message, ok);
          if (linksAllowed()) return true;
          const said = await askConfirmChecked(message, ok, S.links.dontAsk);
          if (said.yes && said.checked) setLinksAllowed(true);
          return said.yes;
        },
        notify: o.notify,
      }),
    );
  });
  if (stopLinks) onBeforeUnmount(stopLinks);

  /** A link to the open document on the clipboard (0502): its workspace by name, the same on each device; by its id where it has one. */
  async function copyLink() {
    const p = o.path();
    const ws = o.workspace()?.name;
    if (!p || !ws) return;
    const h = o.document()?.header() ?? null;
    const doc = h ? documentIdIn({ [DOCUMENT_ID_FIELD]: h.get(DOCUMENT_ID_FIELD) ?? h.get('document-id') }) : null;
    try {
      await navigator.clipboard.writeText(linkTo({ workspace: ws, path: p, doc }));
      o.notify(S.links.copied(o.fileName() || p));
    } catch {
      o.notify(S.links.notCopied, 'warn');
    }
  }

  return { openIn, copyLink };
}
