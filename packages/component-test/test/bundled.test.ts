// What a bundled dependency carries is not the component's (0426, step 0's checks corrected): a page half built as one
// module carries its libraries (blocks-mermaid carries Mermaid, and Mermaid lodash, elkjs and cytoscape), whose guarded
// CommonJS and AMD calls are not imports and whose own objects' `class` keys are not classes Vue draws. Built folders
// written as a bundler leaves them, each checked as checkComponent checks one: its imports (importProblems) and the
// classes its page half draws (classProblems).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classProblems, drawnClasses, importProblems, importsOf } from '../src/index.js';

/** What a bundled library leaves in a module, from Mermaid's bundle: none of it an import, nor a class Vue draws. */
const LIBRARY = `
var util = typeof require === "function" ? (function () { try { return require("util"); } catch (e) {} })() : null;
var Worker = typeof window === "undefined" ? require("web-worker") : window.Worker;
function fallback() { return require("./elk-worker.min.js"); }
(function (root, factory) {
  if (typeof define === "function" && define.amd) define(["layout-base"], factory);
  else root.coseBase = factory(root.layoutBase);
})({}, function () { return {}; });
var actor = { class: "actor", x: 0 };
var task = { "class": \`task \${actor.x}\` };
`;

let dir: string;
/** A built component's folder: its package.json and its files. */
function folder(name: string, files: { [path: string]: string }): string {
  const at = join(dir, name);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(at, path, '..'), { recursive: true });
    writeFileSync(join(at, path), text);
  }
  return at;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-bundled-'));
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('imports read as the page and the host load them (0426)', () => {
  it('reads a module’s ES imports, static and dynamic by a literal string, and in a host half its requires by name', () => {
    const text = `import { a } from "vue";\nexport * from "@kuraa-writer/feature-kit/client";\nconst b = await import("./chunk.js");\nconst c = await import(name);\nconsole.log(import.meta.url);\n${LIBRARY}\nvar d = __require("left-pad");`;
    expect(importsOf(text)).toEqual(['vue', '@kuraa-writer/feature-kit/client', './chunk.js']);
    expect(importsOf(text, { require: true })).toEqual(['vue', '@kuraa-writer/feature-kit/client', './chunk.js', 'util', 'web-worker', './elk-worker.min.js', 'left-pad']);
  });

  it('passes a page half whose bundled library has guarded requires and an AMD wrapper', () => {
    const at = folder('page-library', { 'dist/client.js': `import { defineBlockRenderer } from "@kuraa-writer/format-kit";\n${LIBRARY}\nexport default defineBlockRenderer({});` });
    expect(importProblems(at, { page: './dist/client.js' }, { peerDependencies: { '@kuraa-writer/format-kit': '^3.0.0' } })).toEqual([]);
  });

  it('still refuses a page half’s real import of what the page does not share, static or dynamic', () => {
    const at = folder('page-import', { 'dist/client.js': `import pad from "left-pad";\nconst m = await import("mermaid");\n${LIBRARY}\nexport default pad;` });
    expect(importProblems(at, { page: './dist/client.js' }, {})).toEqual([
      expect.stringMatching(/its page half \(dist\/client\.js\) imports left-pad, which the page does not share: bundle it/),
      expect.stringMatching(/its page half \(dist\/client\.js\) imports mermaid, which the page does not share: bundle it/),
    ]);
  });

  it('refuses a host half’s require of a name neither shared nor among its dependencies, as Node would resolve it', () => {
    const host = `import { createRequire } from "node:module";\nvar __require = createRequire(import.meta.url);\nvar pad = __require("left-pad");\nvar util = __require("util");\nexport default {};`;
    const at = folder('host-require', { 'dist/host.js': host });
    expect(importProblems(at, { host: './dist/host.js' }, {})).toEqual([expect.stringMatching(/its host half \(dist\/host\.js\) imports left-pad, neither shared nor among its "dependencies"/)]);
    expect(importProblems(at, { host: './dist/host.js' }, { dependencies: { 'left-pad': '1.3.0' } })).toEqual([]);
  });

  it('takes a host half’s require of one of its optional dependencies, as a bundled library asks for one where it is there', () => {
    // pdf.js in Node: `createRequire(import.meta.url)("@napi-rs/canvas")`, in a try where it is not there (format-pdf, 0426 step 6).
    const host = `import { createRequire } from "node:module";\nvar __require = createRequire(import.meta.url);\nvar canvas = __require("@napi-rs/canvas");\nexport default {};`;
    const at = folder('host-optional', { 'dist/host.js': host });
    expect(importProblems(at, { host: './dist/host.js' }, { optionalDependencies: { '@napi-rs/canvas': '^1.0.13' } })).toEqual([]);
  });
});

describe('classes read from Vue’s compiled templates alone (0426)', () => {
  it('reads no class from what a bundled library makes, and those Vue’s functions are given', () => {
    const text = `import { createElementBlock as _createElementBlock, createElementVNode, normalizeClass, openBlock } from "vue";
${LIBRARY}
const _hoisted_1 = { class: "acme-x-one" };
function render(_ctx) {
  return openBlock(), _createElementBlock("div", { class: normalizeClass(["acme-x-two", { "acme-x-on": _ctx.on }]) }, [createElementVNode("span", _hoisted_1)]);
}`;
    expect(drawnClasses(text).map((c) => c.name)).toEqual(['acme-x-two', 'acme-x-on', 'acme-x-one']);
    // A module that does not import Vue draws nothing this reads.
    expect(drawnClasses(LIBRARY)).toEqual([]);
  });

  it('passes a page half whose bundled library has its own `class` keys, and refuses a class Vue draws that is not its own', async () => {
    const page = (cls: string) => `import { createElementVNode } from "vue";\n${LIBRARY}\nexport const draw = () => createElementVNode("div", { class: "${cls}" });\nexport default draw;`;
    const own = folder('classes-own', { 'dist/client.js': page('acme-x-panel') });
    expect(await classProblems(own, { id: 'acme.x', page: './dist/client.js' })).toEqual([]);
    const other = folder('classes-other', { 'dist/client.js': page('panel') });
    expect(await classProblems(other, { id: 'acme.x', page: './dist/client.js' })).toEqual([expect.stringMatching(/draws the class "panel", which does not start with "acme-x-"/)]);
  });

  it('reads the styles of a page half whose bundled library asks the page’s document for something as it loads', async () => {
    const at = folder('classes-document', {
      'dist/client.js': `import { definePage } from "@kuraa-writer/feature-kit/client";\nvar element = document.createElement("i");\nexport default definePage("acme.x", () => ({ styles: ".acme-x-panel { color: red } .panel { color: blue }" }));`,
    });
    expect(await classProblems(at, { id: 'acme.x', page: './dist/client.js' })).toEqual([expect.stringMatching(/selector "\.panel" names none of its own classes/)]);
  });
});
