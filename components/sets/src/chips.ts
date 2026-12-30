// A document's values as they read where they follow its title (0546, 1116): in a list drawn without columns, and on a
// board's cards and a calendar's entries (1117). Those empty are left out, a choice and a tag alone, others named; those from its history last.
import { isInnate } from './innate.js';
import type { Property } from './set.js';
import { shown, valueOf, type SetItem } from './values.js';
import { S } from './strings.js';

/** A value as it reads: a choice's or a tag's alone, a checkbox's name where it is checked, others named. */
export interface Chip {
  key: string;
  kind: 'flag' | 'choice' | 'tag' | 'named' | 'innate';
  name?: string;
  text: string;
  imputed: boolean;
  title: string;
}
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayYear = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** A date as a chip says it: its day and month, its year where it is not this one. */
function shortDate(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return (d.getFullYear() === new Date().getFullYear() ? day : dayYear).format(d);
}
/** A moment as this place writes one: one formatter for every row (each toLocaleString makes one of its own). */
const moment = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
/** An innate column's value as it reads (0166): a moment here, as this place writes one, or who; '' for none. */
export function innateText(i: SetItem, p: Property): string {
  const v = valueOf(i, p).value;
  if (typeof v !== 'string' || !v) return '';
  if (p.type !== 'date') return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : moment.format(d);
}
const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
/** A moment from a document's history as a chip says it, shorter than the table: today's time, else its day. */
function innateShort(i: SetItem, p: Property): string {
  const v = valueOf(i, p).value;
  if (p.type !== 'date' || typeof v !== 'string') return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return time.format(d);
  return (d.getFullYear() === now.getFullYear() ? day : dayYear).format(d);
}
/** A document's values in these columns: none where empty (an unchecked box too); those from its history last. */
export function chipsOf(i: SetItem, columns: readonly Property[]): Chip[] {
  const own: Chip[] = [];
  const history: Chip[] = [];
  for (const p of columns) {
    if (isInnate(p.key)) {
      const text = innateText(i, p);
      if (text) history.push({ key: p.key, kind: 'innate', name: p.name, text: innateShort(i, p) || text, imputed: false, title: `${p.name}: ${text}` });
      continue;
    }
    const { value: v, imputed } = valueOf(i, p);
    if (v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    const title = imputed ? S.imputed(p.name) : `${p.name}: ${shown(v)}`;
    if (p.type === 'checkbox') {
      if (v === true) own.push({ key: p.key, kind: 'flag', text: p.name, imputed, title });
    } else if (p.type === 'select') own.push({ key: p.key, kind: 'choice', text: String(v), imputed, title });
    else if (p.type === 'tags') for (const t of Array.isArray(v) ? v : [String(v)]) own.push({ key: p.key, kind: 'tag', text: t, imputed, title });
    else {
      const text = p.type === 'date' ? shortDate(String(v)) : typeof v === 'number' ? v.toLocaleString() : String(v);
      own.push({ key: p.key, kind: 'named', name: p.name, text, imputed, title });
    }
  }
  return [...own, ...history];
}
