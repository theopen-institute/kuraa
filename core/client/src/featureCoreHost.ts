// The host's own services offered to the page parts in use (0089, 0091, 0092, 0196, 0268, 0317, 0422; CoreHost), out of
// featureHost.ts (0792 R8): renders, documents' headers and history, code sessions, running code (1000 M2), pages
// published, tools, your personal backups, always the open workspace's; and those told when tools, the code session, what
// the host runs or the history change.
import { watch, type Ref } from 'vue';
import type { CoreHost, NameInFiles, Person, RunInfo } from '@kuraa-writer/page-kit';
import { runsCode, type DocumentType } from '@kuraa-writer/kernel';
import type { QueryClient } from '@tanstack/vue-query';
import type { HostApi } from './api.js';
import { codeOne, type CodeRunnerLike } from './codeOne.js';
import { pageBackups } from './backupService.js';
import { makeQueryClient } from './forApi.js';
import { continuedNames } from './peopleView.js';
import { S } from './strings.js';

/** Kuraa's own render formats' names, for a host of an earlier release that does not say them (0196, step 9). */
const STANDARD_LABELS: Record<string, string> = { html: 'HTML', docx: 'Word', pdf: 'PDF', epub: 'EPUB' };

/** Each told, one failing not keeping the others from it. */
export const tell = (set: Set<() => void>, what: string) => {
  for (const fn of [...set]) {
    try {
      fn();
    } catch (e) {
      console.error(`[kuraa] a component failed on ${what}`, e);
    }
  }
};

/** What the core's services are given by the page (featureHost.ts's options). */
export interface CoreHostShell {
  /** The page's cache of answers (0363): what the services read of the host is kept in. Absent: one of their own. */
  queries?: QueryClient;
  /** The open workspace's host. */
  api: Ref<HostApi>;
  person(): Person;
  /** The name a render's file gives as its author where the document names none (0458). */
  author?(): string | null;
  /** Whether that name is put in (0458); none: never, unchanged. */
  nameInFiles?: NameInFiles;
  /** A version was saved by a feature: the history has one more. */
  committed?(): void;
  /** The open document (0092: its code session is `kuraa.code`'s), where one is shown. */
  documentPath?(): string | null;
  /** A file's type, as the page opens it: a runner only for one that runs code. */
  typeOf?(path: string): DocumentType | undefined;
  /** The workspace is shared through a server, where pages can be published from it (0268, 0328). */
  shared?(): boolean;
  /** What the open workspace's host runs, and where (0368), as the workspace says it now: followed (`kuraa.running`, 1000 M2). */
  runInfo?(): RunInfo | undefined;
}

/** Nothing runs: what the host says until it has said (`kuraa.running`). */
export const NO_RUN: RunInfo = { enabled: false, engines: [], allowInstalls: false, environment: null };

/**
 * `codeRunner`: Running code's service of documents' runners while it is in use (1000 M2), which `kuraa.code` asks;
 * `codeServiceChanged` says it may be another.
 */
