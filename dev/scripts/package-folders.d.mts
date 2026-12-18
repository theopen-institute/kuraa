// The types of package-folders.mjs, for the TypeScript that reads it (may-lists.ts, component-test's tests).

/** Kuraa's own, by what each is (0844): core, contracts, components, tools. */
export declare const OWN_FOLDERS: string[];

export declare const PACKAGE_FOLDERS: string[];

/** Each package: its folder's name, where it is from the repository's root (`core/host`), and its whole path. */
export declare function workspacePackages(root?: string): { name: string; at: string; dir: string }[];

/** A package's folder by its name (`host`, `@kuraa-writer/host`): in whichever of the folders it is. */
export declare function packageDir(name: string, root?: string): string;
