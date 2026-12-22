// The channel the sync core gives for data each device keeps of its own (0319, 0601 §5 step 5): refs of each device's
// under `refs/kuraa/data/<channel>/<device key>`, said to the other devices beside the branches and fetched apart from
// them, and messages as they happen on a link's data channel (link.ts). What goes on it, and what is taken of what
// comes, is the host's (deviceData.ts: its components' shelves), given to the peer layer as PeerData; a host without
// it gives none, and its devices say no data refs and take none.
import { FEATURE_ID_PATTERN } from '@kuraa-writer/kernel/points';
import type { Repository } from '../repository.js';
import { isHexKey } from './shapes.js';
import type { SigningKey } from '../signer.js';

/** Each device's data for each channel: `refs/kuraa/data/<channel>/<device key>`. */
export const DATA = 'refs/kuraa/data/';
/** Where a fetch from a device puts the data refs it has, before they are checked and taken. */
export const fetchedFrom = (remote: string) => `refs/kuraa/fetched/${remote}/`;
/** The refspec that fetches them. */
export const dataRefspec = (remote: string) => `+${DATA}*:${fetchedFrom(remote)}*`;

/** A channel's name, as a pattern: a component's id (feature-kit's FEATURE_ID), its shelf's. */
export const CHANNEL_NAME = FEATURE_ID_PATTERN;
const CHANNEL = new RegExp(`^${CHANNEL_NAME}$`);

/** A message sent as it happens: its fields as JSON, and bytes beside them. */
export interface LiveFrame {
  meta: { [key: string]: unknown };
  data: Uint8Array[];
}

/** The data refs a repository has: `<channel>/<device key>` → commit. */
export async function dataRefs(git: Repository): Promise<Record<string, string>> {
  const refs: Record<string, string> = {};
  for (const { name, oid } of await git.refs(DATA)) {
    const [id, key, ...rest] = name.slice(DATA.length).split('/');
    if (id && CHANNEL.test(id) && key && isHexKey(key) && !rest.length) refs[`${id}/${key}`] = oid;
  }
  return refs;
}

/** Whose a device is (host-kit's DeviceWhose, 0978): its person's identity ID and name, and the paths asked they may change. */
export interface DeviceWhose {
  person: string;
  name: string;
  mayChange: string[];
}

/** What the peer layer gives the host's device data while it syncs: the channel, and what it knows of the devices. */
export interface DataChannel {
  /** This device's key. */
  myKey: string;
  /** The key this device's commits are signed with. */
  signing: () => Promise<SigningKey>;
  /** The workspace's devices: key and name. */
  members: () => Promise<{ key: string; name: string }[]>;
  /** The signing key a device says it signs with (hex), or null if it has not said. */
  signerOf: (device: string) => Promise<string | null>;
  /** Whose a device is, and which of `paths` its person may change (DeviceDataShelf.whose, 0978); null where no one's known. */
  whose: (device: string, paths: readonly string[]) => Promise<DeviceWhose | null>;
  /** This device's data refs, or what it took of others', changed: tell the other devices. */
  announce: () => void;
  /** Send the connected devices a channel's message as it happens: to those with `path` open, or, with null, to every one. */
  live: (channel: string, frame: LiveFrame, path: string | null) => void;
  /** Send one connected device a channel's message; whether it could go. */
  liveTo: (channel: string, frame: LiveFrame, device: string) => boolean;
  log: (m: string) => void;
}

/** What the peer layer asks of the host's device data, which it is given made (Peers' `data`). */
export interface PeerData {
  /** Whether fetching from a device that says it has these data refs would bring any this device lacks. */
  lacks(theirs: Record<string, string> | null): Promise<boolean>;
  /**
   * Take the data refs just fetched from a device (`remote`, key `from`): under `fetchedFrom(remote)`, or `at` (0757: a
   * log's of the everyone-space, taken from its sealed packs; `remote` then names it in the log).
   */
  adopt(remote: string, from: string, at?: string): Promise<void>;
  /** A message a connected device sent as it happened, on a channel. */
  receive(from: string, channel: string, frame: LiveFrame): Promise<void>;
  /** A connected device opened a document here. */
  opened(key: string, path: string): void;
  /** A connected device went away. */
  disconnected(key: string): void;
  /** Syncing stopped: nothing more comes or goes on the channel. */
  close(): void;
}
