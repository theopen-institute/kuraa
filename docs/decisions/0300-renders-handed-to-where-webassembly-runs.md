# 0300 · Renders handed to where WebAssembly runs

How [0221](0221-a-host-on-phones.md)'s step 5 is done: rendering and importing on an iPhone, whose host runs no
WebAssembly. Interprets step 5 and [0196](0196-components-from-elsewhere.md)'s renderers that run in either place;
[0107](0107-rendering-without-podman.md) and [0113](0113-typst-sealed-in-webassembly.md) stand on computers and servers.

**Status: steps 1 and 2 built.** The owner (2026-12-03) asked for exports and renders on the phone, and chose a sealed render
page of the app's own rather than loosening the page's policy, and the app carrying pandoc, Typst and its fonts.

## What the phone showed

On the owner's iPhone the host (Bare, V8 without a JIT, as iOS allows an app) has no `WebAssembly` at all, though
its JavaScript is quick enough (a fixed loop: 150 ms; a Mac's V8 takes 92 with its JIT, 409 without). So
pandoc.wasm and Typst cannot run in the host there. The app's web view (WebKit) runs WebAssembly, and fast.

## Jobs: files in, files out

A render's two programs are run as **jobs**: a program's name, its arguments and the files it may read (`work/…`,
`out/…`, seen by it as `/work` and `/out`), answered by its exit status, what it printed and the files it made or
changed. The run contract carries this (`RendererContext.webAssembly`, `WebAssemblyJobs`, `ProgramJob`, `ProgramRun`:
run API 2.3). Where the host gives a renderer `webAssembly`, `render-pandoc` hands its pandoc and Typst steps there
(`programs.ts`): it reads what it put in the render's scratch folder into a job, waits for it within the render's time
limit (and tells the runner to stop it when the limit passes or the render is stopped), and writes back what the job
wrote, refused anywhere but `work/` and `out/`. Everything else of a render (what is copied in, links, layout, Word's
comments, the log) is the same code either way.

What runs a job is `jobs.ts`, with nothing of Node's: pandoc.wasm under WASI by `browser_wasi_shim`, its folders made
of the job's files in memory and nothing else (no environment, no network, empty input), and Typst by typst.ts, given
the job's files and its fonts through the same access model as in the host, and no package. The shim's files grow by
doubling (its own copied the whole file at every write: a book written 8 KB at a time).

Without `webAssembly`, as on every computer and server, the programs run in the host as before: pandoc under
`node:wasi` in a worker thread, Typst sealed in a `node:vm` context. 0221 had foreseen one way for both; it is two,
because the host's way seals Typst more tightly than a worker of the page needs to (no code from strings, nothing of
Node's), and works today. Both are tested by running the render and import tests both ways (`render.test.ts`,
`comments.test.ts`: *here* and *there*, the latter with `jobs.ts` in the test's process).

## The render page

`render.html`, a third page of the web build beside the app's and signing in's, which the app opens hidden with the
hub's access code after the `#`. Its policy is its own (the app's page's is unchanged, still `worker-src 'none'` and no
WebAssembly): scripts of its own and WebAssembly compiled, workers of its own, and nothing to connect to but its host;
no style, image, font or frame. The hub sends the same policy as a header with the page and with its worker, which takes
its policy from its own response rather than from the page.

It connects to the hub (`/hub/render-page`, a WebSocket), gives the access code and the programs it has, and is handed
jobs: each one binary message, the job's files after a short head (`wire.ts`), answered the same way. Each job runs in a
worker of its own, ended when the hub gives the job up (its time limit, the render stopped) or the page loses the hub.
pandoc.wasm, typst.ts and its fonts it fetches from the hub (`/hub/render-tools/…`, no access code: they are the
programs as published), compiling each once, when first needed. Typst's glue is served as a module sealed as in the
host (`sealGlue`): the page's policy lets nothing make code from strings, and the glue makes none.

On the hub (`renderPage`), `RenderPage` is every workspace's `webAssembly`: one page at a time, a page that connects
taking over from the one before (whose jobs fail); a job that comes while no page is there waits a while for one (the
app opening it again), then fails, saying the render page is not open.

A device whose place for WebAssembly lacks a program says so ("…needs Typst, which this device does not have"),
offering no download: an iPhone app may not fetch code to run (0291).

## The steps

1. **Jobs** (built): the contract, `jobs.ts`, `programs.ts`, the tests both ways.
2. **The render page** (built): `render.html` and its worker, the hub's `renderPage` (`RenderPage`, the programs
   served), tested with a page made up for the test and with the page itself in Chromium and WebKit
   (`render-page.spec.ts`).
3. **The app carries the programs:** pandoc.wasm, typst.ts and its fonts (about 100 MB, 35 MB compressed) in the iOS
   app, the render page opened by the app at start, and the host saying they are there (Settings › Components).

LibreOffice (Word documents with tracked changes, presentations) is not in these steps.
