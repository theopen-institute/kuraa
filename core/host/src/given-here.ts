// What a hub gives the workspaces' hosts it opens of what is beyond each (0629, 0471, 0206), as types alone: the person's
// other workspaces, their export styles, and your settings' store as far as credentials go. A leaf (0792 R1), so the
// host's ports (host-ports.ts) and its features (features.ts) name them without importing what makes them
// (workspaces-here.ts, other-styles.ts, shared-credentials.ts), which import the ports in turn.
import type { OtherWorkspaceFiles, OtherWorkspaces, WorkspacesService } from '@kuraa-writer/host-kit';

/** What the hub gives a workspace's host parts of its others: `ownFiles` by the feature asking (each part's context names its own). */
export type OtherWorkspacesHere = Omit<OtherWorkspaces, 'ownFiles'> & { ownFiles(feature: string): Promise<OtherWorkspaceFiles[]> };

/** The person's workspaces on this device (workspaces-here.ts, WorkspacesHere), as the core's `kuraa.workspaces` service gives them to a part. */
export interface WorkspacesServed {
  /** The service for one part: `may` refuses what its manifest does not say it may; `kept` keeps what ends its listeners, to end them as it closes. */
  serviceFor(may: (entry: string, doing: string) => void, kept: (stop: () => void) => () => void): WorkspacesService;
}

/** What your settings' store holds of credentials. */
export interface HeldCredentials {
  sealed: Record<string, string>;
  travel: Record<string, boolean>;
  /** Those it held once and has taken out. */
  out?: string[];
}

/** Your settings' store, as far as credentials go (the hub's YouKeeper). */
export interface CredentialStore {
  sealed(): Promise<HeldCredentials | null>;
  changeSealed(change: { sealed?: Record<string, string | null>; travel?: Record<string, boolean> }): Promise<void>;
}
