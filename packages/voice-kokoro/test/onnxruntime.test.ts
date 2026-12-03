// ONNX Runtime as the desktop app fetches it with Kokoro's model (decision 0271): the files each platform needs of
// onnxruntime-node's build (build/onnxruntime.mjs), loaded as the app's bundle loads them, from a folder of those
// files alone, and run on a model; onnxruntime-node's version the one sources.json's release is for.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a script, not typed
import { binDir, installed, PLATFORMS, probe, runtimeFiles } from '../build/onnxruntime.mjs';
import sources from '../src/sources.json' with { type: 'json' };

const here = `${process.platform}-${process.arch}`;

describe('ONNX Runtime, fetched with Kokoro', () => {
  it('is for the version of onnxruntime-node the host loads it with', () => {
    expect((installed() as { version: string }).version).toBe(sources.onnxruntime.version);
    expect(sources.onnxruntime.release).toBe(`onnxruntime-v${sources.onnxruntime.version}-kuraa`);
  });

  it('is the binding and its library: not a Mac’s library twice, nor Windows’ DirectML and dxcompiler', () => {
    expect(runtimeFiles('darwin-arm64')).toEqual(['libonnxruntime.1.dylib', 'onnxruntime_binding.node']);
    expect(runtimeFiles('linux-x64')).toEqual(['libonnxruntime.so.1', 'onnxruntime_binding.node']);
    expect(runtimeFiles('linux-arm64')).toEqual(['libonnxruntime.so.1', 'onnxruntime_binding.node']);
    expect(runtimeFiles('win32-x64')).toEqual(['onnxruntime.dll', 'onnxruntime_binding.node']);
  });

  it.runIf((PLATFORMS as string[]).includes(here))('loads from a folder of those files alone, as the app’s bundle does, and runs a model', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-ort-'));
    try {
      for (const f of runtimeFiles(here) as string[]) copyFileSync(join(binDir(here) as string, f), join(dir, f));
      expect(await probe(dir)).toBe('computed 4, 9');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
