// The open workspace's scope (1000 R6): one object for each workspace chosen, made anew as the workspace chosen (or the
// address it is reached at) changes, by whatever changes it, and let go of whole; not as the access code does, which
// changes only how the same workspace is reached. What is that workspace's alone and not
// kept anywhere else is held by it (the pane last closed, what is held for a document not yet open, the edits carried to
// a renamed file's room, the open documents' titles as they are typed, the renames on their way): made at its first
// asking, so another workspace never finds the one before's, and none of it reset by hand. A late answer (a prompt
// answered, a request come back) takes the scope as it is asked and acts only while it is still the one open
// (`isOpen`).
import { computed, markRaw, watch, type Ref } from 'vue';
import type { HostApi } from './api.js';

/**
 * A kind of thing a workspace's scope holds: made for it at its first asking, let go of with it; `leave`, what is done as
 * it is (a timer of the workspace's stopped).
 */
export interface ScopeKind<T> {
  readonly name: string;
  readonly make: () => T;
  leave?(held: T): void;
}

export function scopeKind<T>(name: string, make: () => T, leave?: (held: T) => void): ScopeKind<T> {
  return leave ? { name, make, leave } : { name, make };
}

export class WorkspaceScope {
  private readonly held = new Map<ScopeKind<unknown>, unknown>();
  private gone = false;

  constructor(
    /** The workspace chosen, by its id on the hub ('' for a host of one workspace); null where none is. */
    readonly id: string | null,
    /** Where its host is (its API's address, without the access code). */
    readonly at: string,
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

  /** Let go of, whole, as another is chosen: what it held goes with it, each kind's leaving done. */
  leave(): void {
    if (this.gone) return;
    this.gone = true;
    const held = [...this.held];
    this.held.clear();
    for (const [kind, value] of held) kind.leave?.(value);
  }
}

/**
 * The scope of the workspace open now, from the workspace chosen and its host's address: made anew as either changes,
 * the one before let go of.
 */
export function workspaceScopes(api: Readonly<Ref<HostApi>>, chosen: Readonly<Ref<string | null>>): Readonly<Ref<WorkspaceScope>> {
  // By what it is, not by the API made for it, which is made again for a new access code too.
  const which = computed(() => JSON.stringify([chosen.value, api.value.baseUrl]));
  const scope: Readonly<Ref<WorkspaceScope>> = computed((): WorkspaceScope => {
    const [id, at] = JSON.parse(which.value) as [string | null, string];
    return markRaw(new WorkspaceScope(id, at, (): WorkspaceScope => scope.value));
  });
  watch(scope, (_now, was) => was?.leave());
  return scope;
}
