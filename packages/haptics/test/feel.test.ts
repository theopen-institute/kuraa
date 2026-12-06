import { describe, expect, it } from 'vitest';
import type { HapticsService } from '@kuraa-writer/feature-kit/platform';
import { feel } from '../src/feel.js';

describe('how each moment feels (0369, step 4)', () => {
  it('is a tap for a menu and a drop, a notice for done and refused', () => {
    const felt: string[] = [];
    const haptics: HapticsService = {
      impact: (w) => void felt.push(`impact ${w}`),
      selection: () => void felt.push('selection'),
      notice: (k) => void felt.push(`notice ${k}`),
    };
    for (const m of ['menu', 'dropped', 'done', 'refused'] as const) feel(m, haptics);
    expect(felt).toEqual(['impact medium', 'impact light', 'notice success', 'notice error']);
  });
});
