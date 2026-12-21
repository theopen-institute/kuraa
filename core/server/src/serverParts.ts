// A server's own components (1001): the features whose manifest says `"scope": "server"`, each with a part for the
// server (`HostFeature.server`), made once as the server starts where whoever runs it has the component on (its settings'
// `components`, else its manifest's `onByDefault`, else off), and closed as it stops; opened and closed by the one pair
// every part is (part-lifetime.ts: a thenable, a throw and the limit on `close()` handled once). Made here alone, in the
// server's own process: a person's server device (serverDeviceProcess.ts) loads no server part, nor does any other host.
//
// A part's context holds nothing of a workspace or a person: its own folder under the server's data, its log, the
// network as its manifest says, its options (1001 §4: serverOptions.ts), clocks, and where the server's web side is.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { SPEND, type FeatureSettings } from '@kuraa-writer/feature-kit';
import { publisherOf, SERVER_REQUEST_KIND, SERVER_WHO, type HostFeature, type ServerContext, type ServerPart, type ServerRequest } from '@kuraa-writer/host-kit';
import { checkedFetch, closePart, featureProblem, manifestProblem, manifestSchema, openPart, partLife, scopeProblem, type PartLife } from '@kuraa-writer/host';
import { placeOf, routeProblem, type ContributedRoute } from './serverWeb.js';
import { optionsFor } from './serverOptions.js';

/** Components given to a server (1001): host halves, each with its manifest. */
export interface ServerComponents {
  features: readonly HostFeature[];
  manifests: readonly unknown[];
}

/** A server's feature, with its manifest (serverFeatures). */
export interface ServerFeature {
  feature: HostFeature;
  manifest: ReturnType<typeof manifestSchema.parse>;
}

/** A server part running, with its life (its clocks, and its context refusing once closed), and the routes taken of it. */
interface Running {
  feature: HostFeature;
  manifest: ServerFeature['manifest'];
  part: ServerPart;
  life: PartLife;
  routes: ContributedRoute[];
  /** The requests it answers (1001 §3: `server.requests`), by kind. */
  requests: Map<string, ServerRequest>;
}

export interface ServerPartsOptions {
  /** The server's folder: each part's own under it (`components/<id>/`). */
  data: string;
  /** Where its web side is, as a browser sees it; null where it has none. */
  address: string | null;
  /** Its components on or off by id, as its settings keep them (settings.ts, `components`). */
  on: { [id: string]: boolean };
  /**
   * Their options by id as its settings keep them now (settings.ts, `componentOptions`), read each time a part reads
   * its own, as whoever runs the server may change them meanwhile (1001 §4).
   */
  kept?: () => { [id: string]: FeatureSettings };
  /** Their options given on its command line (the wake relay's --push-key …), by id: they win over those kept. */
  given?: { [id: string]: FeatureSettings };
  log?: (m: string) => void;
}

/** The folder a server part keeps its own in (ServerContext.kept). */
export const serverPartFolder = (data: string, id: string) => join(data, 'components', id);

/**
 * Which of the components given are a server's, and why each other server's is not used: a manifest that says
 * `"scope": "server"`, that the manifest is one (manifestProblem), its host half as the contract says (featureProblem),
 * with a part for the server and nothing a server's feature does not have (scopeProblem).
 */
export function serverFeatures(given: ServerComponents, log: (m: string) => void = () => undefined): ServerFeature[] {
  const byFeature = new Map<string, ReturnType<typeof manifestSchema.parse>>();
  for (const m of given.manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (parsed.success) for (const id of parsed.data.brings?.features ?? []) byFeature.set(id, parsed.data);
  }
  const out: ServerFeature[] = [];
  for (const f of given.features) {
    const m = byFeature.get(f.id);
    if (m?.scope !== 'server') continue;
    // Given by whoever starts the server (Kuraa's own, or named by them): an id of Kuraa's own taken as theirs to give.
    const why = manifestProblem(m, true) ?? featureProblem(f) ?? (f.server ? scopeProblem(f, 'server') : ': it says it is a server\'s ("scope": "server") but has no part for the server ("server")');
    if (why) {
      log(`components: ${f.id} not used${why.startsWith(':') ? why : `: ${why}`}`);
      continue;
    }
    out.push({ feature: f, manifest: m });
  }
  return out;
}

