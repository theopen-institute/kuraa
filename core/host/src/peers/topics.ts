// What a workspace's secret is turned into for finding and knowing its devices (0028, 0050, 0136, 0677): the swarm
// topics they announce, the keys its members are under on the DHT each week, the key of their announcements on the
// local network, and what a device says in its hello to show it knows the secret. Every device derives these alike: nothing here changes what is derived, or how.
import crypto from 'hypercore-crypto';
import { hashing, keyedHashing, sameSecret } from '../base/crypto.js';
import type { SecretPair } from '../base/keys.js';
import { isHexKey } from './shapes.js';

/** How long a workspace's topic lasts before the next (topicsFor). */
export const TOPIC_WEEK = 7 * 24 * 3600_000;

/** The week a time is in (topicsFor, weeklyKeyPair): every device counts them alike, from 1970. */
export const weekOf = (now = Date.now()): number => Math.floor(now / TOPIC_WEEK);

/**
 * The swarm topics for a workspace: derived from its secret, so only devices
 * that know it find each other, and from the week, so neither the topic nor
 * the keys announcing it (weeklyKeyPair, 0677) say the same workspace is still
 * there weeks later. This week's and last week's: two devices whose clocks are
 * apart by less than a week always share one.
 */
export function topicsFor(secret: string, now = Date.now()): Buffer[] {
  const week = weekOf(now);
  return [week, week - 1].map((w) => hashing('sha256').update(`kuraa workspace topic\0${secret}\0${w}`).digest());
}

/**
 * A member's key on the DHT for a week (0677): from the workspace's secret, its device key and the week, so the
 * members, and only they, work it out to dial it, and whoever watches the DHT sees another key each week. It proves
 * nothing by itself, as every member can make every member's: a device says whose it is over the connection, signed
 * with its device key (whose.ts).
 */
export function weeklyKeyPair(secret: string, device: string, week: number): SecretPair {
  return crypto.keyPair(hashing('sha256').update(`kuraa device of the week\0${secret}\0${device}\0${week}`).digest());
}

/** The key a device's announcements on the local network are made with (lan.ts): from the secret, so only devices that know it can tell them. */
export function lanKeyFor(secret: string): Buffer {
  return hashing('sha256').update(`kuraa local network\0${secret}`).digest();
}

/**
 * What a device says in its hello to show it knows the workspace's secret (0136), as only devices in it do: from
 * the secret, for this device to that one, so it shows nothing said to any other. Until a device has shown it, it
 * learns nothing of who this one's person is.
 */
export function belongsFor(secret: string, from: string, to: string): string {
  return keyedHashing('sha256', secret).update(`kuraa belongs\0${from}\0${to}`).digest('hex');
}

/** Whether a device's hello shows it knows the workspace's secret (belongsFor). */
export function belongs(secret: string, from: string, to: string, said: unknown): boolean {
  if (!secret || !isHexKey(said)) return false;
  return sameSecret(Buffer.from(said, 'hex'), Buffer.from(belongsFor(secret, from, to), 'hex'));
}
