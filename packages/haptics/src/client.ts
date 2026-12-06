// Haptics' page part (0369, step 4; 0417 §3): each moment told (`onMoment`) felt as the device's tap (`feel.ts`).
// Started only where the device offers touch feedback (its manifest requires it). Sealed (0426): it imports only the
// page's kit and its own files, and draws nothing; packages/component-test/test/sealed.test.ts checks it so.
import { definePage } from '@kuraa-writer/feature-kit/client';
import { feel } from './feel.js';

export const hapticsClient = definePage('haptics', (ctx) => {
  ctx.onMoment((moment) => {
    const haptics = ctx.platform('haptics');
    if (haptics) feel(moment, haptics);
  });
});

export const clients = { haptics: hapticsClient };

// Its manifest's page module (0333): the feature's page part.
export default hapticsClient;
