// What a block renderer draws, checked (0196, §8): data, whoever wrote the renderer. The core's (0331: in format-kit,
// the format contract, before format 3.0, which every format then installed with htmlparser2 and postcss). Before a drawing is shown in the
// editor, and again on the host before it is kept for renders, it is read as XML and written out again from what was
// read, so that what is shown is what was checked. It must be one SVG with:
//
// - only drawing's elements (no script, no foreignObject and its HTML, nothing that loads or plays);
// - no handlers (`on…`), and nothing fetched: references only within it (`#…`), images only as data;
// - styles only for itself: each rule's selector begins with its root's id (`#id .node`), none reaching its siblings
//   (`~`, `+`), no at-rule but @keyframes, nothing imported;
// - ids its own: each begins with its root's, the others renamed (and what refers to them), so that two drawings in a
//   page or an export never take each other's, nor the page's.
//
// A drawing that breaks one of these is refused, saying which, rather than mended: a renderer that makes one is fixed.
import { parseDocument } from 'htmlparser2';
import type { ChildNode, Element } from 'domhandler';
import postcss, { type Declaration, type Root } from 'postcss';

/** The most a drawing may be. */
export const MAX_DRAWING = 2 * 1024 * 1024;
const MAX_ELEMENTS = 50_000;
const MAX_DEPTH = 200;

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** The elements a drawing may have: SVG's for shapes, text, paint, clipping and filters. */
const ELEMENTS = new Set([
  'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'title', 'desc', 'metadata', 'style',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath',
  'marker', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask', 'image',
  'filter', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix', 'feDiffuseLighting',
  'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR',
  'feGaussianBlur', 'feImage', 'feMerge', 'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight',
  'feSpecularLighting', 'feSpotLight', 'feTile', 'feTurbulence',
]);

/** An attribute's name as XML writes one. */
const ATTR_NAME = /^[A-Za-z_][-A-Za-z0-9_.]*(?::[A-Za-z_][-A-Za-z0-9_.]*)?$/;
/** Images it may carry: pictures, as data. */
const DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]*$/;

export type CheckedDrawing = { svg: string } | { problem: string };

/** A drawing's id: letters, digits, `-` and `_`, beginning with a letter. */
const DRAWING_ID = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;

/**
 * A drawing checked: written out again, its root's id `id`, or why it is refused. `id` is the one the renderer was
 * given (BlockRenderOptions.id); null, the root's own (a drawing checked again where it is kept: the host's).
 */
export function checkDrawing(svg: string, id: string | null): CheckedDrawing {
  if (id !== null && !DRAWING_ID.test(id)) return { problem: `"${id}" is not a drawing's id` };
  if (svg.length > MAX_DRAWING) return { problem: `it is larger than ${MAX_DRAWING / 1024 / 1024} MB` };
  try {
    return { svg: write(svg, id) };
  } catch (e) {
    if (e instanceof Refused) return { problem: e.message };
    throw e;
  }
}

class Refused extends Error {}
const refuse = (why: string): never => {
  throw new Refused(why);
};

const isElement = (n: ChildNode): n is Element => n.type === 'tag' || n.type === 'script' || n.type === 'style';

