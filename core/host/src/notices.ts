// The hub's notices (0391; 0628): what the person may want to hear of while Kuraa is not in front, told as events
// (host-kit's `NOTICES`) to the listeners the features in use on this device contribute from their definitions: a
// notice said (by a feature, `ctx.notice`, or by the device's app: an update ready), a render or run of this device's
// that ended, the open workspaces' sync as the hub looked at it. The core names no component and decides nothing of
// what becomes a notification (which kinds are wanted, how long a render must take, when trouble has lasted, the words):
// the listener does, and shows it through the device's app (the platform's `notify`, which the core keeps) or tells its
// own page parts of the workspace where the host has no app (a browser's). Said and forgotten. Which kinds the person
// wants at all (1114 §7) is one of their settings, the core's to keep (`noticeKinds`): none of a kind not wanted is
// told, and the hub's list gives none.

/** What the core's own kinds are shown under, among the components' (1113 §4). */
export const CORE_KINDS_NAME = 'Kuraa';
import { contributionsAsNewest, CORE_NOTICE_KINDS, noticeKindAlways, noticeKindOn, NOTICES, servedHere, type FeatureSettings, type HostFeature, type Json, type NoticeEvent, type NoticeKindDeclared, type NoticeKindGroup, type NoticeListener, type NoticeWays } from '@kuraa-writer/host-kit';
import type { Platform } from '@kuraa-writer/platform-kit';
import { CORE_POINTS, manifestSchema } from './manifest-schema.js';
import type { YouSettings } from './you.js';

export interface NoticesOptions {
  /** The host halves the hub is given (`HubOptions.hosts.features`), with their manifests. */
  features: readonly HostFeature[];
  manifests: readonly unknown[];
  /** Whether a feature is in use on this device now (a device's as switched here, 0417 §10); false for every one on a server. */
  on(id: string): boolean;
  /**
   * Whether this device interrupts its person (1114 §7: *Notifications on this device*); absent: it does. Off, no
   * listener is told anything; which kinds are wanted is still asked, as the list stays.
   */
  interrupts?(): boolean;
  /** The device's platform, as its app offers it to the host. */
  platform: Platform;
  /** Whose they are, on a device several people are signed in on (0479): `SystemNotification.person`. */
  person?(): string;
  /** The person's settings, where the hub keeps them; null: none. */
  you(): Promise<YouSettings | null>;
  /** Tell a feature's page parts open on a workspace: false where none of its pages is open. */
  tellPages(workspace: string, feature: string, message: Json): boolean;
  log(message: string): void;
}

/** A feature's settings for the person, as their settings keep them: none where they keep none. */
function settingsOf(yours: YouSettings | null, id: string): FeatureSettings {
  const v = yours?.features?.[id];
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as FeatureSettings) : {};
}

export class Notices {
  /** The features that listen, whatever is on: those whose manifest names the point at a version served, and says they may tell the person. */
  private readonly all: { id: string; listener: NoticeListener }[];
  /** Every kind of notice declared (1113 §4): the core's, and those of the manifests the hub is given. */
  private readonly kinds = new Map<string, NoticeKindDeclared>(CORE_NOTICE_KINDS.map((k) => [k.id, k]));
  /** The kinds each component declares, with its name and the features it brings (one in use: its kinds are shown). */
  private readonly declared: { component: string; name: string; features: readonly string[]; kinds: NoticeKindDeclared[] }[] = [];

  constructor(private readonly o: NoticesOptions) {
    const named = new Map<string, { points: Record<string, string>; may: readonly string[] }>();
    for (const m of o.manifests) {
      const parsed = manifestSchema.safeParse(m);
      if (!parsed.success) continue;
      for (const id of parsed.data.brings?.features ?? []) named.set(id, { points: { ...parsed.data.uses, ...parsed.data.requires }, may: parsed.data.may ?? [] });
      const own: NoticeKindDeclared[] = [];
      for (const k of parsed.data.notices?.kinds ?? []) {
        if (this.kinds.has(k.id)) continue;
        const kind = { id: k.id, label: k.label, ...(k.off ? { off: true } : {}) };
        this.kinds.set(k.id, kind);
        own.push(kind);
      }
      if (own.length) this.declared.push({ component: parsed.data.id, name: parsed.data.label ?? parsed.data.id, features: parsed.data.brings?.features ?? [], kinds: own });
    }
    this.all = [];
    for (const f of o.features) {
      // One written for an older major still served, wrapped into the newest's contract (0434 §4).
      for (const c of contributionsAsNewest(CORE_POINTS, f.contributes)) {
        if (c.point.id !== NOTICES.id || c.opened) continue;
        const asked = named.get(f.id)?.points[NOTICES.id];
        if (c.point.version !== NOTICES.version || !servedHere(CORE_POINTS, NOTICES.id, asked)) {
          o.log(`the feature ${f.id} listens to ${NOTICES.id}, ${asked ? `at ${asked}, which this host does not serve` : 'which its manifest does not name'}: passed over`);
          continue;
        }
        if (!named.get(f.id)?.may.includes('notify')) {
          o.log(`the feature ${f.id} listens to ${NOTICES.id} without its manifest saying it may tell the person ("may": ["notify"]): passed over`);
          continue;
        }
        const listener = c.contribution as NoticeListener;
        if (typeof listener?.heard !== 'function') throw new Error(`The feature ${f.id}: what it contributes to ${NOTICES.id} has no heard(event, ways).`);
        this.all.push({ id: f.id, listener });
      }
    }
  }