/** The server's own components' parts, while it runs (1001). */
export class ServerParts {
  private readonly running = new Map<string, Running>();
  private closed = false;

  constructor(private readonly o: ServerPartsOptions) {}

  private log(m: string): void {
    this.o.log?.(`components: ${m}`);
  }

  /** The ids of the parts running now (one that has not come yet among them). */
  ids(): string[] {
    return [...this.running.keys()];
  }

  /**
   * Each server's feature (serverFeatures) that is on here, its part made (at once, or as it comes: openPart). One whose
   * part fails to open said in the log; the rest go on.
   */
  async open(features: readonly ServerFeature[]): Promise<void> {
    const opening: Promise<void>[] = [];
    for (const { feature: f, manifest: m } of features) {
      const on = this.o.on[f.id] ?? m.onByDefault ?? false;
      if (!on) {
        this.log(`${f.id} is off here (its settings' "components" turn it on)`);
        continue;
      }
      if (this.running.has(f.id)) {
        this.log(`${f.id} given twice: the first used`);
        continue;
      }
      // Its options (1001 §4): what is set that it does not take said; one it requires that nothing set keeps it from
      // starting, said with how to set it.
      const made = this.optionsMade(f.id, m);
      for (const why of made.left) this.log(`${f.id}: an option left out: ${why}`);
      if (made.missing.length) {
        this.log(`${f.id} is on, but does not start until its ${made.missing.length > 1 ? 'options' : 'option'} ${made.missing.join(', ')} ${made.missing.length > 1 ? 'are' : 'is'} set (kuraa server components ${f.id} ${made.missing.map((n) => `${n}=…`).join(' ')})`);
        continue;
      }
      const life = partLife(() => SPEND, (line) => this.o.log?.(`${f.id}: ${line}`));
      const entry: Running = { feature: f, manifest: m, part: {}, life, routes: [], requests: new Map() };
      this.running.set(f.id, entry);
      const kept = serverPartFolder(this.o.data, f.id);
      await mkdir(kept, { recursive: true, mode: 0o700 });
      const ctx = this.contextFor(f, m, life, kept);
      opening.push(openPart<ServerPart>(() => f.server!(ctx), {
        maker: `${f.id}: server()`,
        log: (line) => this.log(line),
        wanted: () => this.running.get(f.id) === entry && !this.closed,
        take: (made) => {
          entry.part = made ?? {};
          entry.routes = this.routesOf(f.id, m, entry.part);
          entry.requests = this.requestsOf(f.id, m, entry.part);
          const answers = [...entry.routes.map((r) => `${r.route.def.method} /${r.place}`), ...[...entry.requests.values()].map((r) => `${r.kind} (asked by ${r.who === 'anyone' ? 'anyone' : r.who === 'account' ? 'anyone with an account' : `its ${r.who}`})`)];
          this.log(`${f.id} is on${answers.length ? `, answering ${answers.join(', ')}` : ''}`);
        },
        failed: (e) => {
          if (this.running.get(f.id) === entry) this.running.delete(f.id);
          life.end();
          this.log(`${f.id}: its part for the server could not start: ${e instanceof Error ? e.message : String(e)}`);
        },
      }));
    }
    await Promise.all(opening);
  }

  /**
   * The routes a part gives its web side (1001 §3: `server.web`) that are answered: only where its manifest names the
   * point (`requires` or `uses`) and may (`may`); each that is not one, says too little, or is at another's path or the
   * core's, said in the log and left out.
   */
  private routesOf(id: string, m: ServerFeature['manifest'], part: ServerPart): ContributedRoute[] {
    const given = part.routes ?? [];
    if (!given.length) return [];
    const named = m.requires?.['server.web'] ?? m.uses?.['server.web'];
    if (named === undefined || !(m.may ?? []).includes('server.web')) {
      this.log(`${id}: its routes are not answered: its manifest names "server.web" in "requires" and in "may"`);
      return [];
    }
    const taken = [...this.running.values()].flatMap((r) => r.routes);
    const out: ContributedRoute[] = [];
    for (const route of given) {
      const why = routeProblem(id, route, isKuraasOwn(id), [...taken, ...out]);
      if (why) this.log(`${id}: a route not answered: ${why}`);
      else out.push({ feature: id, route, place: placeOf(id, route) });
    }
    return out;
  }

