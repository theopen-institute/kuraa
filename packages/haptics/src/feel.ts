// How each moment feels (0369, step 4), as a phone's own apps give them: a menu opening a firm tap, a drop a light one,
// done and refused a notice's.
import type { Moment } from '@kuraa-writer/feature-kit/client';
import type { HapticsService } from '@kuraa-writer/feature-kit/platform';

export function feel(moment: Moment, haptics: HapticsService): void {
  switch (moment) {
    case 'menu':
      return haptics.impact('medium');
    case 'dropped':
      return haptics.impact('light');
    case 'done':
      return haptics.notice('success');
    case 'refused':
      return haptics.notice('error');
  }
}
