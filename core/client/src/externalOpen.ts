// Kuraa and the apps around it, the page's side (out of App.vue): a workspace and a document in it opened from outside
// the page (0391: a notification clicked, a `kuraa:` link from another app, followed one at a time), a file's row
// dragged out of the page into the Finder or another app (0469), and a link to the open document copied for another app
// to follow (0502). App.vue holds the workspaces, the files and the open document; this follows what comes from outside.
import { onBeforeUnmount, watch } from 'vue';
import { DOCUMENT_ID_FIELD, documentIdIn, type TypeRegistry } from '@kuraa-writer/kernel';
import type { OpenDocument } from '@kuraa-writer/page-kit';
import type { Platform } from '@kuraa-writer/platform-kit';
import { followLink, linksAllowed, linkTo, setLinksAllowed, type LinkPlace } from './appLinks.js';
import { askConfirm, askConfirmChecked } from './ask.js';
import { followDragsOut } from './dragOut.js';
import type { FeatureHost } from './featureHost.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import { fileTypeChoices } from './tree.js';

/**
 * What the page gives for what comes from outside it. The window's shared state (0635) gives the rest: the hub and its
 * workspaces, the one chosen, the open workspace as its host says it, its host and files, you (as a line a link appends
 * is credited), the open document's path, saying a note, the file list asked again.
 */
export interface ExternalOpenOptions {
  /** What the device offers (the shell's platform): its notifications, links and drags out. */
  platform: () => Platform | undefined;
  switchWorkspace: (id: string) => Promise<void>;
  /** A file of the open workspace opened. */
  openAtText: (p: string) => Promise<void>;
  /** The document types the host has on: a new document's kind, and its title written in. */
  registry: () => TypeRegistry;
  fh: FeatureHost;
  openSettingsAt: (place: LinkPlace) => void;
  /** The open document as its surface gave it, and its name. */
  document: () => OpenDocument | null;
  fileName: () => string | null;
}

/** Opened from outside the page, and handed out of it. */
export function useExternalOpen(o: ExternalOpenOptions) {
  const state = useShellState();
  /**
   * A workspace opened from outside the page (0391: a notification clicked, a link from another app): switched to where
   * another is open, waited for, and a document in it opened: whether it is open. One this hub does not list is not.
   */
  async function openIn(id: string, p?: string): Promise<boolean> {
    if (state.chosen.value !== id) {
      if (!state.hub.value?.some((w) => w.id === id)) return false;
      await o.switchWorkspace(id);
    }
    const open = () => state.chosen.value === id && !!state.workspace.value;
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
      const w = person ? await state.hubApi.value.peopleHere.whose({ person }).catch(() => 'mine' as const) : 'mine';
      if (w === 'mine') return void (await openIn(id, p));
      if (w) state.notify(S.links.theirs(w.name), 'warn');
    })();
  });
  if (stopNoticeOpen) onBeforeUnmount(stopNoticeOpen);

  // A workspace file's row dragged out of the page, into the Finder or another app, copies the file there (0469): where
  // the app gives drags files and the workspace is on this computer.
  onBeforeUnmount(
    followDragsOut({
      service: () => (state.workspace.value?.opensFiles ? (o.platform()?.get('dragOut') ?? null) : null),
      where: (p) => state.api.value.dragOut(p),
      draggedWith: (p) => state.fileOps().draggedWith(p),
    }),
  );

  // Links to Kuraa from other apps (0391, step 2: appLinks.ts), one at a time, in the order they came.
  let following = Promise.resolve();
  const stopLinks = o.platform()?.get('links')?.onLink((url) => {
    following = following.then(() =>
      followLink(url, {
        workspaces: () => state.hub.value ?? [],
        current: () => state.chosen.value,
        whose: (w) => state.hubApi.value.peopleHere.whose(w),
        openIn,
        exists: (p) => state.fileByPath.value.has(p),
        // By its id (0182), as a `doc:` link in a document is followed: the Links component's, where it is on.
        openDocument: (id) => o.fh.openLink(`doc:${id}`, null),
        openSettings: (place) => o.openSettingsAt(place),
        createFile: async (p, content) => {
          await state.api.value.createFile(p, content);
          await state.refreshTree();
        },
        paths: () => state.files.value.map((f) => f.path),
        newExtension: () => fileTypeChoices(o.registry()).find((c) => c.isDefault)?.extension ?? '.md',
        titled: (text, title) => {
          const kind = fileTypeChoices(o.registry()).find((c) => c.isDefault);
          const header = kind ? o.registry().get(kind.id)?.header?.title : undefined;
          return header ? header.write(text, title) : text;
        },
        appendToFile: (p, text) => state.api.value.appendToFile(p, text, { name: state.person().name, email: state.person().email }),
        commands: () => o.fh.commands.value,
        run: (c) => o.fh.runCommand(c),
        confirm: async (message, ok, c) => {
          if (c?.always) return askConfirm(message, ok);
          if (linksAllowed()) return true;
          const said = await askConfirmChecked(message, ok, S.links.dontAsk);
          if (said.yes && said.checked) setLinksAllowed(true);
          return said.yes;
        },
        notify: (text, kind) => state.notify(text, kind),
      }),
    );
  });
  if (stopLinks) onBeforeUnmount(stopLinks);

  /** A link to the open document on the clipboard (0502): its workspace by name, the same on each device; by its id where it has one. */
  async function copyLink() {
    const p = state.path.value;
    const ws = state.workspace.value?.name;
    if (!p || !ws) return;
    const h = o.document()?.header() ?? null;
    const doc = h ? documentIdIn({ [DOCUMENT_ID_FIELD]: h.get(DOCUMENT_ID_FIELD) ?? h.get('document-id') }) : null;
    try {
      await navigator.clipboard.writeText(linkTo({ workspace: ws, path: p, doc }));
      state.notify(S.links.copied(o.fileName() || p));
    } catch {
      state.notify(S.links.notCopied, 'warn');
    }
  }

  return { openIn, copyLink };
}
