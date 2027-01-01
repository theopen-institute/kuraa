// The workspaces of yours asked to be copied to this device and not here yet (1140), kept in this browser: a page or an
// app closed before they came (a phone put away as its first is copied) copies them as it is next opened.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { YourWorkspace } from './api.js';
import { keptAs } from './keptAs.js';

const KEY = 'kuraa:copies-asked';

type Asked = Record<string, YourWorkspace[]>;

function all(): Asked {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Asked) : {};
  } catch {
    return {};
  }
}

/** Those asked of a host and not here yet. */
export function copiesAsked(hub: { baseUrl?: string }): YourWorkspace[] {
  const of = all()[keptAs(hub.baseUrl ?? '')];
  return Array.isArray(of) ? of.filter((w) => !!w && typeof w.id === 'string' && typeof w.name === 'string' && Array.isArray(w.on)) : [];
}

/** More asked for, and those here now, or said not to be had, no longer. */
export function askCopies(hub: { baseUrl?: string }, more: readonly YourWorkspace[], done: readonly string[] = []): void {
  const out = [...copiesAsked(hub).filter((w) => !more.some((m) => m.id === w.id)), ...more].filter((w) => !done.includes(w.id));
  const { [keptAs(hub.baseUrl ?? '')]: _, ...others } = all();
  const next = out.length ? { ...others, [keptAs(hub.baseUrl ?? '')]: out } : others;
  if (Object.keys(next).length) browserStorage().local.set(KEY, JSON.stringify(next));
  else browserStorage().local.remove(KEY);
}
