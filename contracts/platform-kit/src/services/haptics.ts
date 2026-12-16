// `platform.haptics` (0369, step 4): the device's touch feedback. A file for each point since 0792 R7; the kit's entry gives them all.

/** How heavy a tap is felt. */
export type HapticWeight = 'light' | 'medium' | 'heavy';
/** What a notice's feel says: done, careful, or failed. */
export type HapticNotice = 'success' | 'warning' | 'error';

/**
 * The device's touch feedback (0369, step 4): a tap felt, as its other apps give one. A phone's feedback generators,
 * a Mac's trackpad (felt only under a finger on it), a vibration where the browser has one on a touch screen; none on
 * most computers. Said and forgotten: nothing comes back.
 */
export interface HapticsService {
  /** Something met or set down (a drop, a menu opening). */
  impact(weight: HapticWeight): void;
  /** A choice moved to the next (a picker's value, a tab). */
  selection(): void;
  /** Something finished: done, a warning, failed. */
  notice(kind: HapticNotice): void;
}