function write(source: string, given: string | null): string {
  const doc = parseDocument(source, { xmlMode: true, recognizeCDATA: true, decodeEntities: true });
  const roots = doc.children.filter((n) => isElement(n) || (n.type === 'text' && (n as { data: string }).data.trim()));
  if (roots.length !== 1 || !isElement(roots[0]!) || localName(roots[0].name) !== 'svg') refuse('it is not one <svg> element');
  const root = roots[0] as Element;
  const id = given ?? root.attribs.id ?? '';
  if (!DRAWING_ID.test(id)) refuse('its root has no id of a drawing');

  // Its ids: its own kept, the others renamed within it.
  const renamed = new Map<string, string>();
  let count = 0;
  const gather = (el: Element, depth: number) => {
    if (++count > MAX_ELEMENTS) refuse(`it has more than ${MAX_ELEMENTS} elements`);
    if (depth > MAX_DEPTH) refuse(`its elements are nested more than ${MAX_DEPTH} deep`);
    const own = el.attribs.id;
    if (el !== root && own !== undefined && own !== id && !own.startsWith(`${id}-`) && !own.startsWith(`${id}_`)) renamed.set(own, `${id}-${own}`.replace(/[^A-Za-z0-9_.:-]/g, '_'));
    for (const c of el.children) if (isElement(c)) gather(c, depth + 1);
  };
  gather(root, 0);
  const idOf = (ref: string) => renamed.get(ref) ?? ref;

  /** A reference within it (`#x`), its target renamed as it was; refused for any other. */
  const internal = (ref: string, what: string): string => {
    const r = ref.trim();
    if (!r.startsWith('#') || /[\s"'()<>\\]/.test(r.slice(1))) refuse(`${what} refers to ${JSON.stringify(r.slice(0, 60))}, outside it`);
    return `#${idOf(r.slice(1))}`;
  };
  /** A value's url(…)s, each within it. */
  const urls = (value: string, what: string): string =>
    value.replace(/url\(\s*(["']?)([^"')]*)\1\s*\)/gi, (_m, _q, ref: string) => `url(${internal(ref, what)})`);
  // The functions that load what a string names, or show another element (image-set("x.png"), src("x"), element(#x)),
  // besides url(): none of them in a drawing.
  const loads = /(?:^|[^\w-])(?:-[a-z]+-)?(?:image-set|image|cross-fade|element|src)\s*\(/i;
  const reaches = (value: string) => /expression\s*\(|javascript:|@import|-moz-binding|behavior\s*:/i.test(value) || loads.test(value) || /url\(/i.test(value.replace(/url\(\s*(["']?)#[^"')\s]*\1\s*\)/gi, ''));
  // CSS reads an escape as the character it names, in a function's name too (`\75rl(…)` is `url(…)`, `u\rl(…)` as
  // well): a value with one is looked at as CSS reads it, and refused where that has a function that loads or shows
  // anything, even one of its own (`url(#…)` escaped would never have its id renamed).
  const unsafe = (value: string) => reaches(value) || (value.includes('\\') && (reaches(cssUnescaped(value)) || /url\s*\(/i.test(cssUnescaped(value))));

  const css = (text: string, where: string, inline: boolean): string => {
    let tree: Root;
    try {
      tree = inline ? postcss.parse(`x{${text}}`) : postcss.parse(text);
    } catch {
      return refuse(`its ${where} is not CSS`);
    }
    tree.walkComments((c) => {
      c.remove();
    });
    tree.walkAtRules((a) => {
      if (!/^(?:-webkit-)?keyframes$/i.test(a.name)) refuse(`its ${where} has @${a.name}, which a drawing may not`);
      a.walkRules((r) => {
        for (const s of r.selectors) if (!/^(?:from|to|\d+(?:\.\d+)?%)$/i.test(s.trim())) refuse(`its ${where} has a keyframe "${s}"`);
      });
    });
    tree.walkRules((r) => {
      if (inline || (r.parent?.type === 'atrule')) return;
      for (const s of r.selectors) {
        const sel = s.trim();
        const rest = sel.slice(id.length + 1);
        const scoped = sel.startsWith(`#${id}`) && (rest === '' || /^[\s.:>[]/.test(rest));
        if (!scoped || /~/.test(rest) || /\+/.test(rest.replace(/\([^)]*\)/g, ''))) refuse(`its ${where} styles "${sel.slice(0, 80)}", outside it (each rule begins #${id})`);
      }
    });
    tree.walkDecls((d: Declaration) => {
      if (unsafe(d.value) || unsafe(d.prop)) refuse(`its ${where} has "${d.prop}: ${d.value.slice(0, 60)}", which reaches outside it`);
      d.value = urls(d.value, `its ${where}`);
    });
    if (inline) {
      const rule = tree.first;
      return rule && rule.type === 'rule' ? rule.nodes.map((n) => n.toString()).join('; ') : '';
    }
    return tree.toString();
  };

  const element = (el: Element, top: boolean): string => {
    const name = el.name;
    if (!ELEMENTS.has(localName(name)) || (name.includes(':') && !name.startsWith('svg:'))) refuse(`it has <${name}>, which a drawing may not`);
    const attrs: string[] = [];
    for (const [k, raw] of Object.entries(el.attribs)) {
      if (!ATTR_NAME.test(k)) refuse(`it has an attribute ${JSON.stringify(k.slice(0, 40))}`);
      const lower = k.toLowerCase();
      if (lower.startsWith('on')) refuse(`it has a handler (${k}), which a drawing may not`);
      if (lower === 'xmlns' || lower.startsWith('xmlns:')) continue;
      if (lower === 'xml:base' || lower === 'src' || lower === 'action' || lower === 'formaction') refuse(`it has ${k}, which a drawing may not`);
      let v = raw;
      if (lower === 'id') v = top ? id : idOf(raw);
      else if (lower === 'href' || lower === 'xlink:href') {
        if (localName(name) === 'image' || localName(name) === 'feImage') {
          if (!DATA_IMAGE.test(raw)) v = internal(raw, `<${name}>`);
        } else v = internal(raw, `<${name}>`);
      } else if (lower === 'style') v = css(raw, 'style', true);
      else {
        if (unsafe(raw)) refuse(`its ${k} reaches outside it`);
        v = urls(raw, k);
      }
      attrs.push(` ${k}="${escapeAttr(v)}"`);
    }
    if (top) {
      if (!('id' in el.attribs)) attrs.unshift(` id="${escapeAttr(id)}"`);
      attrs.unshift(` xmlns="${SVG_NS}"`, ` xmlns:xlink="${XLINK_NS}"`);
    }
    let inner = '';
    if (localName(name) === 'style') {
      const text = el.children.map((c) => (c.type === 'text' || c.type === 'cdata' ? textOf(c) : '')).join('');
      inner = escapeText(css(text, 'stylesheet', false));
    } else {
      for (const c of el.children) {
        if (isElement(c)) inner += element(c, false);
        else if (c.type === 'text') inner += escapeText((c as { data: string }).data);
        else if (c.type === 'cdata') inner += escapeText(textOf(c));
        // Comments, processing instructions and doctypes: left out.
      }
    }
    return `<${name}${attrs.join('')}>${inner}</${name}>`;
  };

  return element(root, true);
}

/** CSS's text with its escapes read: `\75 ` (hex, and the white space ending it) and `\r` (any other character). */
function cssUnescaped(text: string): string {
  return text.replace(/\\(?:([0-9a-fA-F]{1,6})[ \t\n\r\f]?|([^\n\r\f0-9a-fA-F]))/g, (_m, hex: string | undefined, char: string | undefined) => {
    if (char !== undefined) return char;
    const code = Number.parseInt(hex!, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code);
  });
}

function localName(name: string): string {
  return name.startsWith('svg:') ? name.slice(4) : name;
}

function textOf(n: ChildNode): string {
  if (n.type === 'text') return (n as { data: string }).data;
  if ('children' in n) return (n.children as ChildNode[]).map(textOf).join('');
  return '';
}

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;');
