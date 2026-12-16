// The types of package-folders.mjs, for the TypeScript that reads it (may-lists.ts, component-test's tests).

export declare const PACKAGE_FOLDERS: string[];

/** Each package: its folder's name, where it is from the repository's root (`packages/host`), and its whole path. */
export declare function workspacePackages(root?: string): { name: string; at: string; dir: string }[];
