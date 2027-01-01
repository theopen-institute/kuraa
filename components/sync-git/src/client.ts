// The personal backup's page part (0422, step 2): its card in Settings › Workspace (1086): the open
// workspace's backups of each kind it offers (one today, a git address), how each stands, an address to add, and the
// core's row for the token each https address's site signs in with. All through the page's service
// (`kuraa.backups`): the backups are your settings, copied to by the core; this part only draws them.
//
// Sealed (0426): it imports only the page's kit and its own files; its look is its own (`styles`, from styles.css, every
// class it draws starting "sync-git-", beside feature-ui's common `muted` and `error-line`).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { KURAA_BACKUPS, contribute, definePage, SHELL_SETTINGS, type BackupKindView, type Backups, type BackupView, type PageContext } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Shown or not, whatever display the page's classes give it (`hidden` loses to them: `.sync-git-add` is a flex row). */
const show = (e: HTMLElement, on: boolean) => {
  e.style.display = on ? '' : 'none';
};

/** When it last synced, as people read it: the time today, else the date and time. */
const time = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString();
};
const state = (b: BackupView) => (b.busy ? S.syncing : b.error ? S.behind : b.lastSync ? S.upToDate(time(b.lastSync)) : S.notYet);

/** One kind's part of the panel: its backups, and the form that adds one while it has none. */
function kindPart(ctx: PageContext, kind: BackupKindView, act: (fn: () => Promise<unknown>, done?: () => void) => void) {
  const backups = ctx.service(KURAA_BACKUPS);
  const root = el('section', 'sync-git-group');
  root.dataset.testid = `sync:${kind.key}`;
  if (kind.description) root.append(el('p', 'muted sync-git-note', kind.description));
  const list = el('ul', 'sync-git-list');
  const errors = el('div');
  const credentials = el('div');
  const form = el('form', 'sync-git-add');
  const input = el('input');
  input.placeholder = kind.placeholder;
  input.spellcheck = false;
  input.setAttribute('aria-label', S.address(kind.label));
  input.dataset.testid = 'sync-address';
  const add = el('button', undefined, S.add);
  add.type = 'submit';
  add.dataset.testid = 'sync-add';
  form.append(input, add);
  const help = el('p', 'muted sync-git-note', kind.help);
  // Removing one whose repository Kuraa made (0544): asked first, here, kept while the list is drawn again.
  const confirm = el('div', 'sync-git-confirm');
  confirm.setAttribute('role', 'group');
  confirm.dataset.testid = 'sync-remove-confirm';
  const ask = el('p');
  const tick = el('input');
  tick.type = 'checkbox';
  tick.dataset.testid = 'sync-delete-repository';
  const tickLabel = el('label');
  const tickText = el('span');
  tickLabel.append(tick, tickText);
  const note = el('p', 'muted sync-git-note', S.deleteNote);
  const cancel = el('button', undefined, S.cancel);
  cancel.type = 'button';
  const confirmRemove = el('button', undefined, S.remove);
  confirmRemove.type = 'button';
  confirmRemove.dataset.testid = 'sync-remove-confirmed';
  const buttons = el('div', 'sync-git-confirm-buttons');
  buttons.append(cancel, confirmRemove);
  confirm.append(ask, tickLabel, note, buttons);
  show(confirm, false);
  /** The backup being asked about, by name; null while none is. */
  let confirming: string | null = null;
  let lastDrawn: { mine: BackupView[]; canManage: boolean; busy: boolean } = { mine: [], canManage: false, busy: false };
  const redraw = () => update(lastDrawn.mine, lastDrawn.canManage, lastDrawn.busy);
  tick.addEventListener('change', () => (confirmRemove.textContent = tick.checked ? S.removeAndDelete : S.remove));
  cancel.addEventListener('click', () => {
    confirming = null;
    redraw();
  });
  confirmRemove.addEventListener('click', () => {
    const name = confirming;
    if (!name) return;
    const repository = tick.checked;
    // Asked again where it did not go through (the repository could not be deleted: why is said), gone where it did.
    act(() => backups.remove(name, { repository }), () => {
      if (confirming === name) confirming = null;
    });
  });
  root.append(list, confirm, errors, credentials, form, help);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const address = input.value.trim();
    if (address) act(() => backups.add(kind.key, address), () => (input.value = ''));
  });
  /** The credential rows drawn, by backup: kept while it is, so what is being typed in one stays. */
  const drawn = new Map<string, { box: HTMLElement; stop: () => void }>();

  function update(mine: BackupView[], canManage: boolean, busy: boolean) {
    lastDrawn = { mine, canManage, busy };
    show(list, mine.length > 0);
    list.replaceChildren(...mine.map((b) => {
      const li = el('li');
      li.dataset.testid = `sync-target:${b.name}`;
      const dot = el('span', `sync-git-dot${!b.error && b.lastSync ? ' sync-git-online' : ''}`);
      dot.setAttribute('aria-hidden', 'true');
      li.append(dot, el('code', 'sync-git-who', b.url), el('span', 'sync-git-state', state(b)));
      if (canManage) {
        const remove = el('button', undefined, S.remove);
        remove.type = 'button';
        remove.disabled = busy;
        remove.dataset.testid = 'sync-remove';
        remove.addEventListener('click', () => {
          // One Kuraa made: asked first, its repository kept unless ticked. Any other: removed, as before.
          if (!b.made) return act(() => backups.remove(b.name));
          confirming = b.name;
          tick.checked = false;
          confirmRemove.textContent = S.remove;
          redraw();
        });
        li.append(remove);
      }
      return li;
    }));
    errors.replaceChildren(...mine.filter((b) => b.goesTo).map((b) => {
      const line = el('div', 'error-line', S.goesTo(b.url, b.goesTo!));
      line.dataset.testid = `sync-goes-to:${b.name}`;
      return line;
    }), ...mine.filter((b) => b.error).map((b) => {
      // In plain words: the host's own where it leads with them (a site asking for a token), else its kind's (0325);
      // what git said under Details.
      const said = ctx.explain(Object.assign(new Error(b.error!), { body: { kind: b.errorKind } }));
      const line = el('div', 'error-line', said.text);
      line.setAttribute('role', 'alert');
      line.dataset.testid = 'error';
      if (said.details) {
        const more = el('details', 'error-details');
        more.append(el('summary', undefined, S.details), el('pre', undefined, said.details));
        line.append(more);
      }
      return line;
    }));
    for (const [name, d] of drawn) {
      if (mine.some((b) => b.name === name)) continue;
      d.stop();
      d.box.remove();
      drawn.delete(name);
    }
    for (const b of mine) {
      if (drawn.has(b.name)) continue;
      const box = el('div');
      credentials.append(box);
      drawn.set(b.name, { box, stop: backups.mountCredential(box, b.name) });
    }
    const asked = canManage && confirming ? mine.find((b) => b.name === confirming && b.made) : undefined;
    if (!asked) confirming = null;
    show(confirm, !!asked);
    if (asked) {
      ask.textContent = S.removeAsk(asked.url);
      tickText.textContent = S.alsoDelete(asked.made!.site);
      confirmRemove.disabled = busy;
      cancel.disabled = busy;
    }
    // Each leads with one; any more added elsewhere are listed the same way.
    const adding = canManage && !mine.length;
    show(form, adding);
    show(help, adding && !!kind.help);
    add.disabled = busy;
  }
  return {
    root,
    update,
    close() {
      for (const d of drawn.values()) d.stop();
      drawn.clear();
    },
  };
}

