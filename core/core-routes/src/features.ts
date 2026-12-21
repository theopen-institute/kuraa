// Features and components (0831 R10e): how each feature the host has stands for the workspace (0082), one turned on
// or off there or its settings changed, the workspace's slots (0417 §7), components' client halves (0196, step 6), and
// everyone's own files beside a document by a companion suffix (0082). A feature's own routes are its own (0417 §8,
// `RouteDef`), not these. The host's http.ts answers them (its featureRoutes), the page's hostApi.ts asks them.
import type { FeatureSettings, FeatureStatus, SlotChoices } from '@kuraa-writer/feature-kit';
import { coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

/**
 * A component's client half the host serves (0196, step 6): its id, where its module is, the points it asks for, and the
 * features its manifest brings (1000 K3), the only ids its page parts may be.
 */
export interface ComponentClientInfo {
  id: string;
  url: string;
  /** Its manifest's `brings.features`: a page part its module gives under another id is not used. None said (a host before 1000 K3): its id alone. */
  features?: string[];
  requires?: { [point: string]: string };
  uses?: { [point: string]: string };
}

/** A file of someone's own kept beside a document by a companion suffix (0082). */
export interface CompanionFile {
  person: string;
  path: string;
  text: string;
}

/** A feature's id (FEATURE_ID: 'annotations', or 'acme.wordcloud' from elsewhere, 0196) in a path. */
export const FEATURE_ID_PATTERN = '[a-z][a-z0-9-]{0,40}(?:\\.[a-z][a-z0-9-]{0,40})?';

/** The workspace's slots, as chosen then. */
const SLOTS = wire<{ slots: SlotChoices }>();

export const FEATURES = {
  /** How each feature the host has stands for this workspace; and those it has on that this host lacks, by id (0201: none from a host before). */
  list: coreRoute({ method: 'GET', path: '/api/features', reply: wire<{ features: FeatureStatus[]; missing?: string[] }>() }),
  /** A feature turned on or off for this workspace, or its settings there changed: committed, for everyone in it. */
  set: coreRoute({ method: 'PATCH', path: '/api/features/:id', params: { id: FEATURE_ID_PATTERN }, body: wire<{ on?: boolean; settings?: FeatureSettings; by: Asker }>(), reply: wire<FeatureStatus>() }),
  /** What the workspace chose for its slots, by slot: a feature's id; one not named is Kuraa's own. */
  slots: coreRoute({ method: 'GET', path: '/api/slots', reply: SLOTS }),
  /** The feature a slot takes chosen, or (null) Kuraa's own, for everyone in the workspace: the choices as they are then. */
  setSlot: coreRoute({ method: 'PATCH', path: '/api/slots', body: wire<{ slot: string; feature: string | null; by: Asker }>(), reply: SLOTS }),
  /** Components' client halves: where the page loads each from (this origin, under /components/). */
  clients: coreRoute({ method: 'GET', path: '/api/component-clients', reply: wire<{ clients: ComponentClientInfo[] }>() }),
  /** Everyone's own files beside a document by a companion suffix, with their text: as they are, or at a commit (a past version). */
  companions: coreRoute({ method: 'GET', path: '/api/companions', query: wire<{ path: string; suffix: string; commit?: string }>(), reply: wire<{ companions: CompanionFile[] }>() }),
} as const;
