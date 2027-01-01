// What is done to the host's workspaces from the page (App.vue's): switching to one, opening a folder as one, one
// added or taken off the list, one kept in a cloud service's folder moved out of it (0103), the open one renamed for
// everyone (0061), and people invited to it.
import { shallowRef, watch, type Ref } from 'vue';
import type { CopiedFolder, HostApi, HubWorkspace, NotRepository, YourWorkspace } from './api.js';
import { askChoice, askChoiceChecked, askConfirm, askConfirmChecked, askConfirmOneOf, askTell, askText } from './ask.js';
import { askCopies, copiesAsked } from './copiesAsked.js';
import { lackingOf, type PutAway } from './hubApi.js';
import type { Shell } from './shell.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { Notice } from './types.js';

/**
 * The window's shared state (0635) gives the rest: the hub and the open workspace's host, whether it is open, the
 * workspace as its host says it, your settings, what went wrong, the note and saying a failure, the file list asked
 * again.
 */
export interface WorkspaceActionsContext {
  /** The host's workspaces (null before it has answered) and the one chosen, changed here: one taken off the list is left out at once (removeWorkspace), before the host answers. */
  hub: Ref<HubWorkspace[] | null>;
  chosen: Ref<string | null>;
  canAdd: Readonly<Ref<boolean>>;
  canOpenFolder: Readonly<Ref<boolean>>;
  /** Why the owner's features are not available here, if they are not. */
  ownerOff: Readonly<Ref<string | null>>;
  /** The host's folder for workspaces, where it lets this person move one. */
  workspacesFolder: Readonly<Ref<string | null>>;
  /** The host's device has a Trash for what it puts away (0545); else (a phone) it keeps it 30 days. */
  hasTrash: Readonly<Ref<boolean>>;
  /** The host's list read again, and the workspace of that id chosen, if one is given. */
  loadHub: (choose?: string) => Promise<void>;
  /** Work that adds a workspace, awaited while the host's list is read every second, so it shows as it begins. */
  whileUnderWay: <T>(work: Promise<T>) => Promise<T>;
  shell: () => Shell;
  /**
   * The source shown from one of yours taken into the next workspace's panes (0605), as another is chosen. The open one
   * is left as another is chosen, by whatever chose it (its scope let go of: 1000 R6, A14), never before.
   */
  carryYours: () => void;
  /** Add a workspace… open; or, joining one again from its People (0730), which, by its id on the hub and its name. */
  addingWorkspace: Ref<boolean | { id: string; name: string }>;
  /** A new one asked for by a component (1086), by the name it suggests, and told what was made: null where cancelled. */
  namingWorkspace: Ref<{ name: string; done: (made: HubWorkspace | null) => void } | null>;
  /** Settings closed, where it may be (what it holds written first): whether nothing keeps it open. */
  closeSettings: () => Promise<boolean>;
  inviting: Ref<{ syncing: boolean } | null>;
  /** Claim ownership… open on a workspace of the hub's (0753), by its id and name: Open a folder… opens a copy to claim. */
  claiming: Ref<{ id: string; name: string } | null>;
  historyKey: Ref<number>;
}

