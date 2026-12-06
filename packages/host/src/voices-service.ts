// The core's `voices` service (0254): the voices the run components bring (Kokoro, cloud services), for the reader in
// the page, on a host that is its person's own. A cloud service's key is the person's, kept beside their key as a
// reference library's is (`voices/<id>.json`), never in a workspace; a voice that sends the text away is used for a
// workspace only once the person has said yes there (`voices/consent/`, by the workspace's first commit). What a
// voice said is kept by the reader (read aloud's, since 0298), not here: each passage asked for is said.
import { hashing } from './crypto.js';
import { dirname, join } from 'node:path';
import type { RendererDownload, VoiceSource, VoiceSourceState, VoicesService } from '@kuraa-writer/run-kit';
import type { CredentialKeeper } from './credentials.js';
import { plainAt } from './credentialed.js';
import { HttpError } from './errors.js';
import { JsonStore } from './json-store.js';
import { personFile } from './peers/person.js';
import { downloadInfo, startDownload } from './render-downloads.js';

/**
 * What the person has said yes to, for one workspace: which sources may have its text sent to them. Kept on this
 * computer beside their keys, by the workspace's first commit (the same in every copy of it).
 */
export class Consents {
  /** Its file, its changes in turn (JsonStore, 0338): two sources allowed at once are both kept. */
  private readonly store: JsonStore<{ sources: string[] }>;

  constructor(private readonly dir: string, private readonly workspace: () => Promise<string>) {
    this.store = new JsonStore(() => this.file(), {
      private: true,
      read: (t) => {
        try {
          const v = t ? (JSON.parse(t) as { sources?: unknown }) : null;
          return { sources: Array.isArray(v?.sources) ? v.sources.filter((x): x is string => typeof x === 'string') : [] };
        } catch {
          return { sources: [] };
        }
      },
    });
  }

  private async file(): Promise<string> {
    return join(this.dir, 'consent', `${hashing('sha256').update(await this.workspace()).digest('hex').slice(0, 24)}.json`);
  }

  async given(): Promise<Set<string>> {
    return new Set((await this.store.get()).sources);
  }

  async set(source: string, yes: boolean): Promise<void> {
    await this.store.change(({ sources }) => {
      const now = new Set(sources);
      if (yes) now.add(source);
      else now.delete(source);
      return { sources: [...now].sort() };
    });
  }
}

/** The service, over the host's voice sources. */
export function voicesService(o: {
  sources: () => Map<string, VoiceSource>;
  log: (m: string) => void;
  /** Where the person's keys are kept (credentialed.ts: kept, removed and shared as every credential is, 0298). */
  keys?: CredentialKeeper;
  /** What names this workspace, for what the person said yes to here: its first commit, else its folder. */
  workspace: () => Promise<string>;
}): VoicesService {
  const keys = o.keys ?? plainAt('voices');
  const consents = new Consents(join(dirname(personFile()), 'voices'), o.workspace);
  const source = (id: string): VoiceSource => {
    const s = o.sources().get(id);
    if (!s) throw new HttpError(404, 'This computer has no such voice.');
    return s;
  };
  const credentialOf = async (s: VoiceSource) => (s.credential ? ((await keys.read(s.id))?.credential ?? null) : null);
  /** A source's voices, with its key; none where it cannot list them now (said in the log). */
  const voicesOf = async (s: VoiceSource, credential: string | null) => {
    try {
      return await s.voices({ credential });
    } catch (e) {
      o.log(`voices: ${s.label}'s voices could not be listed: ${(e as Error).message}`);
      return [];
    }
  };
  /** Whether what it fetches is all here; its downloads as they stand. */
  const fetched = async (s: VoiceSource) => {
    const infos = await Promise.all((s.downloads ?? []).map((d) => downloadInfo(d)));
    return { all: infos.every((i) => i.state === 'ready'), infos };
  };
  const state = async (s: VoiceSource, given: Set<string>): Promise<VoiceSourceState> => {
    const unusable = (await s.unusable?.().catch((e: Error) => e.message)) ?? null;
    const { all, infos } = await fetched(s);
    const key = s.credential ? await keys.read(s.id) : null;
    const busy = infos.find((i) => i.state === 'downloading' || i.state === 'removing');
    const failed = infos.find((i) => i.error);
    const download = infos.length
      ? {
          bytes: infos.reduce((n, i) => n + (i.state === 'ready' ? 0 : i.downloadBytes), 0),
          state: busy ? (busy.state as 'downloading' | 'removing') : all ? ('ready' as const) : ('absent' as const),
          ...(busy?.progress ? { progress: busy.progress } : {}),
          ...(failed?.error ? { error: failed.error } : {}),
        }
      : null;
    // A source with a key: its languages known once its voices can be listed with it.
    const listed = s.credential && !key ? [] : await voicesOf(s, key?.credential ?? null);
    return {
      id: s.id,
      label: s.label,
      description: s.description,
      ...(s.sendsTo ? { sendsTo: s.sendsTo, consented: given.has(s.id) } : {}),
      ...(s.privacy ? { privacy: s.privacy } : {}),
      ...(s.credential ? { credential: s.credential, account: key?.account ?? null } : {}),
      languages: [...new Set(listed.flatMap((v) => [v.language, ...(v.languages ?? [])]))],
      ready: !unusable && all && (!s.credential || !!key),
      unusable,
      download,
    };
  };
  return {
    sources: async () => {
      const given = await consents.given();
      return Promise.all([...o.sources().values()].map((s) => state(s, given)));
    },
    async voices() {
      const out = [];
      const given = await consents.given();
      for (const s of o.sources().values()) {
        if (!(await state(s, given)).ready) continue;
        out.push(...(await voicesOf(s, await credentialOf(s))).map((v) => ({ ...v, source: s.id })));
      }
      return out;
    },
    async say(id, voice, text, opts) {
      const s = source(id);
      const credential = await credentialOf(s);
      if (s.credential && !credential) throw new HttpError(409, `${s.label} needs your ${s.credential.label}: add it in Settings › Components › Voices.`);
      // Never sent away without the person's yes, for this workspace.
      if (s.sendsTo && !(await consents.given()).has(s.id)) throw new HttpError(403, `Reading with ${s.label} sends this workspace's text to ${s.sendsTo}: say yes to that first.`);
      if (!(await voicesOf(s, credential)).some((v) => v.id === voice)) throw new HttpError(404, `${s.label} has no such voice.`);
      return s.say(voice, text, { ...(opts?.signal ? { signal: opts.signal } : {}), ...(opts?.around ? { around: opts.around } : {}), credential });
    },
    version: (id) => source(id).version,
    fetch(id) {
      const s = source(id);
      const downloads: RendererDownload[] = s.downloads ?? [];
      for (const d of downloads) {
        void d.present().catch(() => null).then((here) => {
          if (!here) startDownload(d, o.log);
        });
      }
    },
    async consent(id, yes) {
      const s = source(id);
      if (!s.sendsTo) return;
      await consents.set(s.id, yes);
    },
  };
}

