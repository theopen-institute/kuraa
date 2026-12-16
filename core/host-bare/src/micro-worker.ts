// micro.ts's worker: each message answered with one shaped as libgitWorker's answers (repositoryThreaded.ts), so that a
// call's round trip between threads is timed alone.
import { parentPort } from 'node:worker_threads';

parentPort!.on('message', (m: { id: number; args: unknown[] }) => parentPort!.postMessage({ t: 'done', id: m.id, value: m.args[0] }));
