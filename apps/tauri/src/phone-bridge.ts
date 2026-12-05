// The iOS app's side of the platform's services (0369, 0399 step 4), as `window.kuraaPlatform`, put in its window
// before the page's own scripts (mobile.rs, bundled into build/phone-bridge.js): each method a command of mobile.rs's,
// which asks the app's Swift (apps/ios/plugin). The window shows only the host on the phone, the app's own, so the page
// is given everything the app reports. The app tells the page of a service's event through `__kuraaShell.emit`, as
// the desktop app does.
import { definePlatform, platformTold } from './platform.js';

window.__kuraaShell = {
  emit(event, value) {
    if (event === 'platform') platformTold(value);
  },
};
definePlatform(window.__kuraaPlatform ?? {});
