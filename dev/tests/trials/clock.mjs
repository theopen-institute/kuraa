// Preloaded into a Node device by the trials (harness.ts, --import): its clock ahead by CLOCK_AHEAD ms, so that what
// the days bring (a word said again daily, one passed over after a fortnight) is met without waiting for them.
import process from 'node:process';
const ahead = Number(process.env.CLOCK_AHEAD ?? 0);
if (ahead) {
  const Real = Date;
  const now = () => Real.now() + ahead;
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, as) => Reflect.construct(target, args.length ? args : [now()], as),
    apply: () => new Real(now()).toString(),
    get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
  });
}