  /** Whether any feature in use on the device listens now: where none does, the hub looks for nothing to tell. */
  get listening(): boolean {
    return this.o.interrupts?.() !== false && this.all.some((l) => this.o.on(l.id));
  }

  /** What a listener may do, and whose it is; the person's settings read through `yours`, once for those who ask together. */
  private ways(id: string, yours: () => Promise<YouSettings | null>): NoticeWays {
    const person = this.o.person?.();
    return {
      ...(person ? { person } : {}),
      settings: async () => settingsOf(await yours(), id),
      notify: this.o.platform.get('notify') ?? null,
      tellPages: (workspace, message) => this.o.tellPages(workspace, id, message),
      log: (m) => this.o.log(`${id}: ${m}`),
    };
  }

  /**
   * The kinds the person may turn off (1113 §4; 1114 §7), as their switches are grouped: the core's, then each
   * component's that has a feature in use on the device, by its name. Not what needs the person, which is never off.
   */
  groups(): NoticeKindGroup[] {
    const core = CORE_NOTICE_KINDS.filter((k) => !noticeKindAlways(k.id)).map((k) => ({ ...k }));
    const theirs = this.declared.filter((d) => d.features.some((id) => this.o.on(id))).map((d) => ({ component: d.component, name: d.name, kinds: d.kinds.map((k) => ({ ...k })) }));
    return [{ component: null, name: CORE_KINDS_NAME, kinds: core }, ...theirs.sort((a, b) => a.name.localeCompare(b.name))];
  }

  /**
   * Which of these kinds the person wants at all (1114 §7), as their settings say (`noticeKinds`), each as declared
   * where they say nothing; what needs the person, always.
   */
  async wanted(kinds: Iterable<string>, read: () => Promise<YouSettings | null> = () => this.o.you().catch(() => null)): Promise<Set<string>> {
    const out = new Set(kinds);
    if (![...out].some((id) => !noticeKindAlways(id))) return out;
    const yours = (this.yours = await read());
    for (const id of [...out]) if (!this.wantedBy(yours, id)) out.delete(id);
    return out;
  }

  /** The person's settings as last read (`refresh`, and each telling): undefined until the first reading. */
  private yours: YouSettings | null | undefined;

  /** Whether the person's settings have been read: before, every kind is as declared. */
  get known(): boolean {
    return this.yours !== undefined;
  }

  /** The person's settings read again: as the hub starts, and as they change. */
  refresh(): Promise<void> {
    const turn = ++this.readings;
    const reading = (async () => {
      const yours = await this.o.you().catch(() => null);
      // The latest reading's alone: one begun earlier may end later.
      if (turn === this.readings) this.yours = yours;
    })();
    this.reading = reading;
    return reading;
  }

  /** The reading under way, or the last: awaited by who gives the list, so that a change just made is in it. */
  reading: Promise<void> | null = null;
  private readings = 0;

  /** Whether the person wants a kind at all, as their settings were last read: what the list keeps and gives goes by this, with nothing to wait for. */
  wants(kind: string): boolean {
    return this.wantedBy(this.yours ?? null, kind);
  }

  private wantedBy(yours: YouSettings | null, id: string): boolean {
    if (noticeKindAlways(id)) return true;
    const said = yours?.noticeKinds?.[id];
    if (typeof said === 'boolean') return said;
    // TRANSITION(1114, until 0.42): the switch as System notifications kept it, among its own settings for you, where
    // the person has said nothing of the kind since: off there, off still.
    if (settingsOf(yours, 'notifications')[id] === false) return false;
    return noticeKindOn(null, id, this.kinds.get(id));
  }

  /** The kind an event would be told as: a notice's own, a render's or a run's end. */
  private kindOf(event: Exclude<NoticeEvent, { kind: 'over' }>): string {
    return event.kind === 'said' ? String((event.notice as { kind?: unknown } | null)?.kind) : event.kind;
  }

  /** Tell every listener in use of an event, one after another; what one throws is logged. */
  tell(said: NoticeEvent): Promise<void> {
    // One at a time, in the order asked: what is said and what is taken away again do not overtake each other.
    const told = this.telling.then(() => this.tellNow(said));
    this.telling = told.catch(() => undefined);
    return told;
  }

  private telling: Promise<void> = Promise.resolve();

  private async tellNow(said: NoticeEvent): Promise<void> {
    // Taking away what was shown interrupts nobody.
    if (said.kind !== 'over' && this.o.interrupts?.() === false) return;
    const now = this.all.filter((l) => this.o.on(l.id));
    if (!now.length) return;
    // None of a kind the person turned off (1114 §7): the listeners decide the rest (how long, when, the words).
    // The person's settings read once for the event, here and where a listener asks.
    let yours: Promise<YouSettings | null> | undefined;
    const read = () => (yours ??= this.o.you().catch(() => null));
    const kind = said.kind === 'over' ? null : this.kindOf(said);
    if (kind !== null && !(await this.wanted([kind], read)).has(kind)) return;
    // A notice said, with its kind as declared (1113 §4), for the listener to read whether it is off until turned on.
    const declared = said.kind === 'said' ? this.kinds.get(String((said.notice as { kind?: unknown } | null)?.kind)) : undefined;
    const event: NoticeEvent = said.kind === 'said' && declared && !said.declared ? { ...said, declared } : said;
    for (const { id, listener } of now) {
      try {
        await listener.heard(event, this.ways(id, read));
      } catch (e) {
        this.o.log(`${id}: told of a notice: ${(e as Error).message}`);
      }
    }
  }
}
