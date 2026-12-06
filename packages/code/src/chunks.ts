// A code chunk's run controls and output (0322), drawn for the core's chunk view (CodeService.drawChunks): how a run
// waiting or under way stands, Stop, Run and what to run first (behind.ts), and the latest output, with who ran it,
// where, when and for how long, and whether it may be out of date. Moved here from the client (nodeviews.ts, runs.ts).
import { CODE_RUN_KEYS, type CodeChunkView, type CodeOutput, type CodeRun } from '@kuraa-writer/feature-kit/client';
import { adviseChunk } from './behind.js';
import { S } from './strings.js';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

function button(label: string, title: string, onClick: () => void, className: string): HTMLButtonElement {
  const b = el('button', `chunk-button ${className}`, label);
  b.type = 'button';
  b.title = title;
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onClick();
  });
  return b;
}

/** Draw a chunk's run controls and output, kept as it changes, until stopped. `keyLabel` shows keys as this system does. */
export function drawChunk(chunk: CodeChunkView, keyLabel: (keys: string) => string): () => void {
  useStyle();
  const { actions, output } = chunk;
  // The elements the editor gives bare (0423 step 5): classed here, as their look is this component's.
  actions.classList.add('chunk-actions');
  output.classList.add('chunk-output');
  let ticker: ReturnType<typeof setInterval> | null = null;
  /** The run whose outputs are shown, and them: drawn again only when it is another. */
  let shown: { id: string; body: HTMLElement } | null = null;

  const draw = () => {
    if (ticker) clearInterval(ticker);
    ticker = null;
    const st = chunk.state();
    if (!st) {
      actions.replaceChildren();
      output.replaceChildren();
      output.hidden = true;
      shown = null;
      return;
    }
    const { last, pending, stale, unavailable, runsOn, askedHere, error } = st;
    const advice = adviseChunk(st.chunk);

    // How a run waiting or under way stands: here, or on another device (0062), which this one cannot stop.
    const status = pending ? el('span', 'chunk-status') : null;
    if (pending && status) {
      const where = pending.device;
      const tick = () => {
        const secs = Math.round((Date.now() - Date.parse(pending.queuedAt)) / 1000);
        status.textContent = pending.state === 'queued' ? (where ? (pending.waiting ? S.run.waitingFor(where) : S.run.queuedOn(where)) : S.run.queued) : where ? S.run.runningOn(where, secs) : S.run.running(secs);
      };
      tick();
      if (pending.state === 'running') ticker = setInterval(tick, 1000);
    }
    // Stopped from here: a run here, or one this device asked another to run (0368).
    if (pending && status && (!pending.device || askedHere)) {
      actions.replaceChildren(status, button(S.run.stop, S.run.stopTitle, () => chunk.interrupt(), 'stop'));
    } else if (unavailable) {
      // Where code runs is not there (Podman missing, say): Run is offered, but not to press, saying why as its tooltip.
      const run = button(S.run.run, unavailable, () => undefined, 'run');
      run.disabled = true;
      actions.replaceChildren(...(status ? [status] : []), run);
    } else {
      const first = advice?.runFirst;
      actions.replaceChildren(
        ...(status ? [status] : []),
        ...(first?.chunks.length ? [button(first.label, first.title, () => chunk.runFirst(first.chunks), 'rebuild')] : []),
        button(S.run.run, (runsOn ? (runsOn.online ? S.run.runOn(runsOn.device) : S.run.waitsFor(runsOn.device)) + ' ' : '') + S.run.runTitle(keyLabel(CODE_RUN_KEYS.chunk), keyLabel(CODE_RUN_KEYS.line)), () => chunk.run(), 'run'),
      );
    }

    // What stopped a run, clear or interrupt asked for here: above the output, until the next.
    const failed = error ? [el('pre', 'out-error', error)] : [];
    output.hidden = !last && !error;
    output.classList.toggle('pending', !!pending);
    const marker = advice?.marker;
    output.classList.toggle('stale', stale || !!marker);
    if (!last) {
      output.replaceChildren(...failed);
      shown = null;
      return;
    }
    const meta = el('div', 'chunk-meta');
    meta.append(el('span', undefined, describeRun(last)));
    if (stale) meta.append(Object.assign(el('span', 'chunk-stale', S.run.codeChanged), { title: S.run.codeChangedTitle }));
    else if (marker) meta.append(Object.assign(el('span', 'chunk-stale upstream', marker.text), { title: marker.title }));
    meta.append(button('×', S.run.clear, () => chunk.clear(), 'clear'));
    if (shown?.id !== last.id) {
      const body = el('div', 'chunk-outputs');
      const rendered = renderOutputs(last.outputs);
      body.append(...(rendered.length ? rendered : [el('div', 'out-none', S.run.noOutput)]));
      shown = { id: last.id, body };
    }
    output.replaceChildren(...failed, meta, shown.body);
  };

  const stop = chunk.onChange(draw);
  draw();
  return () => {
    stop();
    if (ticker) clearInterval(ticker);
    actions.replaceChildren();
    output.replaceChildren();
  };
}

// ---------------------------------------------------------------------------
// Outputs

const SHOWN_ROWS = 100;

