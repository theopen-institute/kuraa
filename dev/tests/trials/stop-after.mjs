// Preloaded into a Node device by the trials (harness.ts, --import): every file given its name (rename, link) is a
// step of what the device does that lasts. Once armed (the file STOP_ARM exists, or always where none is named), each
// step is written to STOP_TRACE, and the process is killed (SIGKILL: the app gone with no warning) before or after the
// STOP_NTH step whose path matches STOP_AT.
import fs from 'node:fs';
import process from 'node:process';
import { syncBuiltinESMExports } from 'node:module';
const { STOP_AT, STOP_NTH = '1', STOP_WHEN = 'after', STOP_ARM, STOP_TRACE } = process.env;
if (STOP_AT || STOP_TRACE) {
  const at = STOP_AT ? new RegExp(STOP_AT) : null;
  let n = 0;
  const armed = () => !STOP_ARM || fs.existsSync(STOP_ARM);
  const short = (p) => String(p).replace(process.env.HOME ?? '\0', '~');
  const die = () => process.kill(process.pid, 'SIGKILL');
  const step = (when, to) => {
    if (!armed()) return;
    const p = short(to);
    if (when === 'after' && STOP_TRACE) fs.appendFileSync(STOP_TRACE, `${p}\n`);
    if (at && at.test(p)) {
      if (when === 'before') n++;
      if (n === Number(STOP_NTH) && when === STOP_WHEN) {
        if (STOP_TRACE) fs.appendFileSync(STOP_TRACE, `KILLED ${when} ${p}\n`);
        die();
      }
    }
  };
  const wrapAsync = (orig) => async function (from, to, ...rest) {
    step('before', to);
    const r = await orig.call(this, from, to, ...rest);
    step('after', to);
    return r;
  };
  const wrapSync = (orig) => function (from, to, ...rest) {
    step('before', to);
    const r = orig.call(this, from, to, ...rest);
    step('after', to);
    return r;
  };
  const wrapCb = (orig) => function (from, to, ...rest) {
    step('before', to);
    const cb = rest.pop();
    return orig.call(this, from, to, ...rest, (...a) => {
      if (!a[0]) step('after', to);
      cb(...a);
    });
  };
  for (const name of ['rename', 'link']) {
    fs.promises[name] = wrapAsync(fs.promises[name]);
    fs[`${name}Sync`] = wrapSync(fs[`${name}Sync`]);
    fs[name] = wrapCb(fs[name]);
  }
  syncBuiltinESMExports();
}
