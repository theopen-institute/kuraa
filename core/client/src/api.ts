// The host's HTTP API. Client and host meet only over HTTP and WebSocket. In parts: what it answers and is sent
// (apiTypes.ts), a workspace's host (hostApi.ts), and a hub of many (hubApi.ts); all of it imported from here.
export type { YouSettings, SyncTargetInfo } from './apiTypes.js';
export type { TreeFile, FileFieldsInfo, CommitInfo, PackageInfo, PackageResult, RunRequest, RunSessionInfo, RunSessionState, WorkspaceInfo, ParametersChange, RunInfo, ComponentsInfo, HostAllows, RoomInfo, FileAccess, NotKeptFile, PermissionsInfo, RulesInfo, WorkspaceHealthInfo, PeersInfo, PeopleInfo, InviteLinkInfo, ToolInfo, ToolsInfo, RenderFormat, RenderState, RenderInfo, ImportStanding, OutsideLinkView, CredentialSharing, CredentialView, CredentialsInfo } from '@kuraa-writer/core-routes';
/** Your personal backups of this workspace (0422, `/api/backups`): the kinds offered, and how each backup stands. */
export type { BackupsHere as BackupsInfo } from '@kuraa-writer/core-routes';
export type { BackupView } from '@kuraa-writer/page-kit';
/** A file's pages published (0268), for its Publish dialog: the feature contract's (0328). */
export type { Publications as PublicationsInfo } from '@kuraa-writer/page-kit';
export { ApiError, creditChangesTo, HostApi } from './hostApi.js';
export type { ComponentSet, HubWorkspace, YourWorkspace, YoursNow, YourServer, ServerGiven, BackupOffer, BackupMade, PairingState, PairingOffer, PairingSource, JoinStatus, HubList, HubSettings, SettingsView, ComponentInfo, FolderListing, NotRepository, CopiedFolder } from './hubApi.js';
export { HubApi } from './hubApi.js';
