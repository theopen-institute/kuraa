// LibreOffice in a worker thread of the host (decision 0219): its WebAssembly build (build/build-libreoffice.mjs)
// loaded from the folder it was fetched to, LibreOfficeKit started, and documents opened, painted, given input and
// saved as the host asks, one request at a time. Scripts of their own (no file to find in a bundle), CommonJS.
//
// Three kinds of thread:
// - **The engine's worker** (WORKER, eval'd): the module's main runtime thread. It holds the module's file system,
//   which every other thread's file calls are handed to, so it never waits for one of LibreOffice's locks; it
//   writes what is opened, reads what is saved, and passes the rest on.
// - **LibreOfficeKit's thread**: the one the module starts for `main` (`callMain`, the build running main on a
//   thread of its own), taken over before LibreOffice's main runs. LibreOfficeKit starts on it and every call to
//   it is made from it, as a client calls it on any other platform: a thread that may wait for LibreOffice's locks
//   (each call takes its lock; its main loop runs on a thread of its own, which LibreOfficeKit starts). Its
//   callbacks come from that other thread, so the callback registered is the one compiled in (patch 03), which
//   queues each in the module's memory and counts it; this thread waits on the count (Atomics.waitAsync) between
//   calls and takes them in order.
// - **LibreOffice's other threads**: Emscripten's pthreads, each a worker.
// Each loads the glue (soffice.js) through THREAD (`threadScript`), written beside it for the engine's run, which
// readies what the glue looks for in Node and amends it where it would not work there.

/** What each thread of the module loads (as `Module.mainScriptUrlOrBlob`): the glue, readied and amended. */
export function threadScript(dir: string, tilePx: number): string {
  return `const DIR = ${JSON.stringify(dir)}, TILE = ${tilePx};\n${THREAD}`;
}

