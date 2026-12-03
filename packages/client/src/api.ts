// The host's HTTP API. Client and host meet only over HTTP and WebSocket. In parts: what it answers and is sent
// (apiTypes.ts), a workspace's host (hostApi.ts), and a hub of many (hubApi.ts); all of it imported from here.
export type { WorkspaceInfo, RunInfo, YouSettings, ComponentsInfo, HostAllows, PackageInfo, ToolInfo, ToolsInfo, PackageResult, RunRequest, TreeFile, PeersInfo, FileAccess, PermissionsInfo, PublicationsInfo, RulesInfo, PeopleInfo, ReferenceLibraryInfo, YourReferenceLibrary, OutsideLinkView, ReferenceAccountInfo, ReferenceMatchInfo, CredentialSharing, CredentialView, CredentialsInfo, PairedDevicesInfo, ReferencesInfo, SyncTargetInfo, SyncInfo, InviteLinkInfo, RoomInfo, CommitInfo, RenderFormat, RenderState, RenderInfo } from './apiTypes.js';
export { ApiError, HostApi } from './hostApi.js';
export type { HubWorkspace, PairingState, PairingOffer, PairingSource, JoinStatus, HubList, HubSettings, SettingsView, ComponentInfo, FolderListing, NotRepository, SigningAsked, ServerAsk } from './hubApi.js';
export { HubApi } from './hubApi.js';
