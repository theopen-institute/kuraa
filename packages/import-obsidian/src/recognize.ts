// An Obsidian vault, recognised among what is dropped or chosen in Import's
// dialog (0197): its folder, a .zip of it, or one note. A vault has a
// `.obsidian` folder of its settings; any folder of Markdown notes is taken as
// one too, as Obsidian would open it. What is sent is its notes and every other
// file in it, never what is hidden (`.obsidian`, `.trash`, `.git`, a Mac's
// leavings): a vault's settings are Obsidian's, not the workspace's.
import type { ImportSource, Offered, Recognized } from '@kuraa-writer/import/contract';
import { isNote, isHidden } from './vault.js';
import { S } from './strings.js';

const stem = (name: string) => name.replace(/\.[^./]*$/, '');

export function recognizeVault(offered: Offered): Recognized | null {
  if (offered.from === 'file') {
    const one = offered.entries[0];
    return one && isNote(one.path) ? { name: stem(one.path.slice(one.path.lastIndexOf('/') + 1)), files: [one] } : null;
  }
  // A .zip of the vault's folder: everything in that folder.
  const paths = offered.entries.map((e) => e.path).filter((p) => !p.startsWith('__MACOSX/'));
  const top = paths[0]?.split('/')[0] ?? '';
  const inTop = offered.from === 'zip' && top && paths.every((p) => p.startsWith(`${top}/`));
  const inside = (p: string) => (inTop ? p.slice(top.length + 1) : p);
  const files = offered.entries
    .filter((e) => !e.path.startsWith('__MACOSX/'))
    .map((e) => ({ ...e, path: inside(e.path) }))
    .filter((e) => !isHidden(e.path));
  if (!files.some((f) => isNote(f.path))) return null;
  return { name: inTop ? top : offered.name, files };
}

export const vaultSource: ImportSource = {
  label: S.label,
  about: S.about,
  hint: S.hint,
  accept: ['.zip', '.md'],
  recognize: recognizeVault,
};
