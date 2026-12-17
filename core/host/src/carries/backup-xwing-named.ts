// The backup key's X-Wing half named without asking, where the recovery key is on this computer
// (docs/decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md, step 4).
//
// An identity made before 0806 step 4 has a backup key with no X-Wing half named, so what carriers keep of a space only
// its person reads (X-Wing lockboxes alone, 0755) does not open with the recovery key: lose every device and that space
// comes back from no server and no colleague's computer. Settings › You asks for the recovery key once to name it; where
// the key is still on this computer, nothing needs asking: it is read as Save it… reads it, and the half named, as
// reading it then names it (person.ts, recoveryLine). Needed where the half is not named and the key is here; carried
// once. The statement then goes to the workspaces as they open (self.ts), and sealing for your backup moves to it.
import { join } from 'node:path';
import { backupXwingNameable, nameBackupXwingHere } from '../peers/person.js';
import { carry } from './carry.js';

const fileOf = (ctx: { person: string; personFile?: string }) => ctx.personFile ?? join(ctx.person, 'person.json');

export default carry({
  id: 'backup-xwing-named',
  record: '0862',
  version: '0.32.6',
  scope: 'device',
  what: 'your recovery key’s quantum-safe half named, from the recovery key on this computer, so that it opens your sealed spaces from what others keep',
  // A server's own hub holds no one's identity to name it for.
  needed: async (ctx) => !ctx.server && (await backupXwingNameable(fileOf(ctx))),
  carry: async (ctx) => {
    if (!(await nameBackupXwingHere(fileOf(ctx)))) ctx.log('your recovery key’s quantum-safe half: not named, the recovery key here is no longer the one your identity names');
  },
});
