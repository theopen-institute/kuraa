// A code chunk's run controls and output (0322), drawn for the core's chunk view (CodeService.drawChunks): how its output
// stands and whether the state after it is kept (0842), how a run waiting or under way stands, Stop, Run and what to
// run first (behind.ts), and the latest output, with who ran it, where, when and for how long, and whether it may be
// out of date. Moved here from the client (nodeviews.ts, runs.ts).
import { CODE_RUN_KEYS } from '@kuraa-writer/page-kit';
import type { CodeChunkView, CodeOutput, CodeRun } from './contract.js';
import { adviseChunk, keptHere, standing, startsFrom } from './behind.js';
import { S } from './strings.js';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

function button(label: string, title: string, onClick: () => void, className: string): HTMLButtonElement {
  const b = el('button', `code-chunk-button code-chunk-${className}`, label);
  b.type = 'button';
  b.title = title;
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onClick();
  });
  return b;
}

/**
 * Draw a chunk's run controls and output, kept as it changes, until stopped. `keyLabel` shows keys as this system does;
 * `saveFiles` saves the files a run's output was made from (1155).
 */
export function drawChunk(chunk: CodeChunkView, keyLabel: (keys: string) => string, saveFiles?: (run: CodeRun) => void): () => void {
  const { actions, output } = chunk;
  // The elements the editor gives bare (0423 step 5): classed here, as their look is this component's (styles.css).
  actions.classList.add('code-chunk-actions');
  output.classList.add('code-chunk-output');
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
    // How its output stands, and whether the state after it is kept (0842): before Run.
    const stands = standing(st, advice?.marker);
    const { kept, here } = keptHere(st.chunk);
    const mark = el('span', `code-chunk-standing code-chunk-standing-${stands.is}`);
    mark.title = here ? `${stands.title} ${S.standing.here}` : stands.title;
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', mark.title);
    const marks = [mark, ...(kept ? [Object.assign(el('span', 'code-chunk-kept', S.standing.kept), { title: S.standing.keptTitle })] : [])];
    const starts = startsFrom(st.chunk);

    // How a run waiting or under way stands: here, or on another device (0062), which this one cannot stop.
    const status = pending ? el('span', 'code-chunk-status') : null;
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
      actions.replaceChildren(...marks, status, button(S.run.stop, S.run.stopTitle, () => chunk.interrupt(), 'stop'));
    } else if (unavailable) {
      // Where code runs is not there (Podman missing, say): Run is offered, but not to press, saying why as its tooltip.
      const run = button(S.run.run, unavailable, () => undefined, 'run');
      run.disabled = true;
      actions.replaceChildren(...marks, ...(status ? [status] : []), run);
    } else {
      const first = advice?.runFirst;
      actions.replaceChildren(
        ...marks,
        ...(status ? [status] : []),
        ...(first?.chunks.length ? [button(first.label, first.title, () => chunk.runFirst(first.chunks), 'rebuild')] : []),
        button(S.run.run, (runsOn ? (runsOn.online ? S.run.runOn(runsOn.device) : S.run.waitsFor(runsOn.device)) + ' ' : '') + S.run.runTitle(keyLabel(CODE_RUN_KEYS.chunk), keyLabel(CODE_RUN_KEYS.line)) + (starts ? ` ${starts}` : ''), () => chunk.run(), 'run'),
      );
    }

    // What stopped a run, clear or interrupt asked for here: above the output, until the next.
    const failed = error ? [el('pre', 'code-out-error', error)] : [];
    output.hidden = !last && !error;
    output.classList.toggle('code-chunk-pending', !!pending);
    const marker = advice?.marker;
    output.classList.toggle('code-chunk-out-of-date', stale || (!!marker && !marker.quiet));
    if (!last) {
      output.replaceChildren(...failed);
      shown = null;
      return;
    }
    const meta = el('div', 'code-chunk-meta');
    meta.append(el('span', undefined, describeRun(last)));
    if (stale) meta.append(Object.assign(el('span', 'code-chunk-stale', S.run.codeChanged), { title: S.run.codeChangedTitle }));
    else if (marker) meta.append(Object.assign(el('span', marker.quiet ? 'code-chunk-again' : 'code-chunk-stale code-chunk-upstream', marker.text), { title: marker.title }));
    const end = el('span', 'code-chunk-meta-end');
    if (saveFiles && last.madeFrom) end.append(button(S.run.files, S.run.filesTitle, () => saveFiles(last), 'files'));
    end.append(button('×', S.run.clear, () => chunk.clear(), 'clear'));
    meta.append(end);
    if (shown?.id !== last.id) {
      const body = el('div', 'code-chunk-outputs');
      const rendered = renderOutputs(last.outputs);
      body.append(...(rendered.length ? rendered : [el('div', 'code-out-none', S.run.noOutput)]));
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
  const wrap = el('div', 'code-out-table');
  const table = el('table');
  const head = el('tr');
  if (o.rownames) head.append(el('th', 'code-out-rowname'));
  o.columns.forEach((name, i) => {
    const th = el('th', undefined, name);
    th.append(el('span', 'code-out-type', o.types[i] ?? ''));
    head.append(th);
  });
  const thead = el('thead');
  thead.append(head);
  table.append(thead);
  const body = el('tbody');
  const rows = Math.min(o.data[0]?.length ?? 0, SHOWN_ROWS);
  for (let r = 0; r < rows; r++) {
    const tr = el('tr');
    if (o.rownames) tr.append(el('th', 'code-out-rowname', o.rownames[r] ?? ''));
    for (const col of o.data) {
      const v = col[r] ?? '';
      tr.append(el('td', v === 'NA' ? 'code-out-na' : undefined, v));
    }
    body.append(tr);
  }
  table.append(body);
  wrap.append(table);
  wrap.append(el('div', 'code-out-table-foot', S.run.rows(rows, o.nrow, o.ncol)));
  return wrap;
}

export function renderOutputs(outputs: CodeOutput[]): HTMLElement[] {
  return outputs.map((o) => {
    switch (o.type) {
      case 'image': {
        const img = el('img', 'code-out-image');
        // Raster images only: an SVG from a chunk could carry script.
        if (/^image\/(png|jpeg|gif|webp)$/.test(o.mime)) img.src = `data:${o.mime};base64,${o.data}`;
        img.width = o.width;
        img.alt = S.run.plot;
        return img;
      }
      case 'table':
        return renderTable(o);
      default:
        return el('pre', `code-out-${o.type}`, o.text.replace(/\n$/, ''));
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