const THREAD = String.raw`
(function () {
'use strict';
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL, fileURLToPath } = require('node:url');
const vm = require('node:vm');

const glue = join(DIR, 'soffice.js');
// The glue is run in this thread's own context (its Module is the one given there, if any), as a script: its
// top-level names are this context's, which is why everything here is in a function of its own.
globalThis.require = createRequire(glue);
globalThis.__filename = glue;
globalThis.__dirname = DIR;
// LibreOffice reads where it was loaded from as a browser says it (desktop/source/app/initjsunoscripting.cxx: the
// base of Module.uno_scripts, none here), and runs those scripts as a browser's worker would, on 'self', as
// Emscripten's own threads under Node have it.
globalThis.location = { href: pathToFileURL(glue).href };
globalThis.self = globalThis;
globalThis.importScripts = (...urls) => { for (const u of urls) vm.runInThisContext(readFileSync(fileURLToPath(u), 'utf8'), { filename: u }); };

let source = readFileSync(glue, 'utf8');
const unamended = [];
function amend(pattern, by, what) {
  if (pattern.test(source)) source = source.replace(pattern, by);
  else unamended.push(what);
}
// The main runtime thread waits as a browser's main thread does, in short turns, doing what other threads hand it
// between them, rather than blocking outright (Atomics.wait, which Emscripten lets a main thread under Node do):
// LibreOffice's threads hand it their file system calls, and a malloc's lock is no reason to stop taking them. In
// a Node worker the glue thinks itself in some worker, so it is said to be the main one, too.
amend(/(__emscripten_thread_init\(\s*[A-Za-z_$][\w$]*\s*,\s*(?:\/\*is_main=\*\/)?\s*)!ENVIRONMENT_IS_WORKER(\s*,\s*(?:\/\*is_runtime=\*\/)?\s*1\s*,\s*(?:\/\*can_block=\*\/)?\s*)!ENVIRONMENT_IS_WEB/,
  '$1true$2false', 'where the main thread is said to block');
// The thread the engine asks for next (callMain's) is handed a port to it with its first message, and runs
// LibreOfficeKit for it (takeOver, below) rather than its entry point.
amend(/(var msg\s*=\s*\{\s*cmd:\s*"run",[^}]*\};)/,
  '$1if(globalThis.__kuraaTakeNext){msg.kuraa=globalThis.__kuraaTakeNext;globalThis.__kuraaTakeNext=null;threadParams.transferList=[...(threadParams.transferList||[]),msg.kuraa]}',
  'where a thread is started');
amend(/try\s*\{\s*invokeEntryPoint\(msgData\.start_routine,\s*msgData\.arg\)\s*\}/,
  'try{if(msgData.kuraa)globalThis.__kuraaTakeOver(msgData.kuraa);else invokeEntryPoint(msgData.start_routine,msgData.arg)}',
  'where a thread runs its entry point');
// LibreOfficeKit hands the thread it started on a channel for scripting LibreOffice from JavaScript
// (resolveUnoMain), by a message whose port a Node worker's message never carries: not used here, it is not sent.
amend(/sofficeMain\.postMessage\(\{\s*cmd:\s*"LOWA-channel"\s*\},\s*\[channel\.port2\]\);/, '', 'where LibreOffice hands over its scripting channel');

globalThis.__kuraaTakeOver = (port) => takeOver(port);
vm.runInThisContext(source, { filename: glue });
if (unamended.length && globalThis.__kuraaLog) globalThis.__kuraaLog('kuraa: could not find ' + unamended.join('; ') + ' in the glue: LibreOffice may not work');

// LibreOfficeKit's thread: requests in by the port, one at a time, each answered; callbacks and log lines out.
function takeOver(port) {
  const KINDS = ['text', 'spreadsheet', 'presentation', 'drawing'];
  const say = (m) => port.postMessage({ log: String(m) });
  class Refusal extends Error {}

  // The module's memory as it is now (it grows, and its buffer with it).
  const u8 = () => new Uint8Array(wasmMemory.buffer);
  const i32 = () => new Int32Array(wasmMemory.buffer);
  const u32 = () => new Uint32Array(wasmMemory.buffer);
  const call = (ptr, a) => dynCall('i', ptr, a);
  const fn = (cls, slot) => { const ptr = u32()[(cls >> 2) + slot]; return (...a) => call(ptr, a); };
  const cstr = (s) => { const b = Buffer.from(String(s) + '\0', 'utf8'); const p = _malloc(b.length); u8().set(b, p); return p; };
  const text = (p) => {
    if (!p) return '';
    const m = u8();
    let end = p;
    while (m[end]) end++;
    return Buffer.from(m.slice(p, end)).toString('utf8');
  };
  function withStrings(list, f) {
    const ps = list.map((s) => (s == null ? 0 : cstr(s)));
    try { return f(...ps); } finally { for (const p of ps) if (p) _free(p); }
  }

  // LibreOfficeKit's function tables (LibreOfficeKit.h): each entry's place, nSize first.
  const K = { getError: 3, documentLoadWithOptions: 4, freeError: 5, setOption: 14 };
  const D = { destroy: 1, saveAs: 2, getDocumentType: 3, getParts: 4, getPart: 6, setPart: 7, getPartName: 8, paintTile: 10,
    getTileMode: 11, getDocumentSize: 12, initializeForRendering: 13, registerCallback: 14, postKeyEvent: 15, postMouseEvent: 16,
    postUnoCommand: 17, getTextSelection: 19, getCommandValues: 23, setClientZoom: 24, setClientVisibleArea: 25, createView: 26,
    destroyView: 27, setView: 28, getView: 29, paintPartTile: 33, postWindowExtTextInputEvent: 41 };

  let kit = 0, kcls = 0;
  const kcall = (slot, ...a) => fn(kcls, slot)(kit, ...a);
  const docs = new Map();
  const dcall = (d, slot, ...a) => fn(d.cls, slot)(d.ptr, ...a);
  function docOf(id) { const d = docs.get(id); if (!d) throw new Refusal('That document is not open.'); return d; }
  function on(d, view) { dcall(d, D.setView, view); }
  function lastError() {
    const e = kcall(K.getError);
    const why = text(e);
    if (e) kcall(K.freeError, e);
    return why;
  }

  // Callbacks: each registration's pData says whose (the document's id, and the view).
  let counter = 0;
  function drain() {
    for (;;) {
      const p = _kuraa_lok_take();
      if (!p) return;
      const at = p >> 2;
      const type = i32()[at], tag = i32()[at + 1], payload = text(u32()[at + 2]);
      _kuraa_lok_free(p);
      const doc = Math.floor(tag / 65536), view = tag % 65536;
      const d = docs.get(doc);
      if (d && type === 8 && payload.startsWith('.uno:ModifiedStatus=')) d.modified = payload.endsWith('=true');
      port.postMessage({ event: { doc, view, type, payload } });
    }
  }
  function waitForCallbacks() {
    drain();
    const a = i32();
    const w = Atomics.waitAsync(a, counter >> 2, Atomics.load(a, counter >> 2));
    if (w.async) w.value.then(waitForCallbacks); else setImmediate(waitForCallbacks);
  }
  function register(d, view) {
    on(d, view);
    dcall(d, D.registerCallback, _kuraa_lok_callback_ptr(), d.id * 65536 + view);
  }

  /** A string LibreOfficeKit hands over (to be freed), as text. */
  function taken(p) {
    const s = text(p);
    if (p) _free(p);
    return s;
  }
  /** The size of the part a view shows, in twips. */
  function sizeOf(d) {
    const p = _malloc(8);
    try {
      i32()[p >> 2] = 0; i32()[(p >> 2) + 1] = 0;
      dcall(d, D.getDocumentSize, p, p + 4);
      return { width: i32()[p >> 2], height: i32()[(p >> 2) + 1] };
    } finally { _free(p); }
  }
  function info(d, view) {
    on(d, view);
    const kind = KINDS[dcall(d, D.getDocumentType)] || 'other';
    const parts = dcall(d, D.getParts), part = dcall(d, D.getPart);
    // Each part's name: a sheet's, a slide's (a text document's one part has none worth saying).
    const partNames = kind === 'text' ? [] : Array.from({ length: parts }, (_, i) => taken(dcall(d, D.getPartName, i)));
    return { kind, parts, part, partNames, ...sizeOf(d), modified: d.modified };
  }
  /** Pixels painted from LibreOffice's buffer, RGBA. */
  function pixels(d, buf, n) {
    const px = u8().slice(buf, buf + n);
    if (d.bgra) for (let i = 0; i < n; i += 4) { const b = px[i]; px[i] = px[i + 2]; px[i + 2] = b; }
    return px;
  }

  const ops = {
    init() {
      kit = withStrings(['/instdir/program'], (p) => _libreofficekit_hook_2(p, 0));
      if (!kit) throw new Refusal('LibreOffice did not start (LibreOfficeKit gave nothing).');
      kcls = u32()[kit >> 2];
      counter = _kuraa_lok_counter();
      waitForCallbacks();
      return true;
    },
    // path: where the engine's worker wrote it, in the module's file system.
    load(id, path, name) {
      const ptr = withStrings(['file://' + path, 'Language=en-US'], (u, o) => kcall(K.documentLoadWithOptions, u, o));
      if (!ptr) {
        const why = lastError();
        throw new Refusal('LibreOffice could not open ' + name + (why ? ': ' + why : '.'));
      }
      const d = { id, ptr, cls: u32()[ptr >> 2], path, modified: false };
      docs.set(id, d);
      withStrings(['{}'], (a) => dcall(d, D.initializeForRendering, a));
      d.bgra = dcall(d, D.getTileMode) === 1;
      const view = dcall(d, D.getView);
      register(d, view);
      return { doc: id, view, info: info(d, view) };
    },
    createView(doc) {
      const d = docOf(doc);
      const view = dcall(d, D.createView);
      // Readied for rendering as the first view was (0693): without it, LibreOffice takes a click in the view to be past
      // the document's end, wherever it is.
      on(d, view);
      withStrings(['{}'], (a) => dcall(d, D.initializeForRendering, a));
      register(d, view);
      return view;
    },
    destroyView(doc, view) {
      dcall(docOf(doc), D.destroyView, view);
      return true;
    },
    info(doc, view) { return info(docOf(doc), view); },
    // Painted from the part asked for, whichever the view shows (paintPartTile: the view's own part left as it is).
    tile(doc, view, t) {
      const d = docOf(doc);
      on(d, view);
      // The view's zoom, as tiles ask for it: what a spreadsheet's cells are laid out at.
      d.zooms ??= new Map();
      if (d.zooms.get(view) !== t.tileTwips) {
        dcall(d, D.setClientZoom, TILE, TILE, t.tileTwips, t.tileTwips);
        d.zooms.set(view, t.tileTwips);
      }
      const n = TILE * TILE * 4;
      const buf = _malloc(n);
      try {
        // Cleared first: LibreOffice paints nothing beyond the document's pages, where memory left from an earlier tile
        // (its text) or never written showed (0683); clear, the viewer's own surface shows there.
        u8().fill(0, buf, buf + n);
        dcall(d, D.paintPartTile, buf, t.part | 0, 0, TILE, TILE, t.col * t.tileTwips, t.row * t.tileTwips, t.tileTwips, t.tileTwips);
        return pixels(d, buf, n);
      } finally { _free(buf); }
    },
    // A whole part, small (a slide's thumbnail): so many pixels wide, as high as the part is for it; its pixels, RGBA.
    thumbnail(doc, view, part, width) {
      const d = docOf(doc);
      on(d, view);
      const size = sizeOf(d);
      if (!(size.width > 0 && size.height > 0)) throw new Refusal('It has no size to draw.');
      const w = Math.max(16, Math.min(512, width | 0)), h = Math.max(1, Math.min(1024, Math.round((w * size.height) / size.width)));
      const n = w * h * 4;
      const buf = _malloc(n);
      try {
        u8().fill(0, buf, buf + n);
        // Drawn at its own scale (the view's zoom, as its tiles set it, would draw it at theirs): the next tile sets
        // the view's again.
        dcall(d, D.setClientZoom, w, h, size.width, size.height);
        if (d.zooms) d.zooms.delete(view);
        dcall(d, D.paintPartTile, buf, part | 0, 0, w, h, 0, 0, size.width, size.height);
        return { width: w, height: h, rgba: pixels(d, buf, n) };
      } finally { _free(buf); }
    },
    // A spreadsheet's row and column headers over an area (twips): LibreOffice's own JSON for them.
    headers(doc, view, x, y, w, h) {
      const d = docOf(doc);
      on(d, view);
      const q = '.uno:ViewRowColumnHeaders?x=' + Math.round(x) + '&y=' + Math.round(y) + '&width=' + Math.round(w) + '&height=' + Math.round(h);
      const json = withStrings([q], (c) => taken(dcall(d, D.getCommandValues, c)));
      let j;
      try { j = JSON.parse(json || '{}'); } catch { return {}; }
      // Its sizes are pixels at the view's zoom (the cells are laid out on them, and the tiles): as twips.
      const per = ((d.zooms && d.zooms.get(view)) || TILE * 15) / TILE;
      for (const k of ['rows', 'columns']) if (Array.isArray(j[k])) for (const e of j[k]) e.size = Math.round(Number(e.size) * per);
      return j;
    },
    input(doc, view, list) {
      const d = docOf(doc);
      on(d, view);
      for (const e of list) {
        if (e.kind === 'key') dcall(d, D.postKeyEvent, e.type === 'up' ? 1 : 0, e.charCode | 0, e.keyCode | 0);
        else if (e.kind === 'mouse') dcall(d, D.postMouseEvent, { down: 0, up: 1, move: 2 }[e.type], Math.round(e.x), Math.round(e.y), e.count | 0, e.buttons | 0, e.modifier | 0);
        else if (e.kind === 'command') withStrings([e.command, e.args ? JSON.stringify(e.args) : null], (c, a) => dcall(d, D.postUnoCommand, c, a, 0));
        else if (e.kind === 'text') withStrings([e.text], (s) => { dcall(d, D.postWindowExtTextInputEvent, 0, 0, s); dcall(d, D.postWindowExtTextInputEvent, 0, 2, s); });
        else if (e.kind === 'part') dcall(d, D.setPart, e.part | 0);
        // What the page has in sight (a spreadsheet grows as it is scrolled, and keeps its cursor in it).
        else if (e.kind === 'area') dcall(d, D.setClientVisibleArea, Math.round(e.x), Math.round(e.y), Math.max(1, Math.round(e.w)), Math.max(1, Math.round(e.h)));
      }
      return true;
    },
    selection(doc, view) {
      const d = docOf(doc);
      on(d, view);
      const used = _malloc(4);
      try {
        u32()[used >> 2] = 0;
        const p = withStrings(['text/plain;charset=utf-8'], (m) => dcall(d, D.getTextSelection, m, used));
        const s = text(p);
        if (p) _free(p);
        const u = u32()[used >> 2];
        if (u) _free(u);
        return s;
      } finally { _free(used); }
    },
    // Saved where it was opened from, taking it over (LibreOffice then counts its changes from there): the path,
    // for the engine's worker to read.
    save(doc, format) {
      const d = docOf(doc);
      const ok = withStrings(['file://' + d.path, format, 'TakeOwnership'], (u, f, o) => dcall(d, D.saveAs, u, f, o));
      if (!ok) {
        const why = lastError();
        throw new Refusal('LibreOffice could not save the document' + (why ? ': ' + why : '.'));
      }
      d.modified = false;
      return d.path;
    },
    // The path, for the engine's worker to remove.
    close(doc) {
      const d = docs.get(doc);
      if (!d) return null;
      docs.delete(doc);
      dcall(d, D.destroy);
      return d.path;
    },
  };

  port.on('message', (m) => {
    try {
      const value = ops[m.op](...(m.args || []));
      port.postMessage({ id: m.id, ok: true, value }, value instanceof Uint8Array ? [value.buffer] : value && value.rgba instanceof Uint8Array ? [value.rgba.buffer] : []);
    } catch (e) {
      // Where it went wrong, when it is not one of the engine's own refusals.
      if (e && e.stack && !(e instanceof Refusal)) say(m.op + ': ' + e.stack);
      port.postMessage({ id: m.id, ok: false, error: (e && e.message) || String(e) });
    }
  });
  port.postMessage({ ready: true });
}
})();
`;

