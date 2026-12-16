// Told as credentials change (0417's credentials step: a part's `onCredentialsChange`), on the device (0831 R7: the
// Device's, every host's listeners on it): a leaf, so that the device's object names it without importing what keeps
// credentials (credentialed.ts).

/** The folder a feature's credentials are kept in, beside the person's key (`features.cover`). */
export const featureFolder = (feature: string): string => `features.${feature}`;

/** Who is told as credentials change on the device (Device.credentialChanges, 0831 R7): every host's listeners on it. */
export class CredentialChanges {
  private readonly listeners = new Set<(name: string) => void>();

  /** Be told of each credential entered, changed or removed here (by its name), from Settings or the person's other computers. */
  on(fn: (name: string) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Be told of each of a feature's credentials entered, changed or removed here (those in its folder). */
  onFeature(feature: string, fn: () => void): () => void {
    return this.on((name) => {
      if (name.startsWith(`${featureFolder(feature)}/`)) fn();
    });
  }

  /** A credential was entered, changed or removed here: whoever listens is told (a listener that throws is passed over). */
  changed(name: string): void {
    for (const fn of [...this.listeners]) {
      try {
        fn(name);
      } catch {
        // A part's listener is its own trouble.
      }
    }
  }

  /** No one told any more: as the device closes. */
  close(): void {
    this.listeners.clear();
  }
}
