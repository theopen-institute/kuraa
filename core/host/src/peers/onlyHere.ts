// A device's work that no other device is known to hold (0402: asked before a person's workspaces are removed from a
// device as they sign out): each branch, and each space's history, whose newest commit here is in no other device's as
// it last said it. Another device's branches are its tracking branches here (`refs/remotes/<device>/<branch>`, moved to
// what it says as it says it), and its spaces as fetched from it (`PEER_SPACES`), or as it says them while connected: one that
// holds what this device made is never fetched from (1010).
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { SPACES } from '../base/spaceRefs.js';
import { PEER_SPACES } from './transfer.js';

/**
 * Each of `heads` (this device's branches, by name) and of its spaces not held by another device: by branch, or
 * `space <id>/<branch>`. `said`: the spaces of each device connected, by `<id>/<branch>`, as it says them. `counts`:
 * which devices' holding counts, by their remote's name (1010: not those that leave with this one); none given, all.
 */
export async function onlyHere(git: Pick<Repository, 'refs' | 'isAncestor'>, heads: Record<string, string>, said: readonly Record<string, string>[] = [], counts: (remote: string) => boolean = () => true): Promise<string[]> {
  const tips = new Map<string, string[]>();
  const tip = (key: string, oid: string) => tips.set(key, [...(tips.get(key) ?? []), oid]);
  for (const { name, oid } of await git.refs('refs/remotes/')) {
    const m = /^refs\/remotes\/([^/]+)\/(.+)$/.exec(name);
    if (m && m[2] !== 'HEAD' && counts(m[1]!)) tip(m[2]!, oid);
  }
  for (const { name, oid } of await git.refs(PEER_SPACES)) {
    const m = /^([^/]+)\/([0-9a-f]{32})\/heads\/(.+)$/.exec(name.slice(PEER_SPACES.length));
    if (m && counts(m[1]!)) tip(`space ${m[2]}/${m[3]}`, oid);
  }
  for (const s of said) for (const [name, oid] of Object.entries(s)) tip(`space ${name}`, oid);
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

/** The same for a workspace not open (0402: someone's kept for them, forgotten): its branches as its folder has them. */
export async function onlyHereAt(dir: string): Promise<string[]> {
  const git = repositoryAt(dir);
  try {
    const heads: Record<string, string> = {};
    for (const { name, oid } of await git.refs('refs/heads/')) heads[name.slice('refs/heads/'.length)] = oid;
    return await onlyHere(git, heads);
  } finally {
    git.close();
  }
}
