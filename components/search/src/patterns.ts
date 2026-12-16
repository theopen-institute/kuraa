// Regular expressions in a search (0593): a pattern between slashes, `/sea(s|side)\b/`, typed beside words, phrases and
// conditions. It must be found in a file, as a phrase must, whatever its case (Match case: in its case). Run by RE2
// (re2js, MIT, a port of Google's RE2), whose time is linear in the text: a pattern typed or saved by anyone can never
// hold the host up as a backtracking engine can (`(a+)+$`). RE2's syntax is Perl's and JavaScript's, without what only
// backtracking can do (look-arounds, back-references); `^` and `$` are each line's start and end.
import { RE2JS } from 're2js';
import { quotedAt } from './quotes.js';

/** A pattern typed in the query: from its opening slash to its closing one (`closed`), or to the query's end (being typed). */
export interface PatternPart {
  start: number;
  end: number;
  /** What is between its slashes. */
  source: string;
  closed: boolean;
}

const SPACE = /\s/;

/** Where a pattern opening at `i` closes: its closing slash (an unescaped one outside a class `[…]`); -1 where it is not closed yet. */
function closingSlash(q: string, i: number): number {
  let inClass = false;
  for (let j = i + 1; j < q.length; j++) {
    const c = q[j]!;
    if (c === '\\') j++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) return j;
  }
  return -1;
}

/**
 * Every pattern in a query, in order: a slash at the query's start or after a space opens one (so `and/or`, a path's
 * slashes inside a word, are words), and a slash closes it as JavaScript's own literals close (`\/` and a class's `/` do
 * not). A phrase in quotes is passed over whole, slashes and all; a pattern whole, quotes and all.
 */
export function patternParts(q: string): PatternPart[] {
  const out: PatternPart[] = [];
  for (let i = 0; i < q.length;) {
    const quoted = quotedAt(q, i);
    if (quoted) {
      i = quoted.end;
      continue;
    }
    if (q[i] === '/' && (i === 0 || SPACE.test(q[i - 1]!))) {
      const close = closingSlash(q, i);
      const end = close < 0 ? q.length : close + 1;
      out.push({ start: i, end, source: q.slice(i + 1, close < 0 ? q.length : close), closed: close >= 0 });
      i = end;
      continue;
    }
    i++;
  }
  return out;
}

/** A query's patterns, and the rest of it, each pattern a space there. */
export function withoutPatterns(q: string): { patterns: PatternPart[]; rest: string } {
  const patterns = patternParts(q);
  let rest = '';
  let from = 0;
  for (const p of patterns) {
    rest += `${q.slice(from, p.start)} `;
    from = p.end;
  }
  return { patterns, rest: rest + q.slice(from) };
}

/** The pattern a whole query is, closed (Match case: the query is otherwise exact text); null where it is not one. */
export function wholePattern(q: string): string | null {
  const t = q.trim();
  const [p, ...others] = patternParts(t);
  return p && !others.length && p.closed && p.start === 0 && p.end === t.length && p.source ? p.source : null;
}

/** A pattern compiled, to be found in texts. */
export interface Pattern {
  source: string;
  /** Where it is found in a text: [start, end) each, at most `max`; what is found empty (`x*`, `^$`) is not counted. */
  find(text: string, max?: number): [number, number][];
  /** Whether it is found in a text (anything, not empty). */
  in(text: string): boolean;
}

/** Why a pattern cannot be searched for, as RE2 says it. */
export class PatternError extends Error {}

/** A pattern compiled: whatever its case, unless `caseSensitive`; `^` and `$` at each line. Throws PatternError where it is not one. */
export function compile(source: string, caseSensitive: boolean): Pattern {
  let re: RE2JS;
  try {
    re = RE2JS.compile(source, RE2JS.MULTILINE | (caseSensitive ? 0 : RE2JS.CASE_INSENSITIVE));
  } catch (e) {
    // "error parsing regexp: missing closing ): `(?m)(?i)foo(`": what is wrong, without RE2's wording around it or the
    // pattern as it quotes it (with the flags it was given in front), which the message begins with as typed.
    const why = (e as Error).message.replace(/^error parsing regexp:\s*/, '').replace(/:\s*`[^]*`$/, '');
    throw new PatternError(`/${source}/ is not a regular expression this search reads: ${why}`);
  }
  const find = (text: string, max = Infinity): [number, number][] => {
    const out: [number, number][] = [];
    const m = re.matcher(text);
    while (out.length < max && m.find()) {
      const s = m.start();
      const e = m.end();
      if (e > s) out.push([s, e]);
    }
    return out;
  };
  return { source, find, in: (text) => find(text, 1).length > 0 };
}
