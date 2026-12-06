// Times shown in the menu and panels. (The words are in strings.ts.)
import { S } from './strings.js';

/** A time: hours and minutes if today, the date and time otherwise; a dash if none. */
export const time = (iso: string | null) => {
  if (!iso) return S.common.none;
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString();
};

/** A size people read: '54 MB' (never less than 1 MB, for something to download). */
export const megabytes = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6)).toLocaleString()} MB`;

/** A commit's time, with seconds. */
export const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString() : d.toLocaleString();
};

/** How long ago a time was (ms since 1970), as Account says when a device was last seen (0433). */
export const ago = (ms: number, now = Date.now()) => {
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
};
