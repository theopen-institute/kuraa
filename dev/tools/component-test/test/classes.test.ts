// A component's class names kept apart (0426 §3, Q4): what checkComponent says of the classes a page half draws and of
// the selectors of its styles. Two components built by the template's build: one whose every class is its own
// (acme-styled), one drawing and styling classes anyone might (acme-unprefixed).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkComponent, classPrefixes, drawnClasses, stylesProblems } from '../src/index.js';

const TEMPLATE = join(import.meta.dirname, '../../../tools/component-template/build.mjs');
const FIXTURES = join(import.meta.dirname, 'fixtures');
let out: string;

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'kuraa-classes-'));
  const { buildComponent } = (await import(pathToFileURL(TEMPLATE).href)) as { buildComponent: (root: string, o: { outDir: string }) => Promise<void> };
  for (const name of ['acme-styled', 'acme-unprefixed']) {
    await buildComponent(join(FIXTURES, name), { outDir: join(out, name, 'dist') });
    cpSync(join(FIXTURES, name, 'package.json'), join(out, name, 'package.json'));
  }
}, 120_000);

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

describe('class names, each a component’s own (0426 §3)', () => {
  it('passes a component whose every class starts with its id, and whose every selector names one', async () => {
    expect(await checkComponent(join(out, 'acme-styled'), { sources: false })).toEqual([]);
  });

  it('says each class drawn that is not its own, and each selector that would style what others draw', async () => {
    const problems = await checkComponent(join(out, 'acme-unprefixed'), { sources: false });
    expect(problems).toEqual([
      expect.stringMatching(/draws the class "panel", which does not start with "acme-unprefixed-"/),
      expect.stringMatching(/draws the class "row-…", which does not start with "acme-unprefixed-"/),
      expect.stringMatching(/selector "button" names none of its own classes/),
      expect.stringMatching(/selector "\.panel" names none of its own classes/),
      expect.stringMatching(/selector "\.ProseMirror p" names none of its own classes/),
      expect.stringMatching(/selector "div:not\(\.acme-unprefixed-body\)" names none of its own classes/),
    ]);
  });

  it('reads a component’s prefixes from its id and its features’, a dot made a dash', () => {
    expect(classPrefixes({ id: 'acme.wordcloud', brings: { features: ['acme.wordcloud', 'acme.cloud'] } })).toEqual(['acme-wordcloud-', 'acme-cloud-']);
    expect(classPrefixes({ id: 'sidebar' })).toEqual(['sidebar-']);
  });

  it('reads the classes of Vue’s compiled templates, a name made as it runs by its start alone', () => {
    const text = `
      import { createElementVNode, normalizeClass } from "vue";
      const _hoisted_1 = { class: "a-one a-two" };
      createElementVNode("span", _hoisted_1);
      createElementVNode("span", { class: normalizeClass(["a-three", { "a-four": on, [\`a-five\`]: true }, x ? "a-six" : "seven"]) });
      createElementVNode("span", { class: normalizeClass(\`a-row a-\${kind} \${kind}-tail\`) });
      const data = { klass: "not-read", class: "nor-this" };`;
    expect(drawnClasses(text)).toEqual([
      { name: 'a-one', partial: false }, { name: 'a-two', partial: false },
      { name: 'a-three', partial: false }, { name: 'a-four', partial: false }, { name: 'a-five', partial: false }, { name: 'a-six', partial: false }, { name: 'seven', partial: false },
      { name: 'a-row', partial: false }, { name: 'a-', partial: true },
    ]);
  });

  it('reads every selector of the styles, keyframes’ steps not among them', () => {
    expect(stylesProblems('@keyframes a-in { from { opacity: 0 } } @media (hover: none) { .a-x, .a-x > li { color: red } }', ['a-'])).toEqual([]);
    expect(stylesProblems('.a-x:has(.b), :is(.a-x) span {}', ['a-'])).toEqual([expect.stringMatching(/":is\(\.a-x\) span" names none/)]);
    // A highlight of its own name counts as its own (0790); another's does not.
    expect(stylesProblems('::highlight(a-word) { background: yellow } ::highlight(b-word) {}', ['a-'])).toEqual([expect.stringMatching(/"::highlight\(b-word\)" names none/)]);
  });

  it('reads a nested rule as under the rule it is nested in (CSS nesting: pdf.js’s viewer stylesheet), not alone', () => {
    expect(stylesProblems('.a-x { color: red; :is(span, br) { color: blue } > p { margin: 0 } @media (hover: none) { li { color: green } } }', ['a-'])).toEqual([]);
    expect(stylesProblems('.b-x { span { color: blue } }', ['a-'])).toEqual([expect.stringMatching(/"\.b-x" names none/)]);
  });
});
