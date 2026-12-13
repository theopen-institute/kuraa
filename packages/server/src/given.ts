// Workspaces a server gives the people whose identities it keeps (docs/decisions/0698): each by a rule its owner or an
// admin set (addresses at domains, or addresses named; an invitation adds its address), with links for one person each
// that an admin of the workspace made and handed it, kept in `given.json` in its folder.
//
// - A person whose address the rule takes, asking from a device of theirs the server vouched for, is given one of the
//   links, bound to that device's signing key (invite.ts, boundTo): only that key can join by it, so the link is no use
//   to anyone it is shown to, and the server lets them in by it as by any link for one person (0112). Each person keeps
//   the link they were given until they are in.
// - Someone in the workspace already is told so, and given no link.
// - The links are an admin's, made on their computer: a server makes none (it is no admin). Their app hands it more as
//   they are used (hub-givenLinks.ts), and takes back those left when the workspace is no longer given.
// - `kept`: the person may not leave it from their app while their identity is kept here (their app refuses).
// - Asked with `wait`, the answer is held until it changes (or the wait ends): a person's app hears of a workspace given
//   them, or of links handed for it once none were left, at once; an admin's, of links used, so it hands more at once.
// - Each change made in turn (`inTurn`), so a link is never handed to two people, nor put back once handed (0702, low).
// - A link the workspace refused (used, or revoked), as the person's app says (`failed`), is dropped and another handed:
//   at most REPLACED_MOST for a person, so no one can spend a workspace's links by saying so.
// - Given to addresses newly (a rule made, or widened), those with an account here are told by mail (`told`).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { linkBoundTo, readInviteLink, writePrivate, type ServerGivenShown, type ServerPerson } from '@kuraa-writer/host';

/** A workspace given, as kept. */
export interface GivenRule {
  workspace: string;
  name: string;
  /** Addresses at these domains, and these addresses, are given it. */
  domains: string[];
  emails: string[];
  /** Its people may not leave it from their app while their identity is kept here. */
  kept: boolean;
  by: ServerPerson;
  made: number;
  /** Links for one person each, not yet given anyone (with their key's secret half: as readable as the server's keys). */
  links: string[];
  /** The link each person (their identity's id) was given, until they are in. */
  handed: Record<string, string>;
  /** How many links each person's app said were refused, each replaced (at most REPLACED_MOST), until they are in. */
  replaced?: Record<string, number>;
}

/** A workspace given to a person, as their app is told it: a link bound to their device, or that they are in. */
export interface GivenToYou {
  workspace: string;
  name: string;
  kept: boolean;
  /** In it already, as this server's copy of it says. */
  member?: true;
  /** No link left for them now: asked again later, once an admin's app has handed more. */
  waiting?: true;
  link?: string;
}

/** The most links a workspace given keeps waiting; the most workspaces given; the most addresses and domains in a rule. */
export const LINKS_MOST = 50;
const GIVEN_MOST = 500;
const NAMED_MOST = 2000;
/** The most links refused replaced for a person, in a workspace given. */
export const REPLACED_MOST = 3;

const DOMAIN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+$/;

export class GivenRefused extends Error {}

const domainOf = (email: string) => email.slice(email.lastIndexOf('@') + 1);

/** The links waiting, with those handed it added: not one given someone already, nor one twice; at most LINKS_MOST. */
const fresh = (rule: GivenRule | undefined, links: string[]): string[] => {
  const handed = new Set(Object.values(rule?.handed ?? {}));
  return [...new Set([...(rule?.links ?? []), ...links])].filter((l) => !handed.has(l)).slice(-LINKS_MOST);
};

/** The longest an answer is held for a change (`wait`): the app asks again as it ends. */
export const GIVEN_WAIT_MOST = 20 * 60_000;

/** What an answer said, in a word: asked again with it (`since`), the answer is held until it would say otherwise. */
export const givenDigest = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 32);

/** Who is waiting for a change: the people given workspaces (a rule, its links); the admins handing links (their use). */
type Waiting = 'people' | 'admins';

/** A workspace given to addresses newly (0698): `takes`, whether an address is given it now and was not before. */
export interface GivenNewly {
  workspace: string;
  name: string;
  kept: boolean;
  by: string;
  takes(email: string): boolean;
}

export interface GivenOptions {
  file: string;
  now?: () => number;
  log?: (m: string) => void;
  /** A workspace given to addresses newly: those with an account here told by mail. */
  told?: (g: GivenNewly) => void;
}

