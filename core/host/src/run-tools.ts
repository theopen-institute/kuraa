// The tools the features give (decision 0045; tools.ts keeps them, once per computer): Runner's tools (0831 R10b).
// Listed with how each stands here, downloaded, removed and added to (a tool's parts, recorded in the workspace), and
// lent to a render (renderTools), which adds the parts its documents need, or its log says were missing.
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import type { Tool, ToolUse, RenderTools } from '@kuraa-writer/run-kit';
import { readWorkspaceFile, writeWorkspaceFile } from '@kuraa-writer/run-kit/node';
import type { RunProviders } from './run-providers.js';
import type { RunEnvironment, RunOptions } from './run-environment.js';
import type { ToolEnv, ToolInfo, ToolResult, ToolStore, ToolStores } from './tools.js';
import { thisDevice } from './device.js';

/** How long a part of a tool that could not be added is not tried again on its own (RunTools.partsRefused). */
const PARTS_AGAIN_MS = 60 * 60_000;

export class RunTools {
  /** Tools, kept once per computer in the data folder (tools.ts), the device's store of it. */
  private readonly tools: ToolStore;
  private readonly unsubscribeTools: () => void;

  constructor(private readonly environment: RunEnvironment, private readonly o: {
    root: string;
    providers: RunProviders;
    options: RunOptions | undefined;
    /** To everyone with any document of the workspace open. */
    broadcastAll: (message: RoomMessage) => void;
    /** Commit workspace files (a tool's record of its parts), crediting `by`. */
    commit: (paths: string[], message: string, by: PresenceUser | null) => Promise<void>;
    log: (m: string) => void;
    /** The device's tool stores (Device.tools, 0831 R7): its host's device's. Default: the process's device's. */
    tools?: ToolStores;
  }) {
    this.tools = (o.tools ?? thisDevice().tools).at(environment.dataDir);
    this.unsubscribeTools = this.tools.subscribe(() => o.broadcastAll({ type: 'tools', at: new Date().toISOString() }));
  }

  /** No longer told of the store's changes: the host is closing. */
  close(): void {
    this.unsubscribeTools();
  }

  tool(id: string): Tool | undefined {
    return this.o.providers.tools.get(id);
  }

  /** Whether there is a tool by this id. (What components fetch when first needed is the downloads service's: downloads.ts, 0625.) */
  hasTool(id: string): boolean {
    return !!this.tool(id);
  }

  /** Where installers run, and the environment's architecture. Throws, saying why, if code cannot run here. */
  private async toolEnv(): Promise<ToolEnv> {
    if (!this.environment.enabled) throw new Error('Running code is turned off on this host, and tools are used only where code runs.');
    const environment = await this.environment.available();
    const { arch } = await this.environment.status(environment);
    return {
      environment,
      options: this.o.options?.options?.[environment.id],
      policy: this.environment.policy({}),
      arch: arch ?? null,
      log: (m) => this.o.log(`tools: ${m}`),
      signal: this.environment.signal,
    };
  }

  /** Every tool the features give, how each stands on this computer, and whose it is. */
  async listTools(): Promise<{ allowInstalls: boolean; arch: string | null; tools: ToolInfo[] }> {
    const arch = this.environment.enabled ? ((await this.environment.status(this.environment.env!)).arch ?? null) : null;
    const tools = await Promise.all([...this.o.providers.tools.values()].map(async (t) => ({ ...(await this.tools.info(t, arch)), component: this.o.providers.featureOf.get(`tool:${t.id}`) ?? null })));
    return { allowInstalls: this.environment.allowInstalls && this.environment.enabled, arch, tools };
  }

