// Who a permission names (0069, 0110), in words: a person by their name (you said so), a group by its name, the
// workspace's admins, and the people chosen to change the workspace (0508) as such, never by their group's name. For the
// Permissions dialog and Settings › Document's tile (0691); and who can change a file in fact, of those who read it (0775).
import type { PeopleInfo } from './api.js';
import { S } from './strings.js';

export function permissionNamer(people: PeopleInfo | null): (who: string) => string {
  const changers = people?.changers === 'chosen' && people.changersGroup ? `group:${people.changersGroup}` : null;
  return (w) => {
    if (w === 'admins') return S.permissions.admins;
    // The owner as such (0073, step 5): whoever has the role, in a sealed workspace.
    if (w === 'owner') return S.permissions.theOwner;
    if (w === changers) return S.rules.changersWords;
    if (w.startsWith('group:') || w.startsWith('email:')) return w.slice(6);
    const p = people?.people.find((x) => x.id === w);
    return p ? `${p.name ?? `${w.slice(0, 8)}…`}${p.you ? S.permissions.you : ''}` : `${w.slice(0, 8)}…`;
  };
}

/**
 * Who can change a file in fact (0775): only someone who reads it has it to change. Its writers (null: anyone in the
 * workspace) narrowed to its readers (null: everyone), the workspace's owner among them where the owner reads everything
 * (0110; sealed, 0073 step 5: by the workspace's rule, or where its readers name the owner). Groups and the admins are
 * kept: who is in them is not known here. Null: anyone in the workspace.
 */
export function changersInFact(writers: string[] | null, readers: string[] | null, people: PeopleInfo | null): string[] | null {
  if (!readers) return writers;
  const owner = people?.owner ?? null;
  const reads = new Set(readers);
  if (owner && (!people?.sealed || people.sealed.ownerReads || reads.has('owner'))) {
    reads.add(owner);
    reads.delete('owner');
  }
  if (!writers) return [...reads];
  return writers.filter((w) => reads.has(w) || (w === 'owner' && !!owner && reads.has(owner)) || w === 'admins' || w.startsWith('group:'));
}