/** The panel, drawn from the backups as they are said, and again each time they change. */
function mountPanel(ctx: PageContext, element: HTMLElement): () => void {
  const backups = ctx.service(KURAA_BACKUPS);
  element.classList.add('sync-git-settings');
  const about = el('p', 'muted sync-git-note');
  const parts = el('div');
  const failed = el('div', 'error-line');
  failed.setAttribute('role', 'alert');
  failed.dataset.testid = 'error';
  show(failed, false);
  element.append(about, parts, failed);
  const kinds = new Map<string, ReturnType<typeof kindPart>>();
  let busy = false;
  let last: Backups | null = null;
  let read = false;

  function act(fn: () => Promise<unknown>, done?: () => void) {
    busy = true;
    show(failed, false);
    draw(last);
    fn().then(done, (e: unknown) => {
      failed.textContent = ctx.explain(e).text;
      show(failed, true);
    }).finally(() => {
      busy = false;
      draw(backups.now() ?? last);
    });
  }

  function draw(b: Backups | null) {
    last = b;
    about.textContent = !b ? (read ? S.noWorkspace : '') : b.canManage ? S.forThis : S.notHere;
    for (const [key, part] of kinds) {
      if (b?.kinds.some((k) => k.key === key)) continue;
      part.close();
      part.root.remove();
      kinds.delete(key);
    }
    for (const kind of b?.kinds ?? []) {
      let part = kinds.get(kind.key);
      if (!part) {
        part = kindPart(ctx, kind, act);
        kinds.set(kind.key, part);
        parts.append(part.root);
      }
      part.update(b!.backups.filter((x) => x.kind === kind.key), b!.canManage, busy);
    }
  }

  const stop = backups.onChange((b) => {
    read = true;
    draw(b);
  });
  draw(backups.now());
  return () => {
    stop();
    for (const part of kinds.values()) part.close();
    kinds.clear();
  };
}

export const syncGitPage = definePage('sync-git', (ctx) => ({
  contributes: [contribute(SHELL_SETTINGS, { place: 'open-workspace', label: S.label, mount: (element) => mountPanel(ctx, element) })],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default syncGitPage;
