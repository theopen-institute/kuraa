// In-app replacements for window.prompt and window.confirm. Electron does not
// implement window.prompt (it returns nothing), so every question the client asks
// goes through these. They are plain DOM so commands and node views can use them.
// Each is a native modal <dialog>, as the Vue ones are (focus.ts): the page behind
// inert, Tab staying in it, Escape cancelling, and focus going back where it was.
import { openModal } from './focus.js';
import { S } from './strings.js';

let asked = 0;

interface AskOptions {
  /** The text field's initial value; omit for a yes/no question. */
  value?: string;
  ok?: string;
  danger?: boolean;
  /**
   * A box to tick under a yes/no question ("Don't ask again"): its label. Answered yes, `'checked'` where ticked. Several:
   * one of them at most (one ticked, the others can't be), the second ticked `'checked1'`, and so on.
   */
  check?: string | string[];
  /** Only told, nothing asked: OK alone, no Cancel. */
  tell?: boolean;
  /** A second answer, between Cancel and the first (answered: `'other'`). */
  other?: string;
}

function open(message: string, opts: AskOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal-backdrop';
    // A yes/no question is an alert dialog: it asks before something happens.
    if (opts.value === undefined) dialog.setAttribute('role', 'alertdialog');
    const id = `ask-${++asked}`;
    dialog.setAttribute('aria-labelledby', id);
    const form = document.createElement('form');
    form.className = 'modal';
    form.dataset.testid = 'ask';

    const label = document.createElement('label');
    label.className = 'field';
    const text = document.createElement('span');
    text.className = 'ask-message';
    text.id = id;
    text.textContent = message;
    label.append(text);
    let input: HTMLInputElement | null = null;
    if (opts.value !== undefined) {
      input = document.createElement('input');
      input.value = opts.value;
      input.spellcheck = false;
      label.append(input);
    }
    const checks: HTMLInputElement[] = [];
    const checkRows = (opts.check === undefined || input !== null ? [] : [opts.check].flat()).map((words, i) => {
      const row = document.createElement('label');
      row.className = 'pref-check';
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.dataset.testid = i ? `ask-check-${i}` : 'ask-check';
      check.addEventListener('change', () => {
        for (const c of checks) if (c !== check) c.disabled = check.checked;
      });
      checks.push(check);
      row.append(check, ` ${words}`);
      return row;
    });
    /** Which box is ticked, as it is answered: '' where none is. */
    const ticked = () => {
      const i = checks.findIndex((c) => c.checked);
      return i < 0 ? '' : `checked${i || ''}`;
    };

    const actions = document.createElement('div');
    actions.className = 'modal-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = S.common.cancel;
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = opts.danger ? 'primary danger' : 'primary';
    ok.textContent = opts.ok ?? S.common.ok;
    const other = opts.other === undefined ? null : document.createElement('button');
    if (other) {
      other.type = 'button';
      other.textContent = opts.other!;
      other.dataset.testid = 'ask-other';
    }
    if (opts.tell) actions.append(ok);
    else actions.append(cancel, ...(other ? [other] : []), ok);
    form.append(label, ...checkRows, actions);
    dialog.append(form);

    let release = () => {};
    const close = (result: string | null) => {
      release();
      dialog.remove();
      resolve(result);
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      close(input ? input.value : ticked());
    });
    cancel.addEventListener('click', () => close(null));
    other?.addEventListener('click', () => close(ticked() ? OTHER_CHECKED : OTHER));
    dialog.addEventListener('mousedown', (e) => {
      if (e.target === dialog) close(null);
    });
    document.body.append(dialog);
    release = openModal(dialog, { onEscape: () => close(null), initial: input ?? ok });
    if (input) {
      // Select the file name without its extension, as file managers do; all of
      // it if nothing follows its last slash (a link's `https://`, to paste over).
      const dot = input.value.lastIndexOf('.');
      const slash = input.value.lastIndexOf('/');
      if (slash + 1 === input.value.length) input.select();
      else input.setSelectionRange(slash + 1, dot > slash + 1 ? dot : input.value.length);
    }
  });
}

/** Ask for a line of text. Resolves to null if cancelled. */
export function askText(message: string, value = '', ok?: string): Promise<string | null> {
  return open(message, { value, ok });
}

/** Ask a yes/no question with a box to tick beneath ("Don't ask again"): whether yes, and whether ticked. */
export async function askConfirmChecked(message: string, ok: string, check: string, danger = false): Promise<{ yes: boolean; checked: boolean }> {
  const said = await open(message, { ok, check, danger });
  return { yes: said !== null, checked: said === 'checked' };
}

/** Ask a yes/no question with boxes to tick beneath, one of them at most: whether yes, and which was ticked (null: none). */
export async function askConfirmOneOf(message: string, ok: string, boxes: string[]): Promise<{ yes: boolean; ticked: number | null }> {
  const said = await open(message, { ok, check: boxes });
  return { yes: said !== null, ticked: said?.startsWith('checked') ? Number(said.slice('checked'.length)) : null };
}

/** Say why something cannot be done (0484): OK alone. Resolves once it is closed. */
export async function askTell(message: string): Promise<void> {
  await open(message, { tell: true });
}

/** What `open` says for the second answer: never a text field's (a question with two answers has none). */
const OTHER = '\u0000other';

/** The same, with the box beneath ticked. */
const OTHER_CHECKED = '\u0000other-checked';

/** A question with two answers and a box to tick beneath: which answer, and whether ticked. */
export async function askChoiceChecked(message: string, ok: string, other: string, check: string): Promise<{ chose: 'ok' | 'other'; checked: boolean } | null> {
  const said = await open(message, { ok, other, check });
  if (said === null) return null;
  return said === OTHER || said === OTHER_CHECKED ? { chose: 'other', checked: said === OTHER_CHECKED } : { chose: 'ok', checked: said === 'checked' };
}

/** Ask a question with two answers besides Cancel: `ok` the first (its button the main one), `other` the second. */
export async function askChoice(message: string, ok: string, other: string): Promise<'ok' | 'other' | null> {
  const said = await open(message, { ok, other });
  return said === null ? null : said === OTHER ? 'other' : 'ok';
}

/** Ask a yes/no question. */
export async function askConfirm(message: string, ok: string = S.common.ok, danger = false): Promise<boolean> {
  return (await open(message, { ok, danger })) !== null;
}

/** Whether to connect to a host a link names that this browser does not know (M4, 0613), asked before the app starts. */
export function askConnectTo(host: string): Promise<boolean> {
  return askConfirm(S.connection.askOther(host), S.connection.connect);
}
