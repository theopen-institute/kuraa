// The kits whose points a component meets (0403; eight since 0434), each with its table (`POINTS`): which kit
// describes each point, and every point at the version this Kuraa has. Read by the check of a component's peers
// (index.ts) and of its sources' versions (sources.ts).
import type { PointVersion } from '@kuraa-writer/feature-kit';
import { POINTS as HOST_POINTS } from '@kuraa-writer/host-kit';
import { POINTS as PAGE_POINTS } from '@kuraa-writer/page-kit';
import { POINTS as THEME_POINTS } from '@kuraa-writer/theme-kit';
import { POINTS as LANGUAGE_POINTS } from '@kuraa-writer/language-kit';
import { POINTS as PLATFORM_POINTS } from '@kuraa-writer/platform-kit';
import { POINTS as FORMAT_POINTS } from '@kuraa-writer/format-kit';
import { POINTS as PROSEMIRROR_POINTS } from '@kuraa-writer/prosemirror-kit';
import { POINTS as RUN_POINTS } from '@kuraa-writer/run-kit';

/**
 * Each kit's package and its table of points. feature-kit is among the kits a component imports, but describes no point
 * (0434 §1): every point is one of these.
 */
export const KIT_POINTS: { readonly [kit: string]: { readonly [point: string]: PointVersion } } = {
  '@kuraa-writer/host-kit': HOST_POINTS,
  '@kuraa-writer/page-kit': PAGE_POINTS,
  '@kuraa-writer/theme-kit': THEME_POINTS,
  '@kuraa-writer/language-kit': LANGUAGE_POINTS,
  '@kuraa-writer/platform-kit': PLATFORM_POINTS,
  '@kuraa-writer/format-kit': FORMAT_POINTS,
  '@kuraa-writer/prosemirror-kit': PROSEMIRROR_POINTS,
  '@kuraa-writer/run-kit': RUN_POINTS,
};

/** The kits' packages, feature-kit with them: what a component imports of Kuraa's contracts besides components' own. */
export const KITS: readonly string[] = ['@kuraa-writer/feature-kit', ...Object.keys(KIT_POINTS)];

/** Every point the kits describe, at the version this Kuraa has. */
export const KITS_POINTS: { readonly [point: string]: PointVersion } = Object.assign({}, ...Object.values(KIT_POINTS));
