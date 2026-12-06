// The kits whose points a component meets (0403; eight since 0434), each with its table (`POINTS`): which kit
// describes each point, and every point at the version this Kuraa has. Read by the check of a component's peers
// (index.ts) and of its sources' versions (sources.ts).
import { pointsServed, retiredInto, type PointVersion, type ServedPoints } from '@kuraa-writer/feature-kit';
import { POINTS as HOST_POINTS, SERVED as HOST_SERVED, TRANSLATIONS as HOST_TRANSLATIONS } from '@kuraa-writer/host-kit';
import { POINTS as PAGE_POINTS, SERVED as PAGE_SERVED, TRANSLATIONS as PAGE_TRANSLATIONS } from '@kuraa-writer/page-kit';
import { POINTS as THEME_POINTS, SERVED as THEME_SERVED, TRANSLATIONS as THEME_TRANSLATIONS } from '@kuraa-writer/theme-kit';
import { POINTS as LANGUAGE_POINTS, SERVED as LANGUAGE_SERVED, TRANSLATIONS as LANGUAGE_TRANSLATIONS } from '@kuraa-writer/language-kit';
import { POINTS as PLATFORM_POINTS, SERVED as PLATFORM_SERVED, TRANSLATIONS as PLATFORM_TRANSLATIONS } from '@kuraa-writer/platform-kit';
import { POINTS as FORMAT_POINTS, SERVED as FORMAT_SERVED, TRANSLATIONS as FORMAT_TRANSLATIONS } from '@kuraa-writer/format-kit';
import { POINTS as PROSEMIRROR_POINTS, SERVED as PROSEMIRROR_SERVED, TRANSLATIONS as PROSEMIRROR_TRANSLATIONS } from '@kuraa-writer/prosemirror-kit';
import { POINTS as RUN_POINTS, SERVED as RUN_SERVED, TRANSLATIONS as RUN_TRANSLATIONS } from '@kuraa-writer/run-kit';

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

/**
 * The older majors the kits still serve (0434 §2: each kit's `SERVED`, each major at its last minor), through their
 * translations: a component naming one runs, and `check` reads its code against that major's members.
 */
export const KITS_SERVED: ServedPoints = Object.assign({}, HOST_SERVED, PAGE_SERVED, THEME_SERVED, LANGUAGE_SERVED, PLATFORM_SERVED, FORMAT_SERVED, PROSEMIRROR_SERVED, RUN_SERVED);

/**
 * Each kit's package and the points it serves no newer major of (0434 §5: a retired point, `shell.providers`), at the
 * versions it serves them: what a component naming one should still have the kit of among its peers.
 */
export const KIT_RETIRED: { readonly [kit: string]: ServedPoints } = Object.fromEntries(
  Object.entries({
    '@kuraa-writer/host-kit': HOST_SERVED,
    '@kuraa-writer/page-kit': PAGE_SERVED,
    '@kuraa-writer/theme-kit': THEME_SERVED,
    '@kuraa-writer/language-kit': LANGUAGE_SERVED,
    '@kuraa-writer/platform-kit': PLATFORM_SERVED,
    '@kuraa-writer/format-kit': FORMAT_SERVED,
    '@kuraa-writer/prosemirror-kit': PROSEMIRROR_SERVED,
    '@kuraa-writer/run-kit': RUN_SERVED,
  } as { [kit: string]: ServedPoints }).map(([kit, served]) => [kit, Object.fromEntries(Object.entries(served).filter(([p]) => !(p in KITS_POINTS)))]),
);

const TABLES = pointsServed([
  { POINTS: KITS_POINTS, SERVED: KITS_SERVED, TRANSLATIONS: [...HOST_TRANSLATIONS, ...PAGE_TRANSLATIONS, ...THEME_TRANSLATIONS, ...LANGUAGE_TRANSLATIONS, ...PLATFORM_TRANSLATIONS, ...FORMAT_TRANSLATIONS, ...PROSEMIRROR_TRANSLATIONS, ...RUN_TRANSLATIONS] },
]);

/** The points each retired point went into (0434 §5): `shell.providers` into `shell.popup-menus`, `shell.citing`, …. */
export const KITS_RETIRED: { readonly [point: string]: readonly string[] } = Object.fromEntries(
  Object.keys(KITS_SERVED).flatMap((p) => {
    const into = retiredInto(TABLES, p);
    return into ? [[p, into]] : [];
  }),
);
