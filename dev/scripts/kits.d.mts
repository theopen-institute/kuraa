// The types of kits.mjs, for the TypeScript that reads it (the tests that build a component outside the repository).

/** The kit to build and test a component with. */
export declare const COMPONENT_TEST: string;

/** Every package an author installs, by name: the contracts, then component-test. */
export declare function kitPackages(): string[];

/** Runs `work` while nothing else builds or packs the kits. */
export declare function withKitsBuilt<T>(work: () => T): T;

/** The packages built and packed into `into`: every one an author installs, or those `only` names. Each one's file and version, by name. */
export declare function packKits(into: string, o?: { only?: string[]; release?: boolean }): Record<string, { file: string; version: string }>;

/** Where a release's files are downloaded from. */
export declare function releaseDownloads(tag: string, repository?: string): string;
