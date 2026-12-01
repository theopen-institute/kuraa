// LibreOffice in a worker thread of the host (decision 0200): its WebAssembly build (build/build-libreoffice.mjs)
// loaded from the folder it was fetched to, LibreOfficeKit started, and documents opened, painted, given input and
// saved as the host asks, one request at a time. A script of its own (no file to find in a bundle): CommonJS, as
// eval'd workers are, the host's messages in and answers, callbacks and log lines out.
//
// The glue (soffice.js) is run in this thread's own context, so that its `Module` is the one given here; its
// threads (Emscripten's pthreads) are workers of their own, which load soffice.js themselves. LibreOfficeKit is
// called from this thread, as a client calls it on any other platform: LibreOffice's own main loop runs on a
// thread of its own, and each call takes its lock. Its callbacks come from that thread, so the callback registered
// is the one compiled in (patch 03), which queues each in the module's memory and counts it; this thread waits on
// the count (Atomics.waitAsync) and takes them in order.
export const WORKER = String.raw`
const { workerData, parentPort } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createRequire } = require('node:module');
const vm = require('node:vm');

const dir = workerData.dir;
const glue = join(dir, 'soffice.js');
const TILE = workerData.tilePx;
const KINDS = ['text', 'spreadsheet', 'presentation', 'drawing'];
const log = (m) => parentPort.postMessage({ log: String(m) });

let started;
const up = new Promise((resolve, reject) => { started = { resolve, reject }; });
globalThis.Module = {
  noInitialRun: true,
  locateFile: (p) => join(dir, p),
  mainScriptUrlOrBlob: glue,
  print: (t) => log(t),
  printErr: (t) => { t = String(t); if (!/^(warn|info):|unsupported syscall/.test(t)) log(t); },
  onRuntimeInitialized: () => started.resolve(),
  onAbort: (why) => { parentPort.postMessage({ fatal: 'LibreOffice stopped: ' + why }); started.reject(new Error('LibreOffice stopped: ' + why)); },
};
// What the glue looks for in Node, which a script run in this context does not otherwise have.
globalThis.require = createRequire(glue);
globalThis.__filename = glue;
globalThis.__dirname = dir;
// This thread is the module's main one, which LibreOffice's threads hand their file system calls to. Under Node it
// is let block outright (Atomics.wait) while it waits for one of LibreOffice's locks, and would then never hand
// them back: the two would wait for each other. Said not to block, it waits as a browser's main thread does, in
// short turns, doing what is handed to it between them.
let source = readFileSync(glue, 'utf8');
const canBlock = /(__emscripten_thread_init\(\s*[A-Za-z_$][\w$]*\s*,\s*(?:\/\*is_main=\*\/)?\s*!ENVIRONMENT_IS_WORKER\s*,\s*(?:\/\*is_runtime=\*\/)?\s*1\s*,\s*(?:\/\*can_block=\*\/)?\s*)!ENVIRONMENT_IS_WEB/;
if (canBlock.test(source)) source = source.replace(canBlock, '$1false');
else log('kuraa: could not find where the glue says the main thread may block; LibreOffice may hang');
vm.runInThisContext(source, { filename: glue });
const M = globalThis.Module;

// LibreOfficeKit's function tables (LibreOfficeKit.h): each entry's place, nSize first.
const K = { getError: 3, documentLoadWithOptions: 4, freeError: 5, setOption: 14 };
const D = { destroy: 1, saveAs: 2, getDocumentType: 3, getParts: 4, getPart: 6, setPart: 7, paintTile: 10, getTileMode: 11,
  getDocumentSize: 12, initializeForRendering: 13, registerCallback: 14, postKeyEvent: 15, postMouseEvent: 16, postUnoCommand: 17,
  getTextSelection: 19, createView: 26, destroyView: 27, setView: 28, getView: 29, postWindowExtTextInputEvent: 41 };

const u32 = () => M.HEAPU32;
const i32 = () => M.HEAP32;
// A function of a table, by its pointer (dynCall: the module's table, whatever its signature here).
const fn = (cls, slot) => { const ptr = u32()[(cls >> 2) + slot]; return (...a) => M.dynCall('i', ptr, a); };
const cstr = (s) => { const b = Buffer.from(String(s) + '\0', 'utf8'); const p = M._malloc(b.length); M.HEAPU8.set(b, p); return p; };
const text = (p) => (p ? M.UTF8ToString(p) : '');
function withStrings(list, f) {
  const ps = list.map((s) => (s == null ? 0 : cstr(s)));
  try { return f(...ps); } finally { for (const p of ps) if (p) M._free(p); }
}

let kit = 0, kcls = 0;
const kcall = (slot, ...a) => fn(kcls, slot)(kit, ...a);
const docs = new Map();
let nextDoc = 1;
const dcall = (d, slot, ...a) => fn(d.cls, slot)(d.ptr, ...a);
function docOf(id) { const d = docs.get(id); if (!d) throw new Error('That document is not open.'); return d; }
function on(d, view) { dcall(d, D.setView, view); }

// Callbacks: each registration's pData says whose (the document's id, and the view).
let counter = 0;
function drain() {
  for (;;) {
    const p = M._kuraa_lok_take();
    if (!p) return;
    const at = p >> 2;
    const type = i32()[at], tag = i32()[at + 1], payload = text(u32()[at + 2]);
    M._kuraa_lok_free(p);
    const doc = Math.floor(tag / 65536), view = tag % 65536;
    const d = docs.get(doc);
    if (d && type === 8 && payload.startsWith('.uno:ModifiedStatus=')) d.modified = payload.endsWith('=true');
    parentPort.postMessage({ event: { doc, view, type, payload } });
  }
}
function waitForCallbacks() {
  drain();
  const seen = Atomics.load(i32(), counter >> 2);
  const w = Atomics.waitAsync(i32(), counter >> 2, seen);
  if (w.async) w.value.then(waitForCallbacks); else setImmediate(waitForCallbacks);
}

function register(d, view) {
  on(d, view);
  dcall(d, D.registerCallback, M._kuraa_lok_callback_ptr(), d.id * 65536 + view);
}

function info(d, view) {
  on(d, view);
  const kind = KINDS[dcall(d, D.getDocumentType)] || 'other';
  const parts = dcall(d, D.getParts), part = dcall(d, D.getPart);
  const p = M._malloc(8);
  try {
    i32()[p >> 2] = 0; i32()[(p >> 2) + 1] = 0;
    dcall(d, D.getDocumentSize, p, p + 4);
    return { kind, parts, part, width: i32()[p >> 2], height: i32()[(p >> 2) + 1], modified: d.modified };
  } finally { M._free(p); }
}

const ops = {
  async init() {
    await up;
    M.FS.mkdirTree('/tmp/kuraa');
    kit = withStrings(['/instdir/program'], (p) => M._libreofficekit_hook_2(p, 0));
    if (!kit) throw new Error('LibreOffice did not start (LibreOfficeKit gave nothing).');
    kcls = u32()[kit >> 2];
    counter = M._kuraa_lok_counter();
    waitForCallbacks();
    return true;
  },
  load(name, bytes) {
    const id = nextDoc++;
    const folder = '/tmp/kuraa/' + id;
    M.FS.mkdirTree(folder);
    const path = folder + '/' + (String(name).replace(/[^A-Za-z0-9._-]/g, '_') || 'document');
    M.FS.writeFile(path, bytes);
    const ptr = withStrings(['file://' + path, 'Language=en-US'], (u, o) => kcall(K.documentLoadWithOptions, u, o));
    if (!ptr) {
      const e = kcall(K.getError);
      const why = text(e);
      if (e) kcall(K.freeError, e);
      try { M.FS.unlink(path); } catch {}
      throw new Error('LibreOffice could not open ' + name + (why ? ': ' + why : '.'));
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
    register(d, view);
    return view;
  },
  destroyView(doc, view) {
    const d = docOf(doc);
    dcall(d, D.destroyView, view);
    return true;
  },
  info(doc, view) { return info(docOf(doc), view); },
  tile(doc, view, t) {
    const d = docOf(doc);
    on(d, view);
    if (t.part !== dcall(d, D.getPart)) dcall(d, D.setPart, t.part);
    const n = TILE * TILE * 4;
    const buf = M._malloc(n);
    try {
      dcall(d, D.paintTile, buf, TILE, TILE, t.col * t.tileTwips, t.row * t.tileTwips, t.tileTwips, t.tileTwips);
      const px = M.HEAPU8.slice(buf, buf + n);
      if (d.bgra) for (let i = 0; i < n; i += 4) { const b = px[i]; px[i] = px[i + 2]; px[i + 2] = b; }
      return px;
    } finally { M._free(buf); }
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
    }
    return true;
  },
  selection(doc, view) {
    const d = docOf(doc);
    on(d, view);
    const used = M._malloc(4);
    try {
      u32()[used >> 2] = 0;
      const p = withStrings(['text/plain;charset=utf-8'], (m) => dcall(d, D.getTextSelection, m, used));
      const s = text(p);
      if (p) M._free(p);
      const u = u32()[used >> 2];
      if (u) M._free(u);
      return s;
    } finally { M._free(used); }
  },
  save(doc, format) {
    const d = docOf(doc);
    // Saved where it was opened from, taking it over: LibreOffice then counts its changes from here.
    const ok = withStrings(['file://' + d.path, format, 'TakeOwnership'], (u, f, o) => dcall(d, D.saveAs, u, f, o));
    if (!ok) {
      const e = kcall(K.getError);
      const why = text(e);
      if (e) kcall(K.freeError, e);
      throw new Error('LibreOffice could not save the document' + (why ? ': ' + why : '.'));
    }
    d.modified = false;
    // A copy of its own, to hand over.
    return new Uint8Array(M.FS.readFile(d.path));
  },
  close(doc) {
    const d = docs.get(doc);
    if (!d) return true;
    docs.delete(doc);
    dcall(d, D.destroy);
    try { M.FS.unlink(d.path); } catch {}
    return true;
  },
};

// One request at a time, in order.
let chain = Promise.resolve();
parentPort.on('message', (m) => {
  chain = chain.then(async () => {
    try {
      const value = await ops[m.op](...(m.args || []));
      const transfer = value instanceof Uint8Array ? [value.buffer] : [];
      parentPort.postMessage({ id: m.id, ok: true, value }, transfer);
    } catch (e) {
      parentPort.postMessage({ id: m.id, ok: false, error: (e && e.message) || String(e) });
    }
  });
});
`;
