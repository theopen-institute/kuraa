// Another device of an identity's, made as the app makes one (0454): it asks with its key and box key (requestKey), the
// holder vouches for them as a device's statement (vouchFor), and the device keeps the vouch and the identity's public
// half (keepVouched). In place of a copy of the identity's key, which nothing makes any more (0702, 0712).
import { keepVouched, requestKey } from '../src/peers/holder.js';
import { vouchFor, type Person } from '../src/peers/person.js';

export async function vouchedDevice(holder: Person, file: string, name = 'Another device'): Promise<Person> {
  const asked = await requestKey(file);
  const vouched = vouchFor(holder, asked.key.publicKey.toString('hex'), name, { box: asked.box });
  return keepVouched(JSON.parse(JSON.stringify(vouched)) as unknown, asked, file);
}
