import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';

/** The workspace's templates folders. @since templates.folders 1.0 */
interface TemplatesFolders {
    /** Each folder's path, never the top level's; every document in one, and in folders inside it, is a template. */
    list(): Promise<string[]>;
}
/** `templates.folders` 1.x, a service point: the workspace's templates folders. @since templates.folders 1.0 */
declare const TEMPLATES_FOLDERS: _kuraa_writer_feature_kit.ServicePoint<TemplatesFolders>;
/** The templates folder a file or folder is in (the innermost, where one is inside another), or null. @since templates.folders 1.0 */
declare function inTemplates(path: string, folders: readonly string[]): string | null;

export { TEMPLATES_FOLDERS, inTemplates };
export type { TemplatesFolders };
