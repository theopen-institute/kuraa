// How each format's documents open on this device alone, as formatted text or in the Source view (1019): a choice kept
// in this browser, affecting no one else. Your own, everywhere and for a workspace, are in yourSettings.ts.

import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { switchesOf } from './featureScopes.js';

const HERE_KEY = 'kuraa:editing-here';

/** How documents open set otherwise on this device (0662), each format true (formatted text) or false (source): this device's alone. */
export function loadEditingHere(): Record<string, boolean> {
  try {
    return switchesOf(JSON.parse(browserStorage().local.get(HERE_KEY) ?? '{}'));
  } catch {
    return {};
  }
}
export function saveEditingHere(switches: Record<string, boolean>): void {
  browserStorage().local.set(HERE_KEY, JSON.stringify(switches));
}
