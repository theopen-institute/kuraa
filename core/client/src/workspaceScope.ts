// The open workspace's scope (1000 R6): one object for each workspace chosen, made anew as the workspace chosen (or the
// address it is reached at) changes, by whatever changes it, and let go of whole. What is that workspace's alone and not
// kept anywhere else is held by it (the pane last closed, what is held for a document not yet open, the edits carried to
// a renamed file's room, the open documents' titles as they are typed, the renames on their way): made at its first
// asking, so another workspace never finds the one before's, and none of it reset by hand. A late answer (a prompt
// answered, a request come back) takes the scope as it is asked and acts only while it is still the one open
// (`isOpen`).
import { computed, markRaw, watch, type Ref } from 'vue';
import type { HostApi } from './api.js';

/** A kind of thing a workspace's scope holds: made for it at its first asking, let go of with it. */
export interface ScopeKind<T> {
  readonly name: string;
  readonly make: () => T;
}

export function scopeKind<T>(name: string, make: () => T): ScopeKind<T> {
  return { name, make };
}

export class WorkspaceScope {
  private readonly held = new Map<ScopeKind<unknown>, unknown>();
  private gone = false;

  constructor(
    /** The workspace chosen, by its id on the hub ('' for a host of one workspace); null where none is. */
    readonly id: string | null,
    /** Its host, as the page reached it when it was chosen. */
    readonly api: HostApi,
    /** The scope open now. */
    private readonly now: () => WorkspaceScope,
  ) {}

  /** Whether it is still the open workspace's: what comes back late acts only while it is (1000 C1). */
  isOpen(): boolean {
    return !this.gone && this.now() === this;
  }

  /** Whether it was let go of (another workspace chosen since). */
  get left(): boolean {
    return this.gone;
  }

  /** What it holds of a kind, made at the first asking. Asked of one let go of: made again, and held by nothing. */
  of<T>(kind: ScopeKind<T>): T {
    if (this.gone) return kind.make();
    if (!this.held.has(kind)) this.held.set(kind, kind.make());
    return this.held.get(kind) as T;
  }

  /** Let go of, whole, as another is chosen: what it held goes with it. */
  leave(): void {
    this.gone = true;
    this.held.clear();
  }
}

/**
 * The scope of the workspace open now, from its host's API and the workspace chosen: made anew as either changes (the
 * API is made again as the workspace chosen, the address or the access code does), the one before let go of.
 */
export function workspaceScopes(api: Readonly<Ref<HostApi>>, chosen: Readonly<Ref<string | null>>): Readonly<Ref<WorkspaceScope>> {
  const scope: Readonly<Ref<WorkspaceScope>> = computed((): WorkspaceScope => markRaw(new WorkspaceScope(chosen.value, api.value, (): WorkspaceScope => scope.value)));
  watch(scope, (_now, was) => was?.leave());
  return scope;
}