  /** Start downloading a tool (or join its download). Resolves once it has started; `done` when it has finished. */
  async downloadTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    const tool = this.toolOrThrow(id);
    if (!this.environment.allowInstalls) return refused('Downloading tools is turned off in this host’s Settings (Let documents install packages and download tools).');
    const env = await this.toolEnv();
    const why = this.tools.cannotInstall(tool, env.arch);
    if (why) return refused(why);
    this.environment.markData();
    const done = this.tools.install(tool, env);
    void done.then((r) => this.o.log(`tools: ${r.message}${r.ok ? '' : `\n${r.log}`}`), (e: Error) => this.o.log(`tools: ${tool.id}: ${e.message}`));
    return { ok: true, message: `Downloading ${tool.label}…`, done };
  }

  async removeTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    const tool = this.toolOrThrow(id);
    if (!this.environment.allowInstalls) return refused('Removing tools is turned off in this host’s Settings (Let documents install packages and download tools).');
    const done = this.tools.remove(tool);
    void done.catch((e: Error) => this.o.log(`tools: could not remove ${tool.id}: ${e.message}`));
    return { ok: true, message: `Removing ${tool.label}…`, done };
  }

  /**
   * Parts of a tool that could not be added (a name the tool's repository does not have, the network down), by tool
   * and name, and when: not tried again on their own (before a render, or as a render's log asks) for a while, rather
   * than an installer started at every render. Added by hand (Settings), always tried.
   */
  private readonly partsRefused = new Map<string, number>();

  private untried(tool: Tool, names: string[]): string[] {
    const now = Date.now();
    return names.filter((n) => now - (this.partsRefused.get(`${tool.id}\0${n}`) ?? -Infinity) >= PARTS_AGAIN_MS);
  }

  private refused(tool: Tool, asked: string[], added: string[]): void {
    for (const n of asked) if (!added.includes(n)) this.partsRefused.set(`${tool.id}\0${n}`, Date.now());
  }

  /** Add parts to a tool (LaTeX packages), and record them in the workspace, crediting `by`. */
  async addToolParts(id: string, names: string[], by: PresenceUser | null, status?: (m: string) => void): Promise<ToolResult & { added: string[] }> {
    const tool = this.toolOrThrow(id);
    if (!tool.parts) return { ok: false, message: `${tool.label} has no parts to add.`, log: '', added: [] };
    if (!this.environment.allowInstalls) return { ok: false, message: `Adding ${tool.parts.label} is turned off in this host’s Settings (Let documents install packages and download tools).`, log: '', added: [] };
    const result = await this.tools.addParts(tool, names, await this.toolEnv(), status);
    if (result.added.length) await this.recordParts(tool, result.added, by).catch((e: Error) => this.o.log(`could not record ${tool.parts!.label}: ${e.message}`));
    return result;
  }

  private toolOrThrow(id: string): Tool {
    const tool = this.tool(id);
    if (!tool) throw new Error(`This host has no tool called "${id}".`);
    return tool;
  }

  /** The parts of a tool the workspace records (its documents needed them), checked as the tool would. */
  private async recordedParts(tool: Tool): Promise<string[]> {
    if (!tool.parts) return [];
    try {
      const parsed = JSON.parse((await readWorkspaceFile(this.o.root, tool.parts.record)).toString('utf8')) as { packages?: unknown };
      return Array.isArray(parsed.packages) ? parsed.packages.filter((p): p is string => typeof p === 'string' && tool.parts!.valid(p)) : [];
    } catch {
      return [];
    }
  }

  /** Add parts to the workspace's record (`{ "packages": [...] }`, sorted), and commit it. */
  private async recordParts(tool: Tool, names: string[], by: PresenceUser | null): Promise<void> {
    const parts = tool.parts!;
    const now = await this.recordedParts(tool);
    const fresh = names.filter((n) => !now.includes(n));
    if (!fresh.length) return;
    // Never through a link (0037).
    await writeWorkspaceFile(this.o.root, parts.record, `${JSON.stringify({ packages: [...new Set([...now, ...fresh])].sort() }, null, 2)}\n`);
    await this.o.commit([parts.record], `${parts.label}: add ${fresh.join(', ')}`, by);
  }

  /**
   * The tools one render may use (RenderContext.tools), for whoever asked for it:
   * what it used is released when the render has finished, and `repair` adds
   * the parts a failed render's log says were missing.
   */
  renderTools(by: PresenceUser | null, status: (m: string) => void): RenderTools & {
    repair(log: string): Promise<{ ok: boolean; message: string; added: string[] } | null>;
    release(): void;
  } {
    const used = new Map<string, Tool>();
    const releases: (() => void)[] = [];
    const tried = new Set<string>();
    const have = new Map<string, string[]>();
    return {
      use: async (id: string): Promise<ToolUse> => {
        const tool = this.tool(id);
        if (!tool) return { ok: false, reason: 'This host does not offer it.', canDownload: false };
        let env: ToolEnv;
        try {
          env = await this.toolEnv();
        } catch (e) {
          return { ok: false, reason: (e as Error).message, canDownload: false };
        }
        const unsupported = this.tools.cannotInstall(tool, env.arch);
        if (unsupported) return { ok: false, reason: unsupported, canDownload: false };
        // What the workspace's documents needed before (on another computer, say): added first, where allowed.
        const record = env.arch ? await this.tools.record(tool, env.arch) : null;
        if (record && tool.parts && this.environment.allowInstalls) {
          const missing = this.untried(tool, (await this.recordedParts(tool)).filter((p) => !record.parts.includes(p)));
          if (missing.length) {
            status(`Adding the ${tool.parts.label} this workspace uses: ${missing.join(', ')}…`);
            const added = await this.tools.addParts(tool, missing, env, status).catch((e: Error) => ({ ok: false, message: e.message, log: '', added: [] as string[] }));
            if (!added.ok) this.refused(tool, missing, added.added);
            if (!added.ok) this.o.log(`tools: ${added.message}\n${added.log}`);
          }
        }
        const held = await this.tools.acquire(tool, env.arch);
        if (!held) {
          const busy = this.tools.busy(tool);
          const reason = busy === 'downloading' ? `${tool.label} is being downloaded.`
            : busy === 'removing' ? `${tool.label} is being removed from this computer.`
              : this.environment.allowInstalls ? `${tool.label} is not on this computer yet.`
                : `${tool.label} is not on this computer, and downloading it is turned off on this host.`;
          return { ok: false, reason, canDownload: this.environment.allowInstalls && busy !== 'removing' };
        }
        releases.push(held.release);
        used.set(tool.id, tool);
        have.set(tool.id, held.record.parts);
        const arch = held.record.arch;
        return { ok: true, mounts: [{ host: held.files, inside: tool.inside, access: 'read-only' }], path: tool.path(arch), env: tool.env?.(arch) ?? {} };
      },
      repair: async (log: string) => {
        for (const tool of used.values()) {
          const parts = tool.parts;
          if (!parts) continue;
          const names = this.untried(tool, parts.missing(log).filter((n) => parts.valid(n) && !tried.has(n) && !have.get(tool.id)?.includes(n)));
          if (!names.length) continue;
          if (!this.environment.allowInstalls) {
            return { ok: false, message: `It needs ${parts.label} this computer does not have: ${names.join(', ')}. Adding them is turned off in this host’s Settings (Let documents install packages and download tools).`, added: [] };
          }
          for (const n of names) tried.add(n);
          status(`Adding ${parts.label}: ${names.join(', ')}…`);
          const result = await this.addToolParts(tool.id, names, by, status).catch((e: Error) => ({ ok: false, message: e.message, log: '', added: [] as string[] }));
          if (!result.ok) this.refused(tool, names, result.added);
          if (!result.added.length) return { ok: false, message: result.message, added: [] };
          have.set(tool.id, [...(have.get(tool.id) ?? []), ...result.added]);
          return { ok: true, message: result.message, added: result.added };
        }
        return null;
      },
      release: () => {
        for (const r of releases.splice(0)) r();
      },
    };
  }

  /** What to offer people for a tool a render needs: its name and size, if they may download it here. */
  toolOffer(id: string): { tool: string; label: string; downloadBytes: number } | null {
    const tool = this.tool(id);
    return tool && this.environment.allowInstalls ? { tool: tool.id, label: tool.label, downloadBytes: tool.downloadBytes } : null;
  }
}

function refused(message: string): { ok: false; message: string; done: Promise<ToolResult> } {
  return { ok: false, message, done: Promise.resolve({ ok: false, message, log: '' }) };
}
