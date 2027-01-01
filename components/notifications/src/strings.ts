// Notifications' words (0391).
export const S = {
  label: 'Notifications',
  /** The device's one switch (1114 §7): whether it interrupts you. */
  here: 'Notifications on this device',
  allow: 'Allow notifications…',
  allowed: 'Notifications are allowed.',
  notAllowed: 'Turn notifications on for Kuraa in the system’s settings.',
  /** Where the app can open them itself (1123): in the Allow button's place, and why. */
  refused: 'Notifications are off for Kuraa in the system’s settings.',
  openSettings: 'Open the system’s settings…',
  none: 'This device shows no notifications.',
  // The list (1114 §2).
  needsYou: 'Needs you',
  fresh: 'New',
  /** On a file, beside its name (1114 §5): something new is about it. */
  freshHere: 'Something new',
  earlier: 'Earlier',
  /** Under a document with many: the rest of what is about it, folded. */
  more: (n: number) => `${n} more`,
  /** In the line over a document with many: the persons past the first two. */
  others: (n: number) => `${n} others`,
  nothing: 'Nothing new',
  dismiss: 'Dismiss',
};