export function useCoreHost(o: CoreHostShell, parts: { codeRunner?(): CodeRunnerLike | null } = {}) {
  const { api } = o;
  /** Told when the host says a tool changed (downloaded, removed): components that follow tools (0089). */
  const toolListeners = new Set<() => void>();
  // `kuraa.code`, Running code's runners and sessions asked (1000 M2).
  const code = codeOne({
    service: () => parts.codeRunner?.() ?? null,
    documentPath: () => o.documentPath?.() ?? null,
    runsCode: (path) => {
      const type = o.typeOf?.(path);
      return !!type && runsCode(type);
    },
  });
  /** Told when the history may have a version more (DocumentService.onHistory, 0317). */
  const historyListeners = new Set<() => void>();
  function historyChanged() {
    for (const fn of [...historyListeners]) {
      try {
        fn();
      } catch (e) {
        console.warn('[kuraa] a component did not take the history changing', e);
      }
    }
  }
  /** Told when what the host runs, or where, changed (`kuraa.running`, 1000 M2). */
  const runListeners = new Set<() => void>();
  // What the host runs, told when it changes, not on every workspace refresh: none where nothing runs here and no other
  // device would run code for this one (0368).
  const runKey = () => {
    const run = o.runInfo?.();
    return run && (run.enabled || run.runsFor?.length) ? JSON.stringify(run) : '';
  };
  watch(runKey, () => tell(runListeners, 'what the host runs changing'));
  const toolsChanged = () => tell(toolListeners, 'a tool changing');
  /** The open document is another: its code session may be. */
  const codeChanged = () => code.documentChanged();
  /** Your personal backups of the open workspace (0422), for the panel a feature draws. */
  const backups = pageBackups(() => api.value, o.queries ?? makeQueryClient());
  watch(api, () => backups.workspaceChanged());
  /** The host's own services, offered to components (0089, 0091): always the open workspace's. */
  const coreHost: CoreHost = {
    backups: backups.service,
    renders: {
      // Each format described (0196, step 9): as the host says, or, from a host of an earlier release, Kuraa's own as named here.
      info: async (p) => {
        const info = await api.value.renders(p);
        return { ...info, described: info.described ?? info.formats.map((id) => ({ id, label: STANDARD_LABELS[id] ?? id, extension: `.${id}`, mediaType: '' })) };
      },
      render: (p, format, compile, opts) => api.value.render(p, format, o.person(), compile, opts?.comments, o.author?.() ?? null),
      output: (p, format) => api.value.renderOutput(p, format),
      madeFrom: (p, format) => api.value.renderMadeFrom(p, format),
      nameInFiles: o.nameInFiles ?? { on: () => false, set: () => undefined, onChange: () => () => undefined },
    },
    documents: {
      setHeader: async (p, fields) => {
        await api.value.setHeader(p, fields, o.person());
      },
      history: async (p) => {
        const commits = await api.value.history(p);
        // Someone who lost the identity a version names, as who they are now (1156).
        const peers = commits.some((c) => c.coAuthors.some((a) => a.id)) ? await api.value.peers().catch(() => null) : null;
        const lost = peers?.enabled ? continuedNames(peers.people?.people ?? []) : {};
        return commits.map((c) => ({
          id: c.hash, date: c.date, author: { name: c.author, email: c.email }, coAuthors: c.coAuthors.map(({ id, name, email }) => ({ name: (id && lost[id]) || name, email })),
          path: c.path, kind: c.kind, subject: c.subject,
          ...(c.parts ? { parts: c.parts } : {}),
        }));
      },
      saveVersion: async (p, name) => {
        // No commit made (git busy, the device leading the document not answering): said, never "Saved" (0922).
        const { commit } = await api.value.version(p, name);
        if (!commit) throw new Error(S.errors.versionNotSaved);
        o.committed?.();
      },
      onHistory: (fn) => {
        historyListeners.add(fn);
        return () => historyListeners.delete(fn);
      },
    },
    code: code.code,
    // What the host runs, and its routes for running code (1000 M2): the Code component's runner's; you the one who asks.
    running: {
      info: () => {
        const key = runKey();
        return key ? (JSON.parse(key) as RunInfo) : NO_RUN;
      },
      onInfo: (fn) => {
        runListeners.add(fn);
        return () => void runListeners.delete(fn);
      },
      runs: (p) => api.value.runs(p),
      madeFrom: (p, run) => api.value.runMadeFrom(p, run),
      run: (request) => api.value.run({ ...request, by: o.person() }),
      interrupt: (p) => api.value.interruptRuns(p),
      restart: (p) => api.value.restartRuns(p),
      clear: (p, chunk) => api.value.clearRuns(p, chunk),
      packages: (engine) => api.value.packages(engine),
      install: (engine, refs) => api.value.installPackages(engine, refs, o.person()),
      remove: (engine, names) => api.value.removePackages(engine, names, o.person()),
    },
    // Pages published (0268): the Publish dialog a feature's (0328), who may publish the host's.
    publications: {
      offered: () => o.shared?.() ?? false,
      list: (p) => api.value.publications(p),
      publish: (p, update) => api.value.publish(p, update),
      unpublish: (p, id) => api.value.unpublish(p, id),
    },
    tools: {
      list: () => api.value.tools(),
      download: async (id) => {
        await api.value.downloadTool(id);
      },
      onChanged: (fn) => {
        toolListeners.add(fn);
        return () => toolListeners.delete(fn);
      },
    },
  };
  return { coreHost, toolsChanged, codeChanged, codeServiceChanged: code.serviceChanged, historyChanged };
}
