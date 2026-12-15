// `platform.onnx` (0812): models run by the device's own app. A file for each point since 0792 R7; the kit's entry gives them all.

/** A tensor given to a model or given back: its name in the model, its numbers, and its shape. */
export type OnnxTensor =
  | { name: string; type: 'float32'; dims: number[]; data: Float32Array }
  | { name: string; type: 'int64'; dims: number[]; data: BigInt64Array };

/** How a model is run: on how many threads (1 where unsaid). */
export interface OnnxOptions {
  threads?: number;
}

/**
 * A model of the ONNX format run by ONNX Runtime in the device's own app (0812: an iPhone's, whose host runs no native
 * code of its own but what it carries), the host's side only: Kokoro's voice there. On the CPU; while the app is in the
 * background, paced to stay within what the system lets an app spend there (iOS ends one that takes 80% of a core
 * over a minute). One run at a time for each model.
 */
export interface OnnxService {
  /** The model in the file at this absolute path, loaded: a number naming it. Thrown where it could not be. */
  open(path: string, options?: OnnxOptions): Promise<number>;
  /** A run of the model: its outputs, by the names `outputs` says, each as it gave it. Thrown where it failed. */
  run(model: number, inputs: OnnxTensor[], outputs: string[]): Promise<OnnxTensor[]>;
  /** The model let go of (its memory the app's again). */
  close(model: number): Promise<void>;
}
