// Times shown in the menu and panels, and what tells two servers of one name apart. (The words are in strings.ts.)
import { currentLanguage } from '@kuraa-writer/language-kit';
import { S } from './strings.js';

/**
 * A time: hours and minutes if today (4:12 PM, never 04:12), the day and those otherwise (Dec 16, 2026, 4:12 PM: no
 * seconds, which only made two times seem to disagree); a dash if none.
 */
export const time = (iso: string | null) => {
  if (!iso) return S.common.none;
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

const THREE_MONTHS = 90 * 24 * 3600_000;
/** Whether a device was last seen over three months ago (1109): the lists of devices fold such ones away. Never seen, not known. */
export const longUnused = (seen: number | null | undefined, now = Date.now()): boolean => !!seen && now - seen > THREE_MONTHS;

/** A size people read: '54 MB' (never less than 1 MB, for something to download). */
export const megabytes = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6)).toLocaleString()} MB`;

/** A commit's time, with seconds. */
export const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString() : d.toLocaleString();
};

/** The words for a time before now, in the language the page shows (0269), as the platform has them; null where it has none. */
const relatives = new Map<string, Intl.RelativeTimeFormat | null>();
function relativeFormat(): Intl.RelativeTimeFormat | null {
  const { locale } = currentLanguage();
  if (!relatives.has(locale)) {
    let f: Intl.RelativeTimeFormat | null = null;
    // A runtime with small ICU may have none (as Segmenter, 0158), or not for this language.
    try {
      if (typeof Intl.RelativeTimeFormat === 'function') f = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    } catch {
      f = null;
    }
    relatives.set(locale, f);
  }
  return relatives.get(locale)!;
}

/**
 * How long ago a time was (ms since 1970), as Account says when a device was last seen (0433): '2 hours ago',
 * 'yesterday', in the language the page shows, by Intl.RelativeTimeFormat (0497); in English where the platform has no
 * words for it.
 */
export const ago = (ms: number, now = Date.now()) => {
  const f = relativeFormat();
  if (!f) return agoInEnglish(ms, now);
  const seconds = Math.max(0, Math.floor((now - ms) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (seconds < 60) return f.format(-seconds, 'second');
  if (minutes < 60) return f.format(-minutes, 'minute');
  if (hours < 24) return f.format(-hours, 'hour');
  if (days < 30) return f.format(-days, 'day');
  if (days < 365) return f.format(-Math.floor(days / 30), 'month');
  return f.format(-Math.floor(days / 365), 'year');
};

/** The same in Kuraa's own English, where the platform has no words for it. */
function agoInEnglish(ms: number, now: number): string {
  const A = S.account.ago;
  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 1) return A.now;
  if (minutes < 2) return A.minute;
  if (minutes < 60) return A.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 2) return A.hour;
  if (hours < 24) return A.hours(hours);
  const days = Math.floor(hours / 24);
  if (days < 2) return A.day;
  if (days < 30) return A.days(days);
  return A.on(new Date(ms).toLocaleDateString());
}

/**
 * What tells a server of yours from another of the same name (0645): the start of its key, as `kuraa server key`
 * says it there; null where its name alone does.
 */
export const serverKeyStart = (s: { key: string; name: string }, all: readonly { key: string; name: string }[]): string | null =>
  all.some((x) => x.key !== s.key && x.name.toLowerCase() === s.name.toLowerCase()) ? s.key.slice(0, 8) : null;