/** The engine's worker, eval'd: workerData { dir, threadFile, fonts }. */
export const WORKER = String.raw`
(function () {
'use strict';
const { workerData, parentPort, MessageChannel } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const { dir, threadFile, fonts = [] } = workerData;
const USER_SETTINGS = '<?xml version="1.0" encoding="UTF-8"?>\n<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n'
  + ['ShowBoundaries', 'TextBoundaries', 'SectionBoundaries', 'TableBoundaries']
    .map((k) => '<item oor:path="/org.openoffice.Office.Writer/Content/Display"><prop oor:name="' + k + '" oor:op="fuse"><value>false</value></prop></item>\n').join('')
  + '</oor:items>\n';
const log = (m) => parentPort.postMessage({ log: String(m) });
globalThis.__kuraaLog = log;

let started;
const up = new Promise((resolve, reject) => { started = { resolve, reject }; });
globalThis.Module = {
  noInitialRun: true,
  locateFile: (p) => join(dir, p),
  mainScriptUrlOrBlob: threadFile,
  print: (t) => log(t),
  printErr: (t) => { t = String(t); if (process.env.KURAA_OFFICE_LOG || !/^(warn|info):|unsupported syscall/.test(t)) log(t); },
  // LibreOffice's own logging (SAL_LOG, in a build with it), when asked for: the module's environment is not the
  // process's.
  preRun: [() => { if (process.env.SAL_LOG) globalThis.ENV.SAL_LOG = process.env.SAL_LOG; }],
  onRuntimeInitialized: () => started.resolve(),
  onAbort: (why) => { parentPort.postMessage({ fatal: 'LibreOffice stopped: ' + why }); started.reject(new Error('LibreOffice stopped: ' + why)); },
};
require(threadFile);
const M = globalThis.Module;

// LibreOfficeKit's thread, by its port.
let lok = null;
let nextCall = 1;
const calls = new Map();
function ask(op, ...args) {
  return new Promise((resolve, reject) => {
    const id = nextCall++;
    calls.set(id, { resolve, reject });
    lok.postMessage({ id, op, args });
  });
}
function startKit() {
  const { port1, port2 } = new MessageChannel();
  lok = port1;
  const ready = new Promise((resolve) => {
    port1.on('message', (m) => {
      if (m.ready) return resolve();
      if (m.log !== undefined) return log(m.log);
      if (m.event) return parentPort.postMessage({ event: m.event });
      const c = calls.get(m.id);
      if (!c) return;
      calls.delete(m.id);
      if (m.ok) c.resolve(m.value); else c.reject(new Error(m.error));
    });
  });
  globalThis.__kuraaTakeNext = port2;
  M.callMain([]);
  return ready;
}

let nextDoc = 1;
const ops = {
  async init() {
    await up;
    M.FS.mkdirTree('/tmp/kuraa');
    // A text document's page as it prints, as Word shows it: none of Writer's boundaries, which it draws by default as
    // aids to editing (grey lines around a table without borders, marks at the text's corners). Set before it starts,
    // in its user profile (bootstraprc: UserInstallation is /instdir), so every view has them so from the first.
    M.FS.mkdirTree('/instdir/user');
    M.FS.writeFile('/instdir/user/registrymodifications.xcu', USER_SETTINGS);
    // Fonts beside those LibreOffice brings (fonts.ts), where its fontconfig looks (/usr/share/fonts, empty in the
    // build), before it starts: it reads which fonts there are once, when it first lays out text.
    M.FS.mkdirTree('/usr/share/fonts/kuraa');
    let n = 0;
    for (const f of fonts) {
      try { M.FS.writeFile('/usr/share/fonts/kuraa/' + n++ + '-' + String(f).replace(/^.*[\\/]/, ''), readFileSync(f)); }
      catch (e) { log('kuraa: could not give LibreOffice the font ' + f + ': ' + ((e && e.message) || e)); }
    }
    await startKit();
    return ask('init');
  },
  async load(name, bytes) {
    const id = nextDoc++;
    const folder = '/tmp/kuraa/' + id;
    M.FS.mkdirTree(folder);
    const path = folder + '/' + (String(name).replace(/[^A-Za-z0-9._-]/g, '_') || 'document');
    M.FS.writeFile(path, bytes);
    try {
      return await ask('load', id, path, name);
    } catch (e) {
      try { M.FS.unlink(path); } catch {}
      throw e;
    }
  },
  async save(doc, format) {
    const path = await ask('save', doc, format);
    // A copy of its own, to hand over.
    return new Uint8Array(M.FS.readFile(path));
  },
  async close(doc) {
    const path = await ask('close', doc);
    if (path) try { M.FS.unlink(path); } catch {}
    return true;
  },
};

// One request at a time, in order.
let chain = Promise.resolve();
parentPort.on('message', (m) => {
  chain = chain.then(async () => {
    try {
      const value = await (ops[m.op] ? ops[m.op](...(m.args || [])) : ask(m.op, ...(m.args || [])));
      parentPort.postMessage({ id: m.id, ok: true, value }, value instanceof Uint8Array ? [value.buffer] : value && value.rgba instanceof Uint8Array ? [value.rgba.buffer] : []);
    } catch (e) {
      parentPort.postMessage({ id: m.id, ok: false, error: (e && e.message) || String(e) });
    }
  });
});
})();
`;