  /**
   * The requests a part answers (1001 §3: `server.requests`), by kind: only where its manifest names the point
   * (`requires` or `uses`) and may (`may`); one with no kind, a kind given twice, no one who may ask or no answer, said in
   * the log and left out.
   */
  private requestsOf(id: string, m: ServerFeature['manifest'], part: ServerPart): Map<string, ServerRequest> {
    const out = new Map<string, ServerRequest>();
    const given = part.requests ?? [];
    if (!given.length) return out;
    const named = m.requires?.['server.requests'] ?? m.uses?.['server.requests'];
    if (named === undefined || !(m.may ?? []).includes('server.requests')) {
      this.log(`${id}: its requests are not answered: its manifest names "server.requests" in "requires" and in "may"`);
      return out;
    }
    for (const r of given) {
      const kind = (r as Partial<ServerRequest> | null)?.kind;
      const why = typeof kind !== 'string' || !SERVER_REQUEST_KIND.test(kind) ? `its kind is lowercase words, digits and dashes, not ${JSON.stringify(kind)}`
        : out.has(kind) ? `${kind} is given twice: the first answered`
        : !SERVER_WHO.includes(r.who) ? `${kind} does not say who may ask it ("who": ${SERVER_WHO.map((w) => `"${w}"`).join(', ')})`
        : typeof r.answer !== 'function' ? `${kind} has no answer` : null;
      if (why) this.log(`${id}: a request not answered: ${why}`);
      else out.set(kind!, r);
    }
    return out;
  }

  /** A component's options as its part is given them now, by its manifest's schema (1001 §4). */
  private optionsMade(id: string, m: ServerFeature['manifest']) {
    return optionsFor(m.options, this.o.kept?.()[id], this.o.given?.[id]);
  }

  /** The options of a part running, as it is given them now (1001 §4); null where none of that id runs. */
  options(id: string): FeatureSettings | null {
    const r = this.running.get(id);
    return r && !this.closed ? this.optionsMade(id, r.manifest).options : null;
  }

  /** The request of that kind a part running answers (1001 §3); undefined where none does. */
  request(feature: string, kind: string): ServerRequest | undefined {
    if (this.closed) return undefined;
    return this.running.get(feature)?.requests.get(kind);
  }

  /** The routes of every part running, in the order they opened (1001 §3), for the web side's table. */
  routes(): ContributedRoute[] {
    return [...this.running.values()].flatMap((r) => r.routes);
  }

  /** What a part is given (1001 §1): its folder, log, network, options, clocks and the server's address; no more. */
  private contextFor(f: HostFeature, m: ReturnType<typeof manifestSchema.parse>, life: PartLife, kept: string): ServerContext {
    const may = m.may ?? [];
    const fetch = checkedFetch({ id: f.id, may: () => may.includes('network'), hosts: () => m.hosts ?? [] });
    return {
      id: f.id,
      log: (message) => this.o.log?.(`${f.id}: ${message}`),
      kept,
      // Its options (1001 §4), as set now: read again as they change.
      options: (): FeatureSettings => this.optionsMade(f.id, m).options,
      every: (o) => life.sched.every(o),
      fetch: async (input, init) => {
        life.live();
        return fetch(input, init);
      },
      address: this.o.address,
    };
  }

  /** Every part closed (as the server stops), each waited for no longer than the limit, then its context refusing. */
  async close(): Promise<void> {
    this.closed = true;
    for (const [id, { part, life }] of this.running) {
      life.closing();
      await closePart(part, (why) => this.log(`${id}: its part for the server did not close cleanly: ${why}`));
      life.end();
    }
    this.running.clear();
  }
}

/** Whether an id is one of Kuraa's own (no publisher): as manifestProblem lets only Kuraa's own take one. */
export const isKuraasOwn = (id: string) => publisherOf(id) === null;
