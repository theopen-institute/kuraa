// Which kuraa this process runs, and news of a newer one that devices of its workspaces say they run (0099, 0121,
// 0155): for the whole process, shared by every workspace's node (node.ts), which says its own in hellos and tells
// what it hears here.
import { EventEmitter } from 'node:events';
// Its two functions alone, not the whole of semver (ranges and all: 73 kB in the notes host's bundle, 0601 §4).
import compare from 'semver/functions/compare.js';
import valid from 'semver/functions/valid.js';

/**
 * Whether a string is a version (semver, as releases are named, without build metadata): what a device says it
 * runs is taken only so. Exactly as written: not `v1.2.3`, which semver would read.
 */
export const isVersion = (v: string) => v.length <= 64 && valid(v) === v;

/** Compare two versions as semver does (a pre-release comes before its release). */
export function compareVersions(a: string, b: string): number {
  for (const v of [a, b]) if (!isVersion(v)) throw new Error(`Not a version: ${v}`);
  return compare(a, b);
}

/**
 * News for whoever runs this process (the desktop app updates itself on it):
 * 'newer', when a device of a workspace speaks a newer protocol than this one
 * (PROTOCOL), so this kuraa is out of date.
 */
export const versionNews = new EventEmitter();

/** The version of kuraa this process runs, as released (setKuraaVersion); null: not a release (pnpm dev, tests). */
let ownVersion: string | null = null;
/** The release this process runs (setKuraaVersion), or null: shown beside the other devices' (0155). */
export const kuraaVersion = (): string | null => ownVersion;

/**
 * Say which version of kuraa this is (the desktop app's, a release's: 0099), in
 * hellos: a device that runs an older one then knows a newer one is out. Not a
 * version (`dev`), said not.
 */
export function setKuraaVersion(version: string | null): void {
  ownVersion = version && isVersion(version) ? version : null;
}

/** Whether this process puts each release in place itself (a server run with --auto-update, 0284). */
let selfUpdating = false;
/** Whether this process updates itself to each release (setUpdatesItself): said in hellos, so devices do not warn of it (0293). */
export const updatesItself = (): boolean => selfUpdating;

/** Say that this process updates itself to each release (a server with --auto-update: cli.ts), or not. */
export function setUpdatesItself(on: boolean): void {
  selfUpdating = on;
}

/** When a newer release, or protocol, was last told of (versionNews): once an hour at most, whatever devices say. */
let releaseToldAt = 0;
let protocolToldAt = 0;
const NEWS_MS = 3600_000;

/** A device known to be in a workspace said which release it runs (its hello): told, if newer than this one's (node.ts, heard). */
export function heardRelease(version: unknown): void {
  if (ownVersion && typeof version === 'string' && isVersion(version) && compareVersions(version, ownVersion) > 0 && Date.now() - releaseToldAt > NEWS_MS) {
    releaseToldAt = Date.now();
    versionNews.emit('release', version);
  }
}

let dataToldAt = 0;

/**
 * This device's data was written by a newer Kuraa than this one (0644: newerData.ts): told as 'newer', so whoever runs
 * this process looks for its update at once (the desktop app's shell, a server updating itself). Once an hour at most.
 */
export function heardNewerData(): void {
  if (Date.now() - dataToldAt > NEWS_MS) {
    dataToldAt = Date.now();
    versionNews.emit('newer');
  }
}

/** A device known to be in workspace `workspace` speaks a newer protocol than this one (node.ts, heard): told. */
export function heardNewerProtocol(protocol: number, workspace: string): void {
  if (Date.now() - protocolToldAt > NEWS_MS) {
    protocolToldAt = Date.now();
    // With the protocol it speaks and the workspace it is in.
    versionNews.emit('newer', protocol, workspace);
  }
}
