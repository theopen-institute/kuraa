// Who a permission names (0069, 0110), in words: a person by their name (you said so), a group by its name, the
// workspace's admins, and the people chosen to change the workspace (0508) as such, never by their group's name. For the
// Permissions dialog and Settings › Document's tile (0691).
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
