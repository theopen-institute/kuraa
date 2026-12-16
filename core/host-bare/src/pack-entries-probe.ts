// Large files read out of a pack as a phone reads them (0756, step 8: packEntries.ts): run by bare.test.ts under Node
// and under Bare (node:zlib there is bare-zlib), each saying on one line, as JSON, what it saw, to be the same. The pack
// and its index are in KURAA_PROBE_DIR (pack.pack, pack.idx), made by git; `wrong` asks for one by an id it is not.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashing } from '@kuraa-writer/host/sync/crypto';
import { fileFromEntry, largeEntries } from '@kuraa-writer/host/sync/pack-entries';

const DIR = process.env.KURAA_PROBE_DIR!;

function main(): void {
  const pack = readFileSync(join(DIR, 'pack.pack'));
  const idx = readFileSync(join(DIR, 'pack.idx'));
  const large = largeEntries(pack, idx, 1 << 20);
  const files = Object.entries(large)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([oid, [offset, length]]) => {
      const bytes = fileFromEntry(pack.subarray(offset, offset + length), oid);
      return { oid, offset, length, bytes: bytes?.length ?? null, sha256: bytes ? hashing('sha256').update(bytes).digest('hex') : null };
    });
  const first = Object.entries(large)[0];
  const wrong = first ? fileFromEntry(pack.subarray(first[1][0], first[1][0] + first[1][1]), '0'.repeat(40)) : undefined;
  console.log(`PROBE ${JSON.stringify({ files, wrong: wrong === null ? 'refused' : 'given' })}`);
}

main();
