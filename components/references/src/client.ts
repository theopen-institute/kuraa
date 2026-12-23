// References' page part (0427 §3): its panel on its page in Settings › Components. For each source a provider
// contributes, the libraries its credential reaches, each switched on (searched when you type @) or off, and what may
// be written back to them; a source with no credential yet, a link to its provider's row, where the core keeps its key
// (the broker never holds it). What the person chooses is References' settings for them (`libraries`, so on every
// computer of theirs), and told to its person part at once (`POST choices`), which keeps it on this computer too.
//
// Sealed (0426): it imports only the page's kit and its own files; its look is its own (`styles`, from styles.css, every
// class it draws starting "references-", beside feature-ui's common `muted` and `error-line`).
import { contribute, definePage, SHELL_SETTINGS, type FeatureSettings, type Json, type PageContext, type RouteReply } from '@kuraa-writer/page-kit';
import { CHOOSE, SOURCES, UPDATE } from './routes.js';
import { S, when } from './strings.js';
import STYLES from './styles.css?inline';

type Reply = RouteReply<typeof SOURCES>;
type Source = Reply['sources'][number];
type Library = NonNullable<Source['account']>['libraries'][number];
type Choices = Reply['choices'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** A checkbox with its words, its test id, and what it does as it is changed. */
function check(text: string, checked: boolean, disabled: boolean, testid: string, change: (on: boolean) => void, nameClass?: string): HTMLLabelElement {
  const label = el('label');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.disabled = disabled;
  input.dataset.testid = testid;
  input.addEventListener('change', () => change(input.checked));
  label.append(input, el('span', nameClass, text));
  return label;
}

/** What is said of a library beside its switch: what the credential may do there, and this computer's copy of it. */
function state(l: Library): string {
  if (!l.read) return S.cannotRead;
  const access = S.access(l);
  if (!l.on || !l.copy) return access;
  if (l.copy.updated) return `${access}; ${S.copy(l.copy.size, when(l.copy.updated))}`;
  return l.copy.problem ? access : `${access}; ${S.copying.toLowerCase()}`;
}

/** A copy being made for the first time: looked at again until it is made (or fails). */
const copying = (r: Reply | null) => !!r?.sources.some((s) => s.account?.libraries.some((l) => l.on && l.copy && !l.copy.updated && !l.copy.problem));

/** The panel: drawn from what the person part says, and again as keys, choices or copies change. */
function mountPanel(ctx: PageContext, element: HTMLElement, keyHere?: (feature: string) => boolean): () => void {
  element.classList.add('references-panel');
  const failed = el('p', 'error-line');
  failed.setAttribute('role', 'alert');
  failed.hidden = true;
  const list = el('div');
  element.append(failed, list);

  let reply: Reply | null = null;
  let busy: string | null = null;
  let error: { source: string; text: string } | null = null;
  let poll: ReturnType<typeof setTimeout> | null = null;
  let gone = false;

  async function load() {
    try {
      reply = await ctx.route(SOURCES);
      failed.hidden = true;
    } catch (e) {
      failed.textContent = ctx.explain(e).text;
      failed.hidden = false;
    }
    if (gone) return;
    draw();
    if (poll) clearTimeout(poll);
    poll = copying(reply) ? setTimeout(() => void load(), 2000) : null;
  }

  async function act(source: string, what: string, fn: () => Promise<unknown>) {
    busy = what;
    error = null;
    draw();
    try {
      await fn();
    } catch (e) {
      error = { source, text: ctx.explain(e).text };
    } finally {
      busy = null;
      await load();
    }
  }

  /** One library's choice changed: kept in the person's settings (every computer of theirs), and told here at once. */
  function choose(source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }) {
    const was: Choices = reply?.choices ?? {};
    const next: Choices = { ...was, [source]: { ...was[source], [library]: { ...was[source]?.[library], ...change } } };
    void act(source, Object.keys(change)[0]!, async () => {
      const mine: FeatureSettings = ctx.you.get();
      ctx.you.set({ ...mine, libraries: next as Json });
      await ctx.route(CHOOSE, { body: { libraries: next } });
    });
  }

  function sourcePart(s: Source): HTMLElement {
    const root = el('section', 'references-source');
    root.dataset.testid = `references:${s.id}`;
    root.append(el('h3', undefined, s.label));
    if (!s.account) {
      // Its credential is its provider's: added in that feature's settings, where the core keeps it.
      const p = el('p', 'references-note muted', `${S.noKey(s.label)} `);
      const go = el('button', 'references-link', S.addKey(s.label));
      go.type = 'button';
      go.dataset.testid = `references-add-key:${s.id}`;
      go.addEventListener('click', () => ctx.window.openSettings({ section: 'components', kind: 'features', id: s.feature }));
      p.append(go);
      root.append(p);
    } else {
      const ls = s.account.libraries;
      root.append(el('h4', undefined, S.libraries));
      const ul = el('ul', 'references-list');
      for (const l of ls) {
        const li = el('li');
        li.dataset.testid = `references-library:${l.id}`;
        li.append(
          check(l.name, l.on, !!busy || !l.read, `references-on:${l.id}`, (on) => choose(s.id, l.id, { on }), 'references-name'),
          el('span', 'references-state', state(l)),
        );
        if (l.on && l.copy?.problem) {
          const problem = el('p', 'references-problem', l.copy.problem);
          problem.setAttribute('role', 'alert');
          li.append(problem);
        }
        ul.append(li);
      }
      root.append(ul);
      if (ls.some((l) => l.on)) {
        const update = el('button', undefined, busy === 'update' ? S.updating : S.updateNow);
        update.type = 'button';
        update.disabled = !!busy;
        update.dataset.testid = 'references-update';
        update.addEventListener('click', () => void act(s.id, 'update', () => ctx.route(UPDATE, { body: { source: s.id } })));
        const p = el('p');
        p.append(update);
        root.append(p);
      }
      // Writing to its libraries from Kuraa's own views: only where the person says (0191, 0251). Apart from the switches
      // above: those say what is searched, these what is written back.
      const writable = ls.filter((l) => l.on && l.write);
      if (writable.length) {
        root.append(el('h4', undefined, S.writes(s.label)));
        for (const l of writable) {
          const box = el('div', 'references-writes');
          box.dataset.testid = `references-writes:${l.id}`;
          box.append(el('p', 'references-name', l.name));
          if (l.notes) box.append(check(S.edits(s.label), l.edits, !!busy, `references-edits:${l.id}`, (edits) => choose(s.id, l.id, { edits })));
          box.append(check(S.marks(s.label), l.marks, !!busy, `references-marks:${l.id}`, (marks) => choose(s.id, l.id, { marks })));
          root.append(box);
        }
      }
    }
    if (error?.source === s.id) {
      const line = el('p', 'references-problem', error.text);
      line.setAttribute('role', 'alert');
      root.append(line);
    }
    return root;
  }

  function draw() {
    if (!reply) return;
    // One with no key is left out where the key's field is in the same card (1009): the field says it.
    const shown = reply.sources.filter((s) => s.account || !keyHere?.(s.feature));
    list.replaceChildren(...(reply.sources.length ? shown.map(sourcePart) : [el('p', 'references-note muted', S.noSources)]));
  }

  const stops = [
    // A key added or removed (in its provider's row) changes what is reached; a choice made on another computer, what is on.
    ctx.onCredentialsChange(() => void load()),
    ctx.you.onChanged(() => void load()),
  ];
  void load();
  return () => {
    gone = true;
    if (poll) clearTimeout(poll);
    for (const stop of stops) stop();
  };
}

export const referencesPage = definePage('references', (ctx) => ({
  contributes: [contribute(SHELL_SETTINGS, { place: 'you', label: S.label, mount: (element, frame) => mountPanel(ctx, element, frame.keyHere) })],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default referencesPage;
