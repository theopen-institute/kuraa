// Every command a set of page modules gives, bound as the shell binds them (0417 step 4: from the points): each page
// started with a context given, its commands read from `shell.menus`, its search from `shell.providers`, its surfaces'
// and its views' keys, then stopped. For a check of what ships, apart from a running page (keys.test: each command's
// keys its own).
import { SHELL_MENUS, SHELL_PROVIDERS, SHELL_SURFACES, type ClientFeature, type FeatureClientContext, type FeatureStatus, type Page, type Surface } from '@kuraa/feature-kit/client';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import { commandsOf, type BoundCommand } from './commands.js';
import { pageFeatures, type ActiveFeature } from './features.js';
import { contributedTo } from './pointsInUse.js';
import { shellOf } from './shellPoints.js';

/** What starting a module failed with, by its feature's id. */
export interface ModuleFailure {
  feature: string;
  error: unknown;
}

/** The modules' commands, each feature's as its manifest would name every point it contributes to; and what failed. */
export function moduleCommands(modules: readonly (ClientFeature | Page)[], ctx: FeatureClientContext): { commands: BoundCommand[]; failed: ModuleFailure[] } {
  const toFeature = pageFeatures();
  const failed: ModuleFailure[] = [];
  const commands = modules.flatMap((module) => {
    const feature = toFeature(module);
    let stop: (() => void) | void = undefined;
    try {
      stop = feature.activate?.(ctx);
      const requires = Object.fromEntries((feature.contributes ?? []).map((c) => [c.point.id, `${c.point.version}.0`]));
      const active: ActiveFeature = { feature, status: { id: feature.id, label: feature.id, points: { requires, uses: {}, provides: {} } } as unknown as FeatureStatus, ctx };
      const menus = shellOf(active, SHELL_MENUS);
      const search = shellOf(active, SHELL_PROVIDERS).find((p) => p.search)?.search ?? null;
      const surfaces = (feature.contributes ?? []).filter((c) => c.point.id === SHELL_SURFACES.id && !c.opened).map((c) => c.contribution as Surface);
      const views = contributedTo([active], SIDEBAR_VIEWS).map((x) => x.value);
      const group = menus.find((m) => m.group)?.group ?? feature.helpGroup ?? feature.id;
      return commandsOf(feature, group, { menus, search, surfaces, views });
    } catch (error) {
      failed.push({ feature: feature.id, error });
      return [];
    } finally {
      try {
        if (typeof stop === 'function') stop();
      } catch (error) {
        failed.push({ feature: feature.id, error });
      }
    }
  });
  return { commands, failed };
}
