// The core's `voices` service (0254): the voices the run components bring (Kokoro, cloud services), for the reader in
// the page, on a host that is its person's own. A cloud service's key is the person's, kept beside their key as a
// reference library's is (`voices/<id>.json`), never in a workspace; a voice that sends the text away is used for a
// workspace only once the person has said yes there (`voices/consent/`, by the workspace's first commit). What a
// voice said is kept by the reader (read aloud's, since 0298), not here: each passage asked for is said.
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RendererDownload, VoiceSource, VoiceSourceState, VoicesService } from '@kuraa/run-kit';
import { PersonCredentials } from './credentials.js';
import { HttpError } from './errors.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { downloadInfo, startDownload } from './render-downloads.js';

/** A key kept for a voice source, and whose account it is. */
export interface KeptVoiceKey {
  credential: string;
  account: { name: string };
  /** Taken from the person's settings' store (0206), not entered here. */
  fromStore?: boolean;
}

/** The person's keys for voices (`voices/<id>.json` beside their key), as reference libraries' are. */
export function voiceKeys(dir: string = join(dirname(personFile()), 'voices')): PersonCredentials<KeptVoiceKey> {
  return new PersonCredentials<KeptVoiceKey>(dir, (v) => !!v.account && typeof v.account.name === 'string');
}

/**
 * What the person has said yes to, for one workspace: which sources may have its text sent to them. Kept on this
 * computer beside their keys, by the workspace's first commit (the same in every copy of it).
 */
export class Consents {
  constructor(private readonly dir: string, private readonly workspace: () => Promise<string>) {}

  private async file(): Promise<string> {
    return join(this.dir, 'consent', `${createHash('sha256').update(await this.workspace()).digest('hex').slice(0, 24)}.json`);
  }

  async given(): Promise<Set<string>> {
    const t = await readFile(await this.file(), 'utf8').catch(() => null);
    try {
      const v = t ? (JSON.parse(t) as { sources?: unknown }) : null;
      return new Set(Array.isArray(v?.sources) ? v.sources.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }

  async set(source: string, yes: boolean): Promise<void> {
    const now = await this.given();
    if (yes) now.add(source);
    else now.delete(source);
    const file = await this.file();
    await mkdir(dirname(file), { recursive: true });
    await writePrivate(file, JSON.stringify({ sources: [...now].sort() }));
  }
}

/** The service, over the host's voice sources. */
export function voicesService(o: {
  sources: () => Map<string, VoiceSource>;
  log: (m: string) => void;
  keys?: PersonCredentials<KeptVoiceKey>;
  /** What names this workspace, for what the person said yes to here: its first commit, else its folder. */
  workspace: () => Promise<string>;
  /** Told when a key is kept or forgotten (to keep it in step on the person's other computers, 0206). */
  keysChanged?: (source: string) => void;
}): VoicesService {
  const keys = o.keys ?? voiceKeys();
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
    async connect(id, credential) {
      const s = source(id);
      if (!s.credential || !s.connect) throw new HttpError(400, `${s.label} needs no key.`);
      let account: { name: string };
      try {
        account = await s.connect(credential.trim());
      } catch (e) {
        throw new HttpError(422, (e as Error).message);
      }
      await keys.keep(s.id, { credential: credential.trim(), account: { name: account.name } });
      o.keysChanged?.(s.id);
      return account;
    },
    async disconnect(id) {
      const s = source(id);
      await keys.remove(s.id);
      o.keysChanged?.(s.id);
    },
    async consent(id, yes) {
      const s = source(id);
      if (!s.sendsTo) return;
      await consents.set(s.id, yes);
    },
  };
}

