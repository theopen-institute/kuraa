// Read aloud's part for the person (0427 §4): the broker of voices. It reads the voice sources its providers contribute
// (`read-aloud.voices`: Kokoro, the cloud services, each from a provider's person part, with the provider's own
// credential and downloads), and offers them to its own workspace part (`read-aloud.speech`), whose routes the player
// asks. What it holds, once for the person and every workspace:
//
// - what the person said yes to, for each workspace, of the sources that send its text away: kept beside their keys
//   (`kept('consent/<the workspace, hashed>')`, by its first commit, so the same in every copy of it), never in a
//   workspace; moved there once by the core from where the core kept it before;
// - each source's state as the player shows it: whether it can speak, what it would fetch first (its downloads, read
//   from the core), whose account its credential reaches;
// - saying nothing with a source that sends the text away before the person's yes for that workspace, nor with one
//   whose credential is not entered.
//
// The system's voices are the page's (`platform.speech`): the player reads with them beside these, and with them alone
// where this part runs with no provider (a phone, whose host runs no Kokoro; a server device).
import { createHash } from 'node:crypto';
import { offer, type Json, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { passageOf, SPEECH, VOICES, type Speech, type VoiceInfo, type VoiceSource, type VoiceSourceState } from './contract.js';

/** A failure carrying the status a route says it with (saidAs, in ./index.ts). */
class Refused extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** The name its consent for one workspace is kept by: the workspace's first commit, hashed. */
export const consentName = (workspace: string): string => `consent/${createHash('sha256').update(workspace).digest('hex').slice(0, 24)}`;

/** The sources said yes to, as kept. */
const sourcesIn = (v: Json | null): string[] => {
  const s = (v as { sources?: unknown } | null)?.sources;
  return Array.isArray(s) ? s.filter((x): x is string => typeof x === 'string') : [];
};

/** The part, as the person's Kuraa starts it. */
export function readAloudPart(ctx: PersonContext): PersonPart {
  /** Consents changed one at a time: two sources allowed at once both kept. */
  const inTurn = ctx.serial();
  const consented = async (workspace: string | null): Promise<Set<string>> =>
    new Set(workspace ? sourcesIn(await ctx.kept(consentName(workspace)).json().catch(() => null)) : []);

  const sources = (): VoiceSource[] => ctx.contributions(VOICES).map((c) => c.value);
  const source = (id: string): VoiceSource => {
    const s = sources().find((x) => x.id === id);
    if (!s) throw new Refused('This computer has no such voice.', 404);
    return s;
  };
  // A contribution is guarded: a function of it that throws gives undefined, its error in the log (with the
  // provider's id), so each answer is read as possibly missing.
  /** A source's voices; none where it cannot list them now. */
  const voicesOf = async (s: VoiceSource): Promise<VoiceInfo[]> => (await s.voices()) ?? [];
  /** Whose account a source's credential reaches (null: none, or the provider failed); undefined for one that needs none. */
  const accountOf = async (s: VoiceSource): Promise<{ name: string } | null | undefined> => (s.account ? ((await s.account()) ?? null) : undefined);

  const state = async (s: VoiceSource, given: Set<string>): Promise<VoiceSourceState> => {
    const unusable = (await s.unusable?.()) ?? null;
    const infos = await Promise.all((s.downloads ?? []).map((d) => d.state()));
    const all = infos.every((i) => i.state === 'ready');
    const busy = infos.find((i) => i.state === 'downloading' || i.state === 'removing');
    const failed = infos.find((i) => i.error);
    const download = infos.length
      ? {
          bytes: infos.reduce((n, i) => n + (i.state === 'ready' ? 0 : i.bytes), 0),
          state: busy ? (busy.state as 'downloading' | 'removing') : all ? ('ready' as const) : ('absent' as const),
          ...(busy?.progress ? { progress: busy.progress } : {}),
          ...(failed?.error ? { error: failed.error } : {}),
        }
      : null;
    const account = await accountOf(s);
    // A source with a credential: its languages known once its voices can be listed with it.
    const listed = account === null ? [] : await voicesOf(s);
    // Its choice (1.1), the first option where it could not say which is chosen.
    const choice = s.choice ? { label: s.choice.label, options: s.choice.options, chosen: (await s.choice.chosen()) ?? s.choice.options[0]?.id ?? '' } : null;
    return {
      id: s.id,
      label: s.label,
      description: s.description,
      ...(s.sendsTo ? { sendsTo: s.sendsTo, consented: given.has(s.id) } : {}),
      ...(s.privacy ? { privacy: s.privacy } : {}),
      ...(account !== undefined ? { account } : {}),
      languages: [...new Set(listed.flatMap((v) => [v.language, ...(v.languages ?? [])]))],
      ready: !unusable && all && account !== null,
      unusable,
      download,
      ...(choice ? { choice } : {}),
    };
  };

  /** Each of a source's downloads not here nor under way, fetched: resolved once each is started. */
  const startFetch = async (id: string): Promise<void> => {
    for (const d of source(id).downloads ?? []) {
      try {
        const now = await d.state();
        if (now.state !== 'ready' && now.state !== 'downloading') d.fetch().catch((e: Error) => ctx.log(`${id}: ${e.message}`));
      } catch (e) {
        ctx.log(`${id}: ${(e as Error).message}`);
      }
    }
  };

  const speech: Speech = {
    sources: async (workspace) => {
      const given = await consented(workspace);
      return Promise.all(sources().map((s) => state(s, given)));
    },
    async voices() {
      const out: (VoiceInfo & { source: string })[] = [];
      for (const s of sources()) {
        if (!(await state(s, new Set())).ready) continue;
        out.push(...(await voicesOf(s)).map((v) => ({ ...v, source: s.id })));
      }
      return out;
    },
    async say(workspace, id, voice, text, o) {
      const s = source(id);
      if ((await accountOf(s)) === null) throw new Refused(`${s.label} needs your key: add it in Settings › Components, on the page of the component its voices come with.`, 409);
      // Never sent away without the person's yes, for this workspace.
      if (s.sendsTo && !(await consented(workspace)).has(s.id)) throw new Refused(`Reading with ${s.label} sends this workspace's text to ${s.sendsTo}: say yes to that first.`, 403);
      if (!(await voicesOf(s)).some((v) => v.id === voice)) throw new Refused(`${s.label} has no such voice.`, 404);
      const said = await s.say(voice, text, { ...(o?.signal ? { signal: o.signal } : {}), ...(o?.around ? { around: o.around } : {}) });
      if (!said) throw new Refused(`${s.label} could not say this passage: what went wrong is in the log.`, 502);
      return passageOf(said);
    },
    version: (id) => source(id).version,
    fetch(id) {
      void startFetch(id);
    },
    async choose(id, option) {
      const s = source(id);
      if (!s.choice) throw new Refused(`${s.label} offers no choice.`, 404);
      if (!s.choice.options.some((o) => o.id === option)) throw new Refused(`${s.label} has no such option.`, 404);
      await s.choice.choose(option);
      await startFetch(id);
    },
    async consent(workspace, id, yes) {
      const s = source(id);
      if (!s.sendsTo) return;
      await inTurn(async () => {
        const kept = ctx.kept(consentName(workspace));
        const now = new Set(sourcesIn(await kept.json().catch(() => null)));
        if (yes) now.add(s.id);
        else now.delete(s.id);
        await kept.setJson({ sources: [...now].sort() });
      });
    },
  };

  return { services: [offer(SPEECH, speech)] };
}
