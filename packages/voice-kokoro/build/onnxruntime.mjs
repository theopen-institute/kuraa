// ONNX Runtime as Kuraa carries or fetches it (decisions 0254, 0271): which of onnxruntime-node's files each platform
// needs, and how a bundle of onnxruntime-node loads its binding from a folder it is given. Shared by the desktop app's
// staging (apps/tauri/scripts/stage.mjs) and the release of Kuraa's own (onnxruntime-release.mjs), so that what the
// release publishes is what the app carried.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { Buffer } from 'node:buffer';
import { build } from 'esbuild';

const PACKAGE = resolve(import.meta.dirname, '..');

/**
 * The platforms the desktop app is released for that onnxruntime-node has builds for (an Intel Mac has none), as
 * process.platform-process.arch names them.
 */
export const PLATFORMS = ['darwin-arm64', 'linux-x64', 'linux-arm64', 'win32-x64'];

/** onnxruntime-node as installed for @kuraa-writer/voice-kokoro: its folder and version. */
export function installed() {
  const dir = dirname(createRequire(join(PACKAGE, 'package.json')).resolve('onnxruntime-node/package.json'));
  return { dir, version: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version };
}

/** Where onnxruntime-node's build for a platform is. */
export const binDir = (platform) => {
  const [os, cpu] = platform.split('-');
  return join(installed().dir, 'bin/napi-v6', os, cpu);
};

/**
 * What a platform needs of its build: the binding and the library it links. Not a Mac's library a second time by its
 * whole version (the binding asks for libonnxruntime.1.dylib), nor Windows' DirectML and dxcompiler: Kokoro runs on
 * the processor, and onnxruntime.dll loads DirectML only when a session asks for it (a delayed import) and dxcompiler
 * only for WebGPU. 39 MB of Windows' 70 MB.
 */
export function runtimeFiles(platform) {
  return readdirSync(binDir(platform))
    .filter((f) => !/^libonnxruntime\.\d+\.\d+\.\d+\.dylib$/.test(f) && !/^(DirectML|dxcompiler)\.dll$/i.test(f))
    .sort();
}

/** Where a bundle's onnxruntime-node finds the folder it loads from: set by @kuraa-writer/voice-kokoro (speak.ts) before it loads. */
export const RUNTIME_DIR_KEY = "Symbol.for('kuraa.onnxruntime.dir')";

/**
 * An esbuild plugin: onnxruntime-node's binding.js loading its binding from the folder @kuraa-writer/voice-kokoro gives
 * (globalThis[Symbol.for('kuraa.onnxruntime.dir')]); where none is given, from `fallback` (an expression: the folder
 * the app carries it in, where it does), else not at all. The library is found beside the binding (@loader_path,
 * $ORIGIN, the addon's own folder on Windows).
 */
export function bindingPlugin(fallback = null) {
  return {
    name: 'onnxruntime-binding',
    setup(b) {
      b.onLoad({ filter: /[\\/]onnxruntime-node[\\/]dist[\\/]binding\.js$/ }, (args) => {
        const own = readFileSync(args.path, 'utf8');
        const given = `globalThis[${RUNTIME_DIR_KEY}]`;
        const dir = fallback ? `(${given} || ${fallback})` : `(${given} || (() => { throw new Error('ONNX Runtime has not been fetched yet'); })())`;
        const contents = own.replace(
          /require\(`\.\.\/bin\/napi-v6\/\$\{process\.platform\}\/\$\{process\.arch\}\/onnxruntime_binding\.node`\)/,
          `require(require('node:path').join(${dir}, 'onnxruntime_binding.node'))`,
        );
        if (contents === own) throw new Error('onnxruntime-node loads its binding otherwise than onnxruntime.mjs knows: look at its dist/binding.js');
        return { loader: 'js', contents };
      });
    },
  };
}

// A model of one node, y = x · x on a float tensor of two, written out in ONNX's protobuf: enough to see the runtime
// load and compute, without a file of its own.
const varint = (n) => {
  const b = [];
  for (; n > 127; n >>>= 7) b.push((n & 127) | 128);
  b.push(n);
  return Buffer.from(b);
};
const int = (no, n) => Buffer.concat([varint(no << 3), varint(n)]);
const bytes = (no, b) => Buffer.concat([varint((no << 3) | 2), varint(b.length), b]);
const str = (no, s) => bytes(no, Buffer.from(s));
const msg = (no, ...parts) => bytes(no, Buffer.concat(parts));
// ValueInfoProto: name, TypeProto { tensor_type { elem_type FLOAT, shape { dim { dim_value 2 } } } }.
const tensor = (name) => Buffer.concat([str(1, name), msg(2, msg(1, int(1, 1), msg(2, msg(1, int(1, 2)))))]);
const MODEL = Buffer.concat([
  int(1, 8), // ir_version
  msg(8, int(2, 13)), // opset_import { version 13 }
  msg(7, msg(1, str(1, 'x'), str(1, 'x'), str(2, 'y'), str(4, 'Mul')), str(2, 'square'), msg(11, tensor('x')), msg(12, tensor('y'))),
]);

/** Load onnxruntime-node as the app's bundle does, from `dir`, with `node`, and run the model: what it printed, or throws. */
export async function probe(dir, node = execPath) {
  const work = mkdtempSync(join(tmpdir(), 'kuraa-ort-probe-'));
  try {
    const script = join(work, 'probe.cjs');
    await build({
      stdin: {
        contents: `(async () => {
          globalThis[Symbol.for('kuraa.onnxruntime.dir')] = process.argv[2];
          const ort = await import('onnxruntime-node');
          const session = await ort.InferenceSession.create(require('node:fs').readFileSync(process.argv[3]));
          const out = await session.run({ x: new ort.Tensor('float32', Float32Array.from([2, 3]), [2]) });
          process.stdout.write('computed ' + Array.from(out.y.data).join(', ') + '\\n');
        })().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\\n'); process.exit(1); });`,
        resolveDir: PACKAGE,
        loader: 'js',
      },
      outfile: script,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      logLevel: 'warning',
      plugins: [bindingPlugin()],
    });
    writeFileSync(join(work, 'square.onnx'), MODEL);
    const said = execFileSync(node, [script, dir, join(work, 'square.onnx')], { encoding: 'utf8' }).trim();
    if (said !== 'computed 4, 9') throw new Error(`ONNX Runtime from ${dir} computed otherwise: ${said}`);
    return said;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
