// Every command a set of page parts gives, bound as the shell binds them (0417 step 4: from the points): each part
// started with a context given, its commands read from `shell.menus`, its search from `shell.providers`, its surfaces'
// and its views' keys, then stopped. For a check of what ships, apart from a running page (keys.test: each command's
// keys its own).
import { SHELL_MENUS, SHELL_SURFACES, type FeatureStatus, type Page, type PageContext } from '@kuraa/feature-kit/client';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import { commandsOf, type BoundCommand } from './commands.js';
import { pageFeatures, type ActiveFeature } from './features.js';
import { contributedTo, ownTo, providersFor } from './pointsInUse.js';

/** What starting a part failed with, by its feature's id. */
export interface ModuleFailure {
  feature: string;
  error: unknown;
}

/** The parts' commands, each feature's as its manifest would name every point it contributes to; and what failed. */
export function moduleCommands(pages: readonly Page[], ctx: PageContext): { commands: BoundCommand[]; failed: ModuleFailure[] } {
  const toFeature = pageFeatures();
  const failed: ModuleFailure[] = [];
  const commands = pages.flatMap((page) => {
    const feature = toFeature(page);
    let stop: (() => void) | undefined = undefined;
    try {
      stop = feature.start(ctx);
      const requires = Object.fromEntries(feature.contributes.map((c) => [c.point.id, `${c.point.version}.0`]));
      const active: ActiveFeature = { feature, status: { id: feature.id, label: feature.id, points: { requires, uses: {}, provides: {}, may: [] } } as unknown as FeatureStatus, ctx };
      const menus = ownTo(active, SHELL_MENUS);
      const search = providersFor([active], 'search')[0]?.given.search ?? null;
      const surfaces = ownTo(active, SHELL_SURFACES);
      const views = contributedTo([active], SIDEBAR_VIEWS).map((x) => x.value);
      const group = menus.find((m) => m.group)?.group ?? feature.id;
      return commandsOf(feature, group, { menus, search, surfaces, views });
    } catch (error) {
      failed.push({ feature: feature.id, error });
      return [];
    } finally {
      try {
        stop?.();
      } catch (error) {
        failed.push({ feature: feature.id, error });
      }
    }
  });
  return { commands, failed };
}
