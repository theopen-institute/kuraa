// Frozen (0434 §7): a page half asking the device's service (platform-kit 1: platform.haptics 1.0), as an author from
// elsewhere builds one; its build (built/) committed and never made again, and run against today's page by
// component-test's frozen.test.ts. Each moment told, felt as a tap where the device offers one.
import { definePage } from '@kuraa-writer/page-kit';
import type { HapticsService } from '@kuraa-writer/platform-kit';

export default definePage('frozen.platform', (ctx) => {
  ctx.onMoment((moment) => {
    const haptics: HapticsService | null = ctx.platform('haptics');
    if (!haptics) return;
    if (moment === 'refused') haptics.notice('error');
    else haptics.impact('light');
  });
});
