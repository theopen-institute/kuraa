// node dev/scripts/lint-made.mjs: what is made from other files is as they make it, and sizes come from the page's scale
// (0470). `pnpm lint` runs it after ESLint, so the cheap checks made before every merge catch what was otherwise found
// only by a test, on CI, at a release's candidate: a merge changes what one of these is made from, another branch's
// tests read the file as it was, and the candidate fails on it (each candidate from 0.22.1 to 0.25.0 had one).
//
// Each check is a script's own, run here as it is (all at once, a few seconds together); the tests that held them stay.
//
//   node dev/scripts/theme-scale.mjs --check        sizes, radii and inner spacing from the scale   (theme.test)
//   node dev/scripts/shared-lists.mjs               the lists made from the table of what is shared (shared-modules.test)
//   tsx dev/scripts/json-schemas.ts --check         the JSON Schemas published for authors          (json-schemas.test)
//   tsx dev/scripts/may-lists.ts --check            Kuraa's own manifests' "may"                    (versions.test)
//   node dev/scripts/stale-specs.mjs                the browser specs' test ids, classes and wording, as the app has them
//                                               (0472; the browser specs, on CI)
//   node dev/scripts/own-components.mjs --check     Kuraa's own components' lists, made from their manifests at install (0841)
//   node dev/scripts/decisions.mjs --check          the decision records' headers, their index and the lines under their
//                                               titles saying what later records did to them (0703)
//   node dev/scripts/transitions.mjs --check        the markers of code kept for a transition, each well formed (0754)
//   tsx dev/scripts/english-pack.ts --check         Kuraa's own English pack, made from the code's tables (en.test; stale at
//                                               two candidates running, 0.32.6's and 0.33.0's)
//   node dev/scripts/kits.mjs --check               the kits depend on each other in no ring, so that a release can build them
//                                               (the Release workflow, after the tag: 0.36.1, 0.39.6)
//   node dev/scripts/third-party-licences.mjs --check-npm  the licence of each package from npm a copy of Kuraa carries,
//                                               known to go with the AGPL (1150; a warning on a build before)
import { execFile } from 'node:child_process';
import console from 'node:console';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '../..');
const node = (script, ...args) => [process.execPath, [script, ...args]];
const tsx = (script, ...args) => [process.execPath, ['--import', 'tsx', script, ...args]];
const CHECKS = [
  { what: 'sizes from the page’s scale', run: node('dev/scripts/theme-scale.mjs', '--check'), fix: 'node dev/scripts/theme-scale.mjs' },
  { what: 'the lists made from the table of what is shared', run: node('dev/scripts/shared-lists.mjs'), fix: 'node dev/scripts/shared-lists.mjs --write' },
  { what: 'the JSON Schemas published for authors', run: tsx('dev/scripts/json-schemas.ts', '--check'), fix: 'pnpm schemas' },
  { what: 'Kuraa’s own manifests’ "may"', run: tsx('dev/scripts/may-lists.ts', '--check'), fix: 'pnpm exec tsx dev/scripts/may-lists.ts' },
  { what: 'Kuraa’s own components’ lists, made from their manifests', run: node('dev/scripts/own-components.mjs', '--check'), fix: 'node dev/scripts/own-components.mjs' },
  { what: 'the decision records’ index', run: node('dev/scripts/decisions.mjs', '--check'), fix: 'node dev/scripts/decisions.mjs --write' },
  { what: 'Kuraa’s own English pack', run: tsx('dev/scripts/english-pack.ts', '--check'), fix: 'pnpm english' },
  { what: 'the kits’ dependencies', run: node('dev/scripts/kits.mjs', '--check'), say: 'take one of the ring’s dependencies out (a service of another component can be asked for by its name: servicePoint)' },
  { what: 'the licences of the packages from npm', run: node('dev/scripts/third-party-licences.mjs', '--check-npm'), say: 'not known to go with the AGPL: replace the package, or, where its licence does go with it, add that to TAKEN in dev/scripts/third-party-licences.mjs' },
  { what: 'the markers of transitions', run: node('dev/scripts/transitions.mjs', '--check'), say: 'each names a record there is, and the version it may go in (node dev/scripts/transitions.mjs --check says which)' },
  { what: 'the browser specs', run: node('dev/scripts/stale-specs.mjs'), say: 'look for names the app no longer has (bring them to its own; node dev/scripts/stale-specs.mjs says them)' },
];

const results = await Promise.all(
  CHECKS.map(
    (c) =>
      new Promise((done) =>
        execFile(c.run[0], c.run[1], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) =>
          done({ ...c, ok: !error, said: `${stdout}${stderr}`.trim() }),
        ),
      ),
  ),
);
const failed = results.filter((r) => !r.ok);
for (const r of failed) {
  console.error(`lint-made: ${r.what} — ${r.say ?? `not as made (${r.fix} makes them so)`}:`);
  if (r.said) console.error(r.said.replace(/^/gm, '  '));
}
process.exit(failed.length ? 1 : 0);
