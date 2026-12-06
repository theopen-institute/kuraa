// Publish (a feature of its own since 0328): a document's pages published for anyone with a link (0268), from its
// menu. Who may publish, the signed change to the workspace's policy that publishing is, and serving the pages stay
// the core's (CoreHost.publications); the dialog is this feature's. A feature with a client half only; this, its host
// half, says what it is and that it is on by default.
import { defineHost } from '@kuraa-writer/feature-kit/host';

export const publishFeature = defineHost({
  id: 'publish',
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default publishFeature;