export class GivenWorkspaces {
  private kept: Promise<Record<string, GivenRule>> | null = null;
  /** The last change asked for: each waits for those before it, so none reads a rule another is changing. */
  private turn: Promise<unknown> = Promise.resolve();
  private readonly waiting: Record<Waiting, Set<() => void>> = { people: new Set(), admins: new Set() };

  constructor(private readonly o: GivenOptions) {}

  /** Those waiting for a change of this kind told of one (each asks again what it now is). */
  private wake(...who: Waiting[]): void {
    for (const w of who) {
      const now = [...this.waiting[w]];
      this.waiting[w].clear();
      for (const f of now) f();
    }
  }

  /** Until a change of this kind, or `ms`, or `signal`; `stop` to wait no more. */
  private changeFor(who: Waiting, ms: number, signal?: AbortSignal): { changed: Promise<void>; stop(): void } {
    let stop = () => undefined as void;
    const changed = new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.waiting[who].delete(done);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      timer.unref?.();
      this.waiting[who].add(done);
      signal?.addEventListener('abort', done);
      stop = done;
    });
    return { changed, stop };
  }

  /**
   * `answer` now; or, where it would say what `since` says, once it says otherwise (as a change of this kind is made), or
   * when the wait ends, whichever comes first. With its digest, to be asked with next.
   */
  private async held<T>(who: Waiting, answer: () => Promise<T>, o: { since?: unknown; wait?: unknown; signal?: AbortSignal }): Promise<{ v: T; digest: string }> {
    const wait = typeof o.wait === 'number' && o.wait > 0 ? Math.min(o.wait, GIVEN_WAIT_MOST) : 0;
    const until = this.now() + wait;
    for (;;) {
      // Waiting from before it is asked: a change made while it is worked out is not missed.
      const w = wait ? this.changeFor(who, Math.max(0, until - this.now()), o.signal) : null;
      const v = await answer();
      const digest = givenDigest(v);
      if (!w || digest !== o.since || this.now() >= until || o.signal?.aborted) {
        w?.stop();
        return { v, digest };
      }
      await w.changed;
    }
  }

  /** The workspaces given to a person (forPerson), held until they change where `since` says them already. */
  forPersonHeld(person: string, email: string, signer: string, member: (workspace: string) => Promise<boolean>, o: { since?: unknown; wait?: unknown; signal?: AbortSignal } = {}): Promise<{ v: GivenToYou[]; digest: string }> {
    return this.held('people', () => this.forPerson(person, email, signer, member), o);
  }

  /**
   * Any answer for a person, held as theirs is (forPersonHeld): with the workspaces given them, what else they are told
   * with it (0699: what the server sets for them), so that a change of either answers.
   */
  heldForPerson<T>(answer: () => Promise<T>, o: { since?: unknown; wait?: unknown; signal?: AbortSignal } = {}): Promise<{ v: T; digest: string }> {
    return this.held('people', answer, o);
  }

  /** Something its people are told changed (0699: what it sets for them): those waiting answered. */
  changed(): void {
    this.wake('people');
  }

  /** The workspaces given (list), held until they change where `since` says them already: as links are used, for their admins. */
  listHeld(o: { since?: unknown; wait?: unknown; signal?: AbortSignal } = {}): Promise<{ v: ServerGivenShown[]; digest: string }> {
    return this.held('admins', () => this.list(), o);
  }

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  /** `fn` once every change asked for before it is done. */
  private inTurn<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.turn.then(fn);
    this.turn = p.catch(() => undefined);
    return p;
  }

  private load(): Promise<Record<string, GivenRule>> {
    this.kept ??= (async () => {
      try {
        const v = JSON.parse(await readFile(this.o.file, 'utf8')) as { given?: Record<string, GivenRule> };
        return v.given ?? {};
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
        throw new Error(`The workspaces given, kept in ${this.o.file}, could not be read: ${(e as Error).message}`, { cause: e });
      }
    })();
    return this.kept;
  }

  private async save(): Promise<void> {
    await writePrivate(this.o.file, JSON.stringify({ given: await this.load() }));
  }

  /** Links an admin made, checked: for one person, for the workspace (each the same), as a member, with a key of their own, not expired. */
  private async checked(links: unknown, workspace?: string): Promise<{ workspace: string; links: string[] }> {
    if (!Array.isArray(links) || !links.length || links.length > LINKS_MOST) throw new GivenRefused(`From 1 to ${LINKS_MOST} links`);
    let ws = workspace;
    const out: string[] = [];
    for (const raw of links) {
      const l = typeof raw === 'string' ? await readInviteLink(raw).catch(() => null) : null;
      if (!l) throw new GivenRefused('That is not an invite link');
      if (!l.once || l.grant?.role !== 'member' || !l.grant.linkKey || !l.linkSecret) throw new GivenRefused('A workspace is given by links for one person each, as a member, made by Kuraa now');
      if (l.expires && l.expires < this.now() + 24 * 3600_000) throw new GivenRefused('That link ends too soon');
      ws ??= l.workspace.id;
      if (l.workspace.id !== ws) throw new GivenRefused('Those links are for another workspace');
      out.push((raw as string).trim());
    }
    return { workspace: ws!, links: out };
  }

  /** Whom a rule gives it to, checked: domains and addresses, lower case, each once. */
  private static whom(domains: unknown, emails: unknown): { domains: string[]; emails: string[] } {
    const list = (v: unknown, ok: RegExp, what: string) => {
      if (v === undefined) return [];
      if (!Array.isArray(v) || v.length > NAMED_MOST) throw new GivenRefused(`At most ${NAMED_MOST} ${what}`);
      const out = v.map((x) => (typeof x === 'string' ? x.trim().toLowerCase().replace(/^@/, '') : ''));
      const bad = out.find((x) => !ok.test(x));
      if (bad !== undefined) throw new GivenRefused(`Not ${what === 'domains' ? 'a domain' : 'an address'}: ${bad || '(empty)'}`);
      return [...new Set(out)];
    };
    return { domains: list(domains, DOMAIN, 'domains'), emails: list(emails, EMAIL, 'addresses') };
  }

  /**
   * A workspace given (by its server's owner or an admin, an admin of the workspace): to addresses at `domains` and the
   * addresses named, with links for one person each. Given again, its rule replaced and its links added to.
   */
  async give(r: { name?: unknown; domains?: unknown; emails?: unknown; kept?: unknown; links?: unknown }, by: ServerPerson): Promise<ServerGivenShown> {
    const { workspace, links } = await this.checked(r.links);
    const whom = GivenWorkspaces.whom(r.domains, r.emails);
    return this.inTurn(() => this.giveNow(r, by, workspace, links, whom));
  }

  private async giveNow(r: { name?: unknown; kept?: unknown }, by: ServerPerson, workspace: string, links: string[], whom: { domains: string[]; emails: string[] }): Promise<ServerGivenShown> {
    const all = await this.load();
    if (!all[workspace] && Object.keys(all).length >= GIVEN_MOST) throw new GivenRefused(`At most ${GIVEN_MOST} workspaces given`);
    const before = all[workspace];
    const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 200) : (before?.name ?? 'Workspace');
    all[workspace] = {
      workspace, name, ...whom, kept: r.kept === true, by: { id: by.id, name: by.name.slice(0, 200) }, made: before?.made ?? this.now(),
      links: fresh(before, links), handed: before?.handed ?? {}, ...(before?.replaced ? { replaced: before.replaced } : {}),
    };
    await this.save();
    this.o.log?.(`given: ${name} given by ${by.name}${whom.domains.length ? ` to addresses at ${whom.domains.join(', ')}` : ''}${whom.emails.length ? `${whom.domains.length ? ' and' : ''} to ${whom.emails.length} address(es)` : ''}${r.kept === true ? ', kept' : ''}`);
    this.wake('people', 'admins');
    const now = all[workspace]!;
    const takes = (rule: GivenRule | undefined, email: string) => !!rule && (rule.emails.includes(email) || rule.domains.includes(domainOf(email)));
    this.o.told?.({ workspace, name, kept: now.kept, by: now.by.name, takes: (email) => takes(now, email) && !takes(before, email) });
    return this.shown(now);
  }

  /** More links for a workspace given, as its admin's app hands them; at most LINKS_MOST waiting. */
  async addLinks(workspace: unknown, links: unknown): Promise<ServerGivenShown> {
    const given = typeof workspace === 'string' ? (await this.load())[workspace] : undefined;
    if (!given) throw new GivenRefused('That workspace is not given here');
    const more = await this.checked(links, given.workspace);
    return this.inTurn(async () => {
      // Read again in its turn: no longer given meanwhile, or changed.
      const rule = (await this.load())[given.workspace];
      if (!rule) throw new GivenRefused('That workspace is not given here');
      rule.links = fresh(rule, more.links);
      await this.save();
      this.wake('people', 'admins');
      return this.shown(rule);
    });
  }

  /** No longer given: the links not used yet said back (their ids), for the admin's app to take them back. */
  async ungive(workspace: unknown): Promise<{ links: string[] }> {
    const rule = await this.inTurn(async () => {
      const all = await this.load();
      const r = typeof workspace === 'string' ? all[workspace] : undefined;
      if (!r) return null;
      delete all[r.workspace];
      await this.save();
      this.wake('people', 'admins');
      this.o.log?.(`given: ${r.name} no longer given`);
      return r;
    });
    if (!rule) return { links: [] };
    const ids = await Promise.all([...rule.links, ...Object.values(rule.handed)].map((l) => readInviteLink(l).then((x) => x.id, () => null)));
    return { links: ids.filter((x): x is string => !!x) };
  }

  /** An address given the workspaces named (an invitation's, 0642), where they are given here. */
  async addEmail(workspaces: unknown, email: string): Promise<void> {
    if (!Array.isArray(workspaces) || !workspaces.length) return;
    await this.inTurn(async () => {
      const all = await this.load();
      let changed = false;
      for (const w of workspaces) {
        const rule = typeof w === 'string' ? all[w] : undefined;
        if (!rule || rule.emails.includes(email)) continue;
        if (rule.emails.length >= NAMED_MOST) throw new GivenRefused(`${rule.name} is given to ${NAMED_MOST} addresses already`);
        rule.emails.push(email);
        changed = true;
      }
      if (!changed) return;
      await this.save();
      this.wake('people', 'admins');
    });
  }

  /** The links that have not ended. */
  private async live(links: string[]): Promise<string[]> {
    const out: string[] = [];
    for (const raw of links) {
      const l = await readInviteLink(raw).catch(() => null);
      if (l && (!l.expires || l.expires > this.now())) out.push(raw);
    }
    return out;
  }

  private shown(r: GivenRule): ServerGivenShown {
    return { workspace: r.workspace, name: r.name, domains: r.domains, emails: r.emails, kept: r.kept, by: r.by, made: r.made, left: r.links.length, people: Object.keys(r.handed).length };
  }

  /** The workspaces given, for the server's owner and admins: never a link. */
  async list(): Promise<ServerGivenShown[]> {
    return Object.values(await this.load()).map((r) => this.shown(r)).sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * The workspaces given to a person, by their account's address, as a device of theirs asks (its signing key, which
   * the server vouched for): for each, that they are in (`member`, as this server's copy says), or a link bound to that
   * key, the one they were given before or a new one; or that none is left for now. Where their app says the link they
   * were given was refused (`failed`, the workspaces'), it is dropped and another handed, REPLACED_MOST times at most.
   */
  forPerson(person: string, email: string, signer: string, member: (workspace: string) => Promise<boolean>, failed: readonly string[] = []): Promise<GivenToYou[]> {
    return this.inTurn(() => this.forPersonNow(person, email, signer, member, failed));
  }

  private async forPersonNow(person: string, email: string, signer: string, member: (workspace: string) => Promise<boolean>, failed: readonly string[]): Promise<GivenToYou[]> {
    const all = await this.load();
    const out: GivenToYou[] = [];
    let changed = false;
    for (const r of Object.values(all)) {
      if (!r.emails.includes(email) && !r.domains.includes(domainOf(email))) continue;
      const said = { workspace: r.workspace, name: r.name, kept: r.kept };
      if (await member(r.workspace).catch(() => false)) {
        // In: the link they were given is no longer theirs to keep.
        if (r.handed[person] || r.replaced?.[person]) {
          delete r.handed[person];
          if (r.replaced) delete r.replaced[person];
          changed = true;
        }
        out.push({ ...said, member: true });
        continue;
      }
      // Those ended are no one's: dropped from those waiting, and one given that ended replaced.
      const live = await this.live(r.links);
      if (live.length !== r.links.length) {
        r.links = live;
        changed = true;
      }
      let link = r.handed[person];
      // Refused, their app says: dropped (no one's now), and another handed, so few times that no one spends them all.
      if (link && failed.includes(r.workspace) && (r.replaced?.[person] ?? 0) < REPLACED_MOST) {
        delete r.handed[person];
        (r.replaced ??= {})[person] = (r.replaced[person] ?? 0) + 1;
        link = undefined;
        changed = true;
      }
      if (link && !(await this.live([link])).length) {
        delete r.handed[person];
        link = undefined;
        changed = true;
      }
      if (!link) {
        link = r.links.shift();
        if (link) {
          r.handed[person] = link;
          changed = true;
        }
      }
      const bound = link ? await linkBoundTo(link, signer).catch(() => null) : null;
      out.push(bound ? { ...said, link: bound } : { ...said, waiting: true });
    }
    if (changed) {
      await this.save();
      // A link used, or one ended: its admins' apps hand more.
      this.wake('admins');
    }
    return out;
  }
}
