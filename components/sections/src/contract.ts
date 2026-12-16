// Sections' contract (docs/decisions/0685-sections.md): what other components may use of @kuraa-writer/sections. Plain
// data and pure functions, no framework and no state.
//
// A section is a folder with a `.kuraa-section.yml` in it, as a set's folder has its own: it moves, is renamed and is
// deleted with its folder, is the same for everyone in the workspace, and needs no setting to follow it. The file says
// `section: true`; it has room for what a section may come to say of itself.

/** The file that makes its folder a section. */
export const SECTION_FILE = '.kuraa-section.yml';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** A folder's file (never the top level's: the top level is no section). */
export const sectionFileOf = (folder: string): string => `${folder}/${SECTION_FILE}`;

/** The folder a path makes a section, if it is a section's file (and not one at the top level). */
export function sectionFolderOf(path: string): string | null {
  if (nameOf(path) !== SECTION_FILE) return null;
  return folderOf(path) || null;
}

/** What a new section's file says. */
export const SECTION_TEXT = 'section: true\n';

/** Whether a section's file says it is one: any file there does, but one saying `section: false`. */
export const saysSection = (text: string): boolean => !/^\s*section\s*:\s*false\s*$/m.test(text);
