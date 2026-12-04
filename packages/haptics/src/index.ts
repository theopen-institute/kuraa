// Haptics (0369, step 4): the moments the app and its components say (a menu a long press opened, something dropped
// in its place, done, refused) felt as the device's taps, as its other apps' are: a phone's feedback generators, a
// Mac's trackpad under a finger, a vibration where a browser on a touch screen has one. A component with a client half
// only, which `needs` the platform's `haptics`: not started where the device has none, as its row in Settings ›
// Components says. On by default: it is felt only where the device can, and changes nothing else. This, its host
// half, says what it is.
import { defineFeature } from '@kuraa/feature-kit/host';

export const hapticsFeature = defineFeature({
  id: 'haptics',
  label: 'Haptics',
  description: 'A tap felt when a menu opens, something is dropped in place, or something is refused, where the device can.',
  onByDefault: true,
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default hapticsFeature;
