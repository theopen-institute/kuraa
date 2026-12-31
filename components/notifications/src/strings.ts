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
  nothing: 'Nothing new',
  dismiss: 'Dismiss',
  // What the host half says (0628), of a render or a run that ended, and of sync trouble that lasted.
  rendered: (name: string, format: string) => `${name} (${format}) is ready`,
  renderFailed: (name: string, format: string) => `Rendering ${name} (${format}) failed`,
  ran: (name: string) => `The run in ${name} is done`,
  runFailed: (name: string) => `The run in ${name} failed`,
  after: (name: string, seconds: number) => `${name}, after ${seconds} s`,
};
