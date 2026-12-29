// A device's work that no other device is known to hold (0402: asked before a person's workspaces are removed from a
// device as they sign out): each branch, and each space's history, whose newest commit here is in no other device's as
// it last said it. Another device's branches are its tracking branches here (`refs/remotes/<device>/<branch>`, moved to
// what it says as it says it), and its spaces as fetched from it (`PEER_SPACES`), or as it says them while connected: one that
// holds what this device made is never fetched from. A device that let past versions of large files go (0756) holds none
// of it whole, however far its branches are (1091): it let each go because another had it, which may be this one.
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { inState, stateDirIn } from '../base/stateFolder.js';
import { SPACES } from '../base/spaceRefs.js';
import { WorkspaceConfig, type Member } from './config.js';
import { hintsAt } from './hints.js';
import type { Offer } from './offers.js';
import { PEER_SPACES } from './transfer.js';

/** The devices, by their remotes' names, that last said they let past versions go (`letGo`, 0771). */
export const letGoAmong = (devices: readonly Member[], offersOf: (key: string) => { offers: Offer[] } | null | undefined): Set<string> =>
  new Set(devices.filter((d) => offersOf(d.key)?.offers.some((o) => o.work === 'letGo')).map((d) => d.name));

/**
 * Each of `heads` (this device's branches, by name) and of its spaces not held by another device: by branch, or
 * `space <id>/<branch>`. `said`: the spaces of each device connected, by `<id>/<branch>`, as it says them. `letGo`: the
 * devices that hold no history whole (letGoAmong).
 */
export async function onlyHere(git: Pick<Repository, 'refs' | 'isAncestor'>, heads: Record<string, string>, o: { said?: readonly Record<string, string>[]; letGo?: ReadonlySet<string> } = {}): Promise<string[]> {
  const tips = new Map<string, string[]>();
  const tip = (key: string, oid: string) => tips.set(key, [...(tips.get(key) ?? []), oid]);
  for (const { name, oid } of await git.refs('refs/remotes/')) {
    const m = /^refs\/remotes\/([^/]+)\/(.+)$/.exec(name);
    if (m && m[2] !== 'HEAD' && !o.letGo?.has(m[1]!)) tip(m[2]!, oid);
  }
  for (const { name, oid } of await git.refs(PEER_SPACES)) {
    const m = /^([^/]+)\/([0-9a-f]{32})\/heads\/(.+)$/.exec(name.slice(PEER_SPACES.length));
    if (m && !o.letGo?.has(m[1]!)) tip(`space ${m[2]}/${m[3]}`, oid);
  }
  for (const s of o.said ?? []) for (const [name, oid] of Object.entries(s)) tip(`space ${name}`, oid);
  const mine: [string, string][] = Object.entries(heads);
  for (const { name, oid } of await git.refs(SPACES)) {
    const m = /^([0-9a-f]{32})\/heads\/(.+)$/.exec(name.slice(SPACES.length));
    if (m) mine.push([`space ${m[1]}/${m[2]}`, oid]);
  }
  const out: string[] = [];
  for (const [key, oid] of mine) {
    let held = false;
    for (const t of tips.get(key) ?? []) {
      if (t === oid || (await git.isAncestor(oid, t))) {
        held = true;
        break;
      }
    }
    if (!held) out.push(key);
  }
  return out;
}

/** The same for a workspace not open (0402: someone's kept for them, forgotten): its branches as its folder has them, and what its devices last said. */
export async function onlyHereAt(dir: string): Promise<string[]> {
  const git = repositoryAt(dir);
  try {
    const heads: Record<string, string> = {};
    for (const { name, oid } of await git.refs('refs/heads/')) heads[name.slice('refs/heads/'.length)] = oid;
    const state = stateDirIn(await git.gitDir());
    const { offers } = await hintsAt(inState(state, 'hints.json'));
    return await onlyHere(git, heads, { letGo: letGoAmong(await new WorkspaceConfig(git, state).remotes(), (key) => offers[key]) });
  } finally {
    git.close();
  }
}
