// Templates' contract (docs/decisions/0211-templates.md): what other components may use of @kuraa-writer/templates.
// Which folders are templates folders, for what counts or gathers a workspace's writing (Word counts, Export): a
// template is what documents are started from, not one of them.
import { servicePoint } from '@kuraa-writer/feature-kit';

/** The workspace's templates folders. @since templates.folders 1.0 */
export interface TemplatesFolders {
  /** Each folder's path, never the top level's; every document in one, and in folders inside it, is a template. */
  list(): Promise<string[]>;
}
/** `templates.folders` 1.x, a service point: the workspace's templates folders. @since templates.folders 1.0 */
export const TEMPLATES_FOLDERS = servicePoint<TemplatesFolders>('templates.folders', 1);

/** The templates folder a file or folder is in (the innermost, where one is inside another), or null. @since templates.folders 1.0 */
export function inTemplates(path: string, folders: readonly string[]): string | null {
  let found: string | null = null;
  for (const f of folders) if (path.startsWith(`${f}/`) && (found === null || f.length > found.length)) found = f;
  return found;
}
