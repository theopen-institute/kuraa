// Haptics' client half (0369, step 4): each moment told (`onMoment`) felt as the device's tap (`feel.ts`). Started
// only where the device offers touch feedback (`needs`).
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { feel } from './feel.js';

export const hapticsClient = defineClientFeature({
  id: 'haptics',
  needs: ['platform.haptics'],
  onMoment: (moment, ctx) => {
    const haptics = ctx.platform('haptics');
    if (haptics) feel(moment, haptics);
  },
});

export const clients = { haptics: hapticsClient };

// Its manifest's client module (0333): the feature's client half.
export default hapticsClient;
