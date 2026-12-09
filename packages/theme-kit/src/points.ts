// The points theme-kit describes (0403; its own table since 0434, moved from feature-kit's), each at its version,
// `major.minor`: the one place a version of them is written, and where it goes up. Each member added within a major
// is marked `@since kuraa.theme 1.n`.
//
// Beside each version, the point's kind (0468): a contribution point or a service point. A contribution point whose
// owner passes what it gathers on to other components, through a service point or a frame of its own, is a provider
// contract, and says what passes it on ("passed on by …").
//
// Plain data, and nothing imported: a theme's author depends on this kit alone, not on feature-kit (0434 §1).

/** A point's version, as people and manifests write it: '1.7'. */
export type PointVersion = `${number}.${number}`;

/** theme-kit's points, by id. */
export const POINTS = Object.freeze({
  // A theme's file: the page's colours and fonts (0302).
  'kuraa.theme': '1.11', // contribution point, partly passed on: the chosen theme by the theme editor's frame (ThemeEditorContext.start), its tokens to blocks drawn
  // A style's CSS (0212): folded into a theme's own CSS, unversioned, in a later step of 0403.
  'kuraa.style': '1.0', // contribution point
  // Export styles a component brings (0471, step 4): folders in its package, each a style's style.yml and the files it
  // brings, as a workspace keeps one in .kuraa/styles/; offered in the Export panel, copied into the workspace when used.
  'kuraa.export-style': '1.0', // contribution point, passed on by the core to host parts (WorkspaceContext.exportStyles)
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of theme-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });

/** A point's version as numbers: '1.7' → { major: 1, minor: 7 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}
