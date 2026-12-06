// What passes between a host and its render page (0300), on the page's WebSocket (the core's: the host's hub and the
// app's render page speak it, and a renderer gives only the programs and their files, 0426 H7): a job and what it came to, each one
// binary message (their files are bytes, often large: no base64); the rest, a few words of JSON.
//
//   page → host  {type:'hello', token, programs}   the hub's access code, and the programs the page has
//   host → page  {type:'ready'}                     let in
//   host → page  job (binary)                       {type:'job', id, program, args} and its files
//   host → page  {type:'stop', id}                  the job given up: its program is stopped
//   page → host  done (binary)                      {type:'done', id, code, said, error?} and the files it wrote
//   page → host  {type:'failed', id, message}       it could not run the job (its worker failed), or the step
//   host → page  {type:'opaque', id, step, input}   one of OPAQUE's steps (pairing words, 0171), for a host that has
//                                                   no WebAssembly to run @serenity-kit/opaque itself (an iPhone's)
//   page → host  {type:'answer', id, output?}       what the step gave (none: wrong words, at the client's finish)
//
// A binary message: the length of its head (4 bytes, little-endian), its head (JSON, its files' paths and lengths as
// `files`), then the files' bytes one after another.

/** A job's files, by path, as bytes: run-kit's `JobFiles`. */
type JobFiles = Record<string, Uint8Array>;

export const RENDER_PAGE_PATH = '/hub/render-page';
/** Where the hub serves the programs the page runs (0300): each renderer's `page` says what its files are (H7). */
export const RENDER_TOOLS_PATH = '/hub/render-tools/';

export interface JobHead {
  type: 'job';
  id: number;
  program: string;
  args: string[];
}
export interface DoneHead {
  type: 'done';
  id: number;
  code: number;
  said: string;
  error?: string;
}
/** OPAQUE's steps a page runs, as `side.function` of @serenity-kit/opaque: each takes and gives plain data. */
export const OPAQUE_STEPS = [
  'server.createSetup',
  'server.createRegistrationResponse',
  'server.startLogin',
  'server.finishLogin',
  'client.startRegistration',
  'client.finishRegistration',
  'client.startLogin',
  'client.finishLogin',
] as const;
export type OpaqueStep = (typeof OPAQUE_STEPS)[number];

export type PageSays =
  | { type: 'hello'; token: string; programs: string[] }
  | { type: 'failed'; id: number; message: string }
  | { type: 'answer'; id: number; output?: unknown };
export type HostSays = { type: 'ready' } | { type: 'stop'; id: number } | { type: 'opaque'; id: number; step: OpaqueStep; input: unknown };

/** A head and its files as one binary message. */
export function pack(head: JobHead | DoneHead, files: JobFiles): Uint8Array<ArrayBuffer> {
  const entries = Object.entries(files);
  const headBytes = new TextEncoder().encode(JSON.stringify({ ...head, files: entries.map(([p, b]) => [p, b.byteLength]) }));
  const total = 4 + headBytes.byteLength + entries.reduce((n, [, b]) => n + b.byteLength, 0);
  const out = new Uint8Array(total);
  new DataView(out.buffer).setUint32(0, headBytes.byteLength, true);
  out.set(headBytes, 4);
  let at = 4 + headBytes.byteLength;
  for (const [, b] of entries) {
    out.set(b, at);
    at += b.byteLength;
  }
  return out;
}

/** A binary message as its head and files (each a view on the message), or null if it is not one. */
export function unpack<T extends JobHead | DoneHead>(message: Uint8Array): { head: T; files: JobFiles } | null {
  try {
    if (message.byteLength < 4) return null;
    const view = new DataView(message.buffer, message.byteOffset, message.byteLength);
    const headLength = view.getUint32(0, true);
    if (4 + headLength > message.byteLength) return null;
    const head = JSON.parse(new TextDecoder().decode(message.subarray(4, 4 + headLength))) as T & { files?: unknown };
    if (!head || typeof head !== 'object' || !Array.isArray(head.files)) return null;
    const files: JobFiles = {};
    let at = 4 + headLength;
    for (const entry of head.files as unknown[]) {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Number.isInteger(entry[1]) || entry[1] < 0) return null;
      const [path, length] = entry as [string, number];
      if (at + length > message.byteLength) return null;
      files[path] = message.subarray(at, at + length);
      at += length;
    }
    if (at !== message.byteLength) return null;
    delete head.files;
    return { head, files };
  } catch {
    return null;
  }
}