export function useWorkspaceActions(ctx: WorkspaceActionsContext) {
  const state = useShellState();
  const { hubApi, api, ready, notice, fail } = state;
  const { hub, chosen, canAdd, workspacesFolder } = ctx;

  /**
   * The host's list read, and the workspace of that id chosen: the one open left only then (1000 A14). Where the list is
   * not read (said as the hub's error), or the workspace cannot be opened (said here), the one open stays as it was.
   * Whether it was chosen.
   */
  async function choose(id: string): Promise<boolean> {
    await ctx.loadHub(id);
    if (chosen.value === id) return true;
    const w = hub.value?.find((x) => x.id === id);
    if (w?.error) state.error.value = w.newer ? S.app.newerSaid : S.app.cannotOpenWorkspace(w.name, w.error);
    return false;
  }

  async function invite() {
    // Opened on the workspace it was asked for, or not at all (1000 C1): never on one opened while its host answered.
    const here = state.scope.value;
    let syncing = false;
    try {
      syncing = (await api.value.peers()).enabled;
    } catch { /* shown in the dialog, if it matters */ }
    if (here.isOpen()) ctx.inviting.value = { syncing };
  }

  /**
   * Another workspace opened. `carry` (0605: chosen from *Into ▾* above one of yours): the source from it shown in the
   * panes (a notebook, a library's item) is taken into the next workspace's, so what you read stays in front of you.
   */
  async function switchWorkspace(id: string, o: { carry?: boolean } = {}) {
    if (id === chosen.value) return;
    const w = hub.value?.find((x) => x.id === id);
    if (w?.error) {
      // Last opened by a newer Kuraa (0644): nothing is wrong with it, so it is said so, never offered to be taken off.
      if (w.newer) {
        state.error.value = S.app.newerSaid;
        return;
      }
      // It cannot be chosen, so this is the place to take it off the list (where the host allows it).
      if (!canAdd.value) {
        state.error.value = S.app.cannotOpenWorkspace(w.name, w.error);
        return;
      }
      // Its folder gone (0700 step 3): asked where it went, before it is taken off.
      if (w.gone) {
        const said = await askChoice(S.app.whereGone(w.name, w.shownAt ?? w.path, ctx.hasTrash.value), S.app.findIt, S.app.removeGone);
        if (said === 'ok') await findWorkspace(id);
        if (said !== 'other') return;
      } else if (w.takeBack) {
        // Its folder taken by another computer, its history here (1000 B8): offered back, before it is taken off.
        const said = await askChoice(S.app.takenElsewhere(w.name), S.app.takeBack, S.app.removeGone);
        if (said === 'ok') await takeBackWorkspace(id);
        if (said !== 'other') return;
      } else if (!(await askConfirm(S.app.removeBroken(w.name, w.error), S.common.remove, true))) return;
      try {
        await hubApi.value.remove(id);
        await ctx.loadHub();
      } catch (e) {
        fail(e);
      }
      return;
    }
    if (o.carry) ctx.carryYours();
    chosen.value = id;
  }

  /** Where a workspace whose folder is gone went (0700 step 3): the folder chosen, checked by the host, then opened. */
  async function findWorkspace(id: string) {
    const path = await pickFolder();
    if (!path) return;
    try {
      await hubApi.value.found(id, path);
      await ctx.loadHub(id);
    } catch (e) {
      fail(e);
    }
  }

  /** A folder another computer took, taken back (1000 B8) once asked again, saying what it does there; then opened. */
  async function takeBackWorkspace(id: string) {
    const w = hub.value?.find((x) => x.id === id);
    if (!w || !(await askConfirm(S.app.takeBackSure(w.name), S.app.takeBackNow))) return;
    try {
      await hubApi.value.takeBack(id);
      await choose(id);
    } catch (e) {
      fail(e);
    }
  }

  /** Choosing a folder to open: the system's dialog where the app has one for its host (0369: `pick.folder`), else in the page. */
  const pickingFolder = shallowRef<((path: string | null) => void) | null>(null);
  function pickFolder(): Promise<string | null> {
    const folder = ctx.shell().platform?.get('pick')?.folder;
    if (folder) return folder('open');
    return new Promise((resolve) => {
      pickingFolder.value = (path) => {
        pickingFolder.value = null;
        resolve(path);
      };
    });
  }

  /**
   * A copy made by `make`; where it would lack past versions no device here can give now (1071), asked whether to make it
   * without those, naming their files (1074), and then made so. Null where that is answered no.
   */
  async function madeWithout<T>(make: (without: string[]) => Promise<T>): Promise<T | null> {
    try {
      return await make([]);
    } catch (e) {
      const lacking = lackingOf(e);
      if (!lacking) throw e;
      return (await askConfirm(S.menu.copyWithoutAsk((e as Error).message, lacking), S.menu.copyWithout)) ? make(lacking) : null;
    }
  }

  /**
   * Open a folder…: any folder on the host's computer, as a workspace. One that
   * is not yet a repository is made one once the person agrees, in the words the
   * desktop app always used.
   */
  async function openFolder() {
    if (!ctx.canOpenFolder.value) {
      notice.value = { kind: 'warn', text: ctx.ownerOff.value ?? S.app.cannotOpenFolder };
      return;
    }
    const path = await pickFolder();
    if (!path) return;
    try {
      let answer = await hubApi.value.openFolder(path);
      if ('notRepository' in answer) {
        const n: NotRepository = answer.notRepository;
        if (!(await askConfirm(`${S.openFolder.useAsk(n.name)} ${S.openFolder.useDetail(n.entries)}`, S.openFolder.use))) return;
        answer = await hubApi.value.openFolder(n.path, true);
        if ('notRepository' in answer) return;
      }
      let toClaim = false;
      if ('copied' in answer) {
        // A copy of another device's workspace (0696): never opened as that device; as this computer's, once asked.
        const c: CopiedFolder = answer.copied;
        let as: 'device' | 'own' | 'claim' = c.kind === 'yours' ? 'device' : 'own';
        const ask = c.kind === 'yours'
          ? S.openFolder.copyYours(c.name, c.device)
          : c.kind === 'theirs'
            ? S.openFolder.copyTheirs(c.name, c.whose)
            : c.kind === 'duplicate'
              ? S.openFolder.copyDuplicate(c.name, c.of)
              : S.openFolder.copyListed(c.name, c.listedAs);
        // A copy of your own may be made sealed (0914, experimental): a box beneath, off.
        let sealed = false;
        if (c.kind === 'theirs') {
          // Someone else's (0738, 0753): opened to claim ownership of (its owner's new identity, say), or a copy of your own.
          const chose = await askChoiceChecked(ask, S.openFolder.asClaim, S.openFolder.asOwn, S.openFolder.sealedBox);
          if (!chose) return;
          as = chose.chose === 'ok' ? 'claim' : 'own';
          sealed = as === 'own' && chose.checked;
        } else if (as === 'own') {
          const asked = await askConfirmChecked(ask, S.openFolder.asOwn, S.openFolder.sealedBox);
          if (!asked.yes) return;
          sealed = asked.checked;
        } else if (!(await askConfirm(ask, S.openFolder.asYours))) return;
        const opened = await madeWithout((without) => hubApi.value.openFolder(c.path, false, as, sealed, without));
        toClaim = as === 'claim';
        if (!opened || !('workspace' in opened)) return;
        answer = opened;
      }
      const w = answer.workspace;
      if (await choose(w.id)) notice.value = { kind: 'info', text: S.openFolder.opened(w.name) };
      // Opened to claim (0753): its dialog, on it; cancelled, Settings › Workspace offers it still.
      if (toClaim) ctx.claiming.value = { id: w.id, name: w.name };
    } catch (e) {
      fail(e);
    }
  }

  async function workspaceAdded(w: HubWorkspace) {
    ctx.addingWorkspace.value = false;
    if (await choose(w.id)) notice.value = { kind: 'info', text: w.peers ? S.app.joined(w.name) : S.app.made(w.name) };
  }

  /**
   * A workspace made for something of a component's (1086): asked for in the app's own dialog, on the list once made,
   * the open one left only as the component says to open it, with what it is for in place there.
   */
  async function newWorkspace(name: string): Promise<{ name: string; api: HostApi; open(): void } | null> {
    if (!canAdd.value || ctx.namingWorkspace.value) return null;
    const made = await new Promise<HubWorkspace | null>((done) => (ctx.namingWorkspace.value = { name, done })).finally(() => (ctx.namingWorkspace.value = null));
    if (!made) return null;
    await ctx.loadHub();
    return {
      name: made.name,
      api: hubApi.value.workspaceApi(made.id),
      open: () => void ctx.closeSettings().then((closed) => (closed ? choose(made.id) : false)),
    };
  }

  /**
   * A workspace you are in, on another computer of yours and not here (0376), copied here once you agree: from that
   * computer (or another of yours that holds it), with no invite link; opened once it is here.
   */
  async function openYours(w: YourWorkspace) {
    if (!(await askConfirm(S.workspaceSwitcher.openHereAsk(w.name, w.on, w.backups), S.workspaceSwitcher.openHere))) return;
    await copyYours([w]);
  }

  /**
   * Workspaces of yours copied here, one after another, as you asked (Settings › You's, or those ticked as the welcome signed
   * you in: 0387), each said as it is copied; the first copied opened, where you are still where you were as you asked:
   * not where you went elsewhere meanwhile, nor where another copy asked for alongside (Download on two of them, one
   * after the other) opened its own as it came first. One not copied (none of your computers holding it on) is said,
   * and the others still copied. Kept as asked for until each is here or said not to be (copiesAsked.ts), for the page
   * closed meanwhile.
   */
  async function copyYours(list: YourWorkspace[]) {
    const from = chosen.value;
    const hubAsked = hubApi.value;
    askCopies(hubAsked, list);
    for (const w of list) {
      const source = w.on[0] ?? (w.backups?.[0] ? `your backup at ${w.backups[0]}` : '');
      const backup = w.backups?.[0];
      // A computer of yours looked for first, not said to be copied from until it answers (0782): it may be off.
      const saying = { kind: 'info' as const, text: w.on[0] ? S.workspaceSwitcher.copyingStep(w.name, w.on[0], 'looking', null, backup) : S.workspaceSwitcher.copying(w.name, source) };
      notice.value = saying;
      // As the list says how its copy goes (read every second meanwhile): finding your device, connecting, how far.
      // Said in the same notice, while it is still the one shown (one dismissed, or another said since, stays so).
      let shown = saying;
      const following = watch(() => hub.value?.find((x) => x.workspace === w.id && x.copy)?.copy, (copy) => {
        if (!copy || notice.value !== shown) return;
        shown = { kind: 'info', text: S.workspaceSwitcher.copyingStep(w.name, copy.from ?? source, copy.step, S.addWorkspace.howFar(copy.copied), backup, copy.servers) };
        notice.value = shown;
      });
      try {
        // Listed (as opening) from as its copy begins, not once it is here: a copy may take minutes.
        const added = await ctx.whileUnderWay(hubApi.value.openYours(w.id)).finally(following);
        askCopies(hubAsked, [], [w.id]);
        if (chosen.value === from) await choose(added.id);
        else await ctx.loadHub();
        notice.value = { kind: 'info', text: S.workspaceSwitcher.copied(added.name, added.backup, added.waiting) };
      } catch (e) {
        // Its host gone as it copied (an app closing): still asked for.
        if ((e as { status?: number }).status) askCopies(hubAsked, [], [w.id]);
        fail(e);
      }
    }
  }

  /** Those asked for before the page was closed, and not here yet: copied now. One being copied is another window's to say. */
  async function copyAsked() {
    const here = new Set((hub.value ?? []).map((w) => w.workspace).filter(Boolean));
    const left = copiesAsked(hubApi.value).filter((w) => !here.has(w.id));
    askCopies(hubApi.value, [], [...here].map(String));
    if (left.length) await copyYours(left);
  }

  /**
   * Taken off this device's list: the open one left at once for another (the first that opens), and off the menu,
   * before the host has closed it, which may take a while (its syncing finished first); put back where it could not be.
   */
  async function removeWorkspace(id: string) {
    const w = hub.value?.find((x) => x.id === id);
    if (!w) return;
    // Its folder too, where ticked (0545): said first where this device holds work no other has; and, where it has no
    // Trash (a phone), that Kuraa keeps the folder thirty days instead.
    const only = await hubApi.value.onlyHere(id).catch(() => false);
    const trash = ctx.hasTrash.value;
    const asked = await askConfirmChecked(S.app.removeWorkspace(w.name, only, trash), S.app.stopUsing, trash ? S.app.removeFolderToo : S.app.removeFolderKept, true);
    if (!asked.yes) return;
    await takeOff(id, w.name, () => hubApi.value.remove(id, { putAway: asked.checked }));
  }

  /**
   * Duplicate… (0914): asked, with the box for a sealed copy; its folder copied beside it by the host, and the copy,
   * a workspace of your own, opened. One shared with others may keep everyone's place in the copy (1074): a fork of it
   * made beside (1070), which whoever is invited joins as they were; it is sealed as the one copied is.
   */
  async function duplicateWorkspace(id: string) {
    const w = hub.value?.find((x) => x.id === id);
    if (!w) return;
    const peers = await hubApi.value.workspaceApi(id).peers().catch(() => null);
    const shared = !!peers?.enabled && !peers.removed && !!peers.people?.founded && peers.people.people.some((p) => !p.you);
    const asked = await askConfirmOneOf(S.menu.duplicateAsk(w.name, !!peers?.enabled && !!peers.people?.othersFiles), S.menu.duplicateButton, [...(shared ? [S.menu.duplicatePlaces] : []), S.openFolder.sealedBox]);
    if (!asked.yes) return;
    const places = shared && asked.ticked === 0;
    const sealed = asked.ticked === (shared ? 1 : 0);
    const copying: Notice = { kind: 'info', text: S.app.duplicating(w.name) };
    notice.value = copying;
    try {
      const made = await madeWithout((without) => (places ? hubApi.value.forkBeside(id, without) : hubApi.value.duplicate(id, sealed, without)));
      if (!made) {
        if (notice.value === copying) notice.value = null;
        return;
      }
      if (await choose(made.id)) notice.value = { kind: 'info', text: places ? S.app.forked(made.name) : S.app.duplicated(made.name) };
    } catch (e) {
      fail(e);
    }
  }

  /**
   * Delete this workspace… (0545): refused first, in words, where it may not be (others in it, a server holding it);
   * then asked, then taken off as removeWorkspace takes it off, on all your computers.
   */
  async function deleteWorkspace(id: string) {
    const w = hub.value?.find((x) => x.id === id);
    if (!w) return;
    try {
      const why = await hubApi.value.whyNotDelete(id);
      if (why) return void (await askTell(why));
    } catch (e) {
      return fail(e);
    }
    if (!(await askConfirm(S.app.deleteWorkspace(w.name), S.app.delete, true))) return;
    await takeOff(id, w.name, () => hubApi.value.deleteWorkspace(id));
  }

  /**
   * A workspace taken off the list by `act`: the open one left at once for another (the first that opens), and off the
   * menu, before the host has closed it; put back where it could not be. Where its folder went, said.
   */
  async function takeOff(id: string, name: string, act: () => Promise<PutAway | null>) {
    const list = hub.value ?? [];
    const next = list.find((x) => x.id !== id && !x.error && !x.opening) ?? list.find((x) => x.id !== id && !x.error);
    if (chosen.value === id) chosen.value = next?.id ?? null;
    hub.value = list.filter((x) => x.id !== id);
    try {
      const went = await act();
      await ctx.loadHub();
      if (went && 'trash' in went) notice.value = { kind: 'info', text: S.app.folderInTrash(name) };
      else if (went && 'kept' in went) notice.value = { kind: 'info', text: S.app.folderKept(name) };
    } catch (e) {
      await ctx.loadHub();
      fail(e);
    }
  }

  // A workspace whose folder a cloud storage service keeps (0103): said each time
  // it is opened, with Move… where the host lets this person move it.
  let cloudSaidFor: string | null = null;
  watch([ready, chosen, hub], () => {
    const id = ready.value ? chosen.value : null;
    const w = id ? hub.value?.find((x) => x.id === id) : undefined;
    if (!w?.cloud) {
      if (id !== cloudSaidFor) cloudSaidFor = null;
      return;
    }
    if (cloudSaidFor === w.id) return;
    cloudSaidFor = w.id;
    const actions = workspacesFolder.value ? [{ label: S.app.moveOutOfCloud, run: () => void moveOutOfCloud(w.id), testid: 'move-out-of-cloud' }] : undefined;
    notice.value = { kind: 'warn', text: S.app.inCloud(w.name, w.cloud), ...(actions ? { actions } : {}) };
  });

  // A copy waiting for its history (0846): said once each time it is opened while it waits, and taken back once it has come.
  let awaitingSaid: { id: string; text: string } | null = null;
  watch([ready, chosen, hub], () => {
    const id = ready.value ? chosen.value : null;
    const w = id ? hub.value?.find((x) => x.id === id) : undefined;
    if (!w?.awaiting) {
      if (awaitingSaid && notice.value?.text === awaitingSaid.text) notice.value = null;
      if (id !== awaitingSaid?.id) awaitingSaid = null;
      return;
    }
    if (awaitingSaid?.id === w.id) return;
    awaitingSaid = { id: w.id, text: w.waits?.why === 'sealed' ? S.app.sealedHere(w.name) : S.app.awaitingHistory(w.name) };
    notice.value = { kind: 'info', text: awaitingSaid.text };
  });

  /** Move a workspace's folder out of the cloud service's, into the host's folder for workspaces (0103). */
  async function moveOutOfCloud(id: string) {
    const w = hub.value?.find((x) => x.id === id);
    const into = workspacesFolder.value;
    if (!w?.cloud || !into) return;
    if (!(await askConfirm(S.app.moveAsk(w.name, w.cloud, w.path, into), S.app.move))) return;
    notice.value = { kind: 'info', text: S.app.moving(w.name) };
    // Its host closes while it moves: the open workspace is left, and opened again where it now is.
    const wasOpen = chosen.value === id;
    if (wasOpen) chosen.value = null;
    try {
      const moved = await hubApi.value.move(id);
      await ctx.loadHub(wasOpen ? id : undefined);
      notice.value = { kind: 'info', text: S.app.moved(moved.name, moved.path) };
    } catch (e) {
      notice.value = null;
      await ctx.loadHub(wasOpen ? id : undefined);
      fail(e);
    }
  }

  /** Rename the workspace, for everyone in it (0061): the host commits its new name, which syncs to every device. */
  async function renameWorkspace() {
    // The name typed is for the workspace open as it was asked (1000 C1): another opened meanwhile (from another window,
    // the one asked of taken off the hub) is renamed by nobody.
    const here = state.scope.value;
    const was = state.workspace.value?.name ?? '';
    const name = (await askText(S.workspaceName.prompt, was, S.workspaceName.rename))?.replace(/\s+/g, ' ').trim();
    if (!name || name === was || !here.isOpen()) return;
    try {
      const settings = state.settings.value;
      const now = await api.value.renameWorkspace(name, { name: settings.name, email: settings.email });
      notice.value = { kind: 'info', text: S.workspaceName.renamed(now) };
      if (!here.isOpen()) return;
      await state.refreshTree();
      ctx.historyKey.value++;
    } catch (e) {
      fail(e);
    }
  }
  // The workspace renamed (here, or on another device: 0061): the list of workspaces says so too.
  watch(() => state.workspace.value?.name, (now, was) => {
    if (now && was && now !== was) void ctx.loadHub();
  });

  return { invite, switchWorkspace, pickingFolder, openFolder, workspaceAdded, newWorkspace, openYours, copyYours, copyAsked, removeWorkspace, deleteWorkspace, duplicateWorkspace, renameWorkspace, takeBackWorkspace };
}
