// This device's name, as its person gives it when they first start Kuraa here, or later in Settings (0332): a
// suggestion made of their first name and what kind of device the page is on ("Ada's iPhone"), never read from the
// system (an iPhone app gets its person's name for the device only on request from Apple; a person's own words are
// better, and say no more than they mean to).
import { S } from './strings.js';

/** What kind of device the page is on, as its browser says: iPhone, iPad, Mac, … (the words are S.device's). */
export function deviceKind(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): string {
  const ua = nav.userAgent;
  if (/iPhone/.test(ua)) return S.device.kinds.iphone;
  // An iPad asks for the desktop site, and says Macintosh: told apart by its touch screen.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return S.device.kinds.ipad;
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? S.device.kinds.phone : S.device.kinds.tablet;
  if (/Macintosh|Mac OS X/.test(ua)) return S.device.kinds.mac;
  if (/Windows/.test(ua)) return S.device.kinds.pc;
  return S.device.kinds.computer;
}

/** A name for this device, from its person's name (their first word) and its kind; the kind alone without a name. */
export function suggestDeviceName(yourName: string, kind = deviceKind()): string {
  const first = yourName.trim().split(/\s+/)[0] ?? '';
  return first ? S.device.suggestion(first, kind) : kind;
}
