// `platform.wake` (0400): waking this device by push. A file for each point since 0792 R7; the kit's entry gives them all.

/** This device's registration for waking by push (0400): the app's wake relay, its push token, its environment. */
export interface WakeRegistration {
  /** The wake relay the app was built for (https): a server holding the app's push key. */
  relay: string;
  /** The push token the system gave the app (hex). */
  device: string;
  /** Whether the app was built for the push service's sandbox (from Xcode), not its production. */
  sandbox: boolean;
}

/**
 * Waking this device by push (0400): where the system puts it to sleep (a phone), the app registers for background
 * pushes, and the host tells the devices it syncs with how to wake it, through the app's wake relay. The host's side
 * only.
 */
export interface WakeService {
  /** Its registration, once the system has given the app a push token; null where it has none (no relay, refused). */
  registration(): Promise<WakeRegistration | null>;
}
