// Sections (docs/decisions/0684-sections.md): folders grouped under headings in the file tree. A section is a folder
// whose `.kuraa-section.yml` says so (./contract); the file tree draws it as a heading over what is in it, because
// Sections marks it `section` (kuraa.file-marks 1.1), as any component may mark a folder. Its host half lists the
// sections, and makes a folder one, or a new folder one, or an ordinary folder again.
//
//   its routes   (./routes.ts)
//                GET sections                       the folders that are sections
//                POST section {folder, new?}        a folder made a section (`new`: a new folder of that name)
//                DELETE section?folder=             an ordinary folder again (what is in it stays)
//   it writes    files named .kuraa-section.yml (`names`), in their folders; a new section's .gitkeep beside its file
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { saysSection, SECTION_FILE, SECTION_TEXT, sectionFileOf, sectionFolderOf } from './contract.js';
import { MAKE_SECTION, SECTIONS, UNMAKE_SECTION } from './routes.js';
import { S } from './strings.js';

export { SECTION_FILE, sectionFileOf, sectionFolderOf, saysSection } from './contract.js';

const bad = (p: string) => p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.' || s === '');

/** A folder named by a request: a folder of the workspace, never the top level, never above it. */
function folderParam(v: string): string {
  const folder = v.replace(/^\/+|\/+$/g, '');
  if (!folder) throw routeError('bad-request', S.topLevel);
  if (bad(folder)) throw routeError('bad-request', 'folder: a folder of the workspace');
  return folder;
}

/** The folders that are sections, by their files, in the order of their paths. */
export async function sectionFolders(ctx: WorkspaceContext, paths?: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (const p of paths ?? (await ctx.list())) {
    const folder = sectionFolderOf(p);
    if (folder !== null && saysSection((await ctx.read(p)) ?? '')) out.push(folder);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

export const sectionsFeature = defineHost({
  id: 'sections',
  names: [SECTION_FILE],
  workspace(ctx) {
    // Its page halves know which folders are sections: told again when files change.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['rename', 'delete', 'merge', 'commit', 'disk'] as const).map((e) => ctx.on(e, changed));
    return {
      routes: [
        route(SECTIONS, async () => ({ folders: await sectionFolders(ctx) })),
        route(MAKE_SECTION, async ({ body, person }) => {
          const folder = folderParam(body.folder);
          const paths = await ctx.list();
          const file = sectionFileOf(folder);
          if (body.new === true) {
            // A new section asked for by name: never where a file or folder of that name is; kept by a .gitkeep, as New
            // folder… makes one, the file list showing no folder that holds the app's own files alone.
            if (paths.some((p) => p === folder || p.startsWith(`${folder}/`))) throw routeError('conflict', S.taken(folder));
            await ctx.create([{ path: file, text: SECTION_TEXT }, { path: `${folder}/.gitkeep`, text: '' }], { message: `New section ${folder}`, by: person });
          } else if (!paths.includes(file)) {
            await ctx.create([{ path: file, text: SECTION_TEXT }], { message: `Make ${folder} a section`, by: person });
          } else if (!saysSection((await ctx.read(file)) ?? '')) {
            await ctx.write(file, SECTION_TEXT, { by: person });
          }
          changed();
          return { folder };
        }),
        route(UNMAKE_SECTION, async ({ query, person }) => {
          const folder = folderParam(query.folder);
          const file = sectionFileOf(folder);
          if ((await ctx.read(file)) === null) throw routeError('not-found', S.notSection(folder));
          await ctx.write(file, null, { by: person });
          changed();
          return { folder };
        }),
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default sectionsFeature;
