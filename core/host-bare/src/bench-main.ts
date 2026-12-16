// bench.ts run by itself, under Node (dist/bench.cjs) or Bare (dist/bench.bundle), its CPU profile taken where
// KURAA_PROFILE is set (profiled.ts): profile.ts runs it. KURAA_BENCH_DIR is where it works, KURAA_BENCH its notes
// (5000), KURAA_BENCH_ROUNDS its rounds (3).
import { bench } from './bench.js';
import { profiled } from './profiled.js';

const env = process.env;

async function main(): Promise<void> {
  const stop = await profiled();
  await bench({ dir: env.KURAA_BENCH_DIR!, files: Number(env.KURAA_BENCH) || 5000, rounds: Number(env.KURAA_BENCH_ROUNDS) || 3, say: (m) => console.log(m) });
  await stop();
  process.exit(0);
}

main().catch((e: Error) => {
  console.error(`BENCH_FAILED ${e.stack ?? e.message}`);
  process.exit(1);
});
