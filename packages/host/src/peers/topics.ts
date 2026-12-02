// What a workspace's secret is turned into for finding and knowing its devices (0028, 0050, 0136): the swarm
// topics they announce, the key of their announcements on the local network, and what a device says in its hello
// to show it knows the secret. Every device derives these alike: nothing here changes what is derived, or how.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** How long a workspace's topic lasts before the next (topicsFor). */
export const TOPIC_WEEK = 7 * 24 * 3600_000;

/**
 * The swarm topics for a workspace: derived from its secret, so only devices
 * that know it find each other, and from the week, so the DHT nodes that keep
 * who announces a topic cannot tell from it that the same workspace is still
 * there weeks later. This week's and last week's: two devices whose clocks are
 * apart by less than a week always share one.
 */
export function topicsFor(secret: string, now = Date.now()): Buffer[] {
  const week = Math.floor(now / TOPIC_WEEK);
  return [week, week - 1].map((w) => createHash('sha256').update(`kuraa workspace topic\0${secret}\0${w}`).digest());
}

/** The key a device's announcements on the local network are made with (lan.ts): from the secret, so only devices that know it can tell them. */
export function lanKeyFor(secret: string): Buffer {
  return createHash('sha256').update(`kuraa local network\0${secret}`).digest();
}

/**
 * What a device says in its hello to show it knows the workspace's secret (0136), as only devices in it do: from
 * the secret, for this device to that one, so it shows nothing said to any other. Until a device has shown it, it
 * learns nothing of who this one's person is.
 */
export function belongsFor(secret: string, from: string, to: string): string {
  return createHmac('sha256', secret).update(`kuraa belongs\0${from}\0${to}`).digest('hex');
}

/** Whether a device's hello shows it knows the workspace's secret (belongsFor). */
export function belongs(secret: string, from: string, to: string, said: unknown): boolean {
  if (!secret || typeof said !== 'string' || !/^[0-9a-f]{64}$/.test(said)) return false;
  return timingSafeEqual(Buffer.from(said, 'hex'), Buffer.from(belongsFor(secret, from, to), 'hex'));
}