function renderTable(o: Extract<CodeOutput, { type: 'table' }>): HTMLElement {
  const wrap = el('div', 'out-table');
  const table = el('table');
  const head = el('tr');
  if (o.rownames) head.append(el('th', 'rowname'));
  o.columns.forEach((name, i) => {
    const th = el('th', undefined, name);
    th.append(el('span', 'out-type', o.types[i] ?? ''));
    head.append(th);
  });
  const thead = el('thead');
  thead.append(head);
  table.append(thead);
  const body = el('tbody');
  const rows = Math.min(o.data[0]?.length ?? 0, SHOWN_ROWS);
  for (let r = 0; r < rows; r++) {
    const tr = el('tr');
    if (o.rownames) tr.append(el('th', 'rowname', o.rownames[r] ?? ''));
    for (const col of o.data) {
      const v = col[r] ?? '';
      tr.append(el('td', v === 'NA' ? 'na' : undefined, v));
    }
    body.append(tr);
  }
  table.append(body);
  wrap.append(table);
  wrap.append(el('div', 'out-table-foot', S.run.rows(rows, o.nrow, o.ncol)));
  return wrap;
}

export function renderOutputs(outputs: CodeOutput[]): HTMLElement[] {
  return outputs.map((o) => {
    switch (o.type) {
      case 'image': {
        const img = el('img', 'out-image');
        // Raster images only: an SVG from a chunk could carry script.
        if (/^image\/(png|jpeg|gif|webp)$/.test(o.mime)) img.src = `data:${o.mime};base64,${o.data}`;
        img.width = o.width;
        img.alt = S.run.plot;
        return img;
      }
      case 'table':
        return renderTable(o);
      default:
        return el('pre', `out-${o.type}`, o.text.replace(/\n$/, ''));
    }
  });
}

/** Who ran it, where (another device's), when (and which day, when not today), and for how long. */
export function describeRun(r: CodeRun, now = new Date()): string {
  const when = new Date(r.finishedAt ?? r.queuedAt);
  const time = when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  // An output from another day (another device's, often) says which.
  const at = when.toDateString() === now.toDateString() ? time : `${when.toLocaleDateString([], { day: 'numeric', month: 'short', ...(when.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })} ${time}`;
  const took = r.ms === null ? '' : r.ms < 1000 ? ` · ${r.ms} ms` : ` · ${(r.ms / 1000).toFixed(1)} s`;
  const where = r.device ? ` · ${S.run.onDevice(r.device)}` : '';
  return `${r.chunk.partial ? S.run.ranPart : ''}${r.by.name}${where} · ${at}${took}`;
}

// ---------------------------------------------------------------------------
// Styles: put in the page once, in its colours and spacing.

function useStyle(): void {
  if (typeof document === 'undefined' || document.head.querySelector('style[data-kuraa-code]')) return;
  const style = document.createElement('style');
  style.dataset.kuraaCode = '';
  style.textContent = CSS;
  document.head.append(style);
}

const CSS = `
.chunk-actions { margin-left: auto; display: flex; align-items: center; gap: var(--sp-2); font: 12px var(--font); }
.chunk-button { font: 12px var(--font); padding: var(--sp-1) var(--sp-7); border-color: transparent; background: none; color: var(--muted); }
.chunk-button:hover { color: var(--text); background: var(--selected); }
.chunk-button.run { color: var(--accent); font-weight: 600; }
.chunk-button.stop { color: var(--warn); }
.chunk-status { color: var(--muted); padding: 0 var(--sp-4); }
.chunk-output { border-top: 1px solid var(--border); background: var(--surface); font-size: var(--fs-13); }
.chunk-output.pending .chunk-outputs { opacity: 0.45; }
.chunk-meta { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-3) var(--sp-8); font: 11px var(--font); color: var(--muted); }
.chunk-meta .clear { margin-left: auto; padding: 0 var(--sp-5); }
.chunk-stale { color: var(--warn); }
.chunk-button.rebuild { color: var(--warn); }
.chunk-output.stale .chunk-outputs { opacity: 0.7; }
.chunk-output > .out-error { margin: 0; padding: var(--sp-3) var(--sp-8) 0; font: 12.5px/1.45 var(--mono); white-space: pre-wrap; color: var(--tok-deleted); }
.chunk-outputs { padding: var(--sp-2) var(--sp-10) var(--sp-8); display: grid; gap: var(--sp-6); overflow-x: auto; }
.chunk-outputs pre { margin: 0; font: 12.5px/1.45 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.chunk-outputs .out-message { color: var(--muted); }
.chunk-outputs .out-warning { color: var(--warn); }
.chunk-outputs .out-error { color: var(--tok-deleted); }
.chunk-outputs .out-note, .chunk-outputs .out-none { color: var(--muted); font-style: italic; }
.out-image { max-width: 100%; height: auto; display: block; background: #fff; border-radius: var(--r-3); }
.out-table { overflow-x: auto; }
.out-table table { border-collapse: collapse; font: 12px/1.4 var(--mono); }
.out-table th, .out-table td { padding: var(--sp-2) var(--sp-10) var(--sp-2) 0; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--border); }
.out-table thead th { font-weight: 600; vertical-align: bottom; }
.out-table .rowname { text-align: left; color: var(--muted); font-weight: 400; }
.out-type { display: block; font-weight: 400; font-size: var(--fs-10_5); color: var(--muted); }
.out-table td.na { color: var(--muted); font-style: italic; }
.out-table-foot { font: 11px var(--font); color: var(--muted); padding-top: var(--sp-3); }
`;
