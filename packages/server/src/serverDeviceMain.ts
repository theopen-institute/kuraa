// A server device's process, from the repository (docs/decisions/0795-each-server-device-in-a-process-of-its-own.md):
// what a server started from its source (pnpm server, the tests) starts by tsx for each person signed in to it. Released,
// the program itself is (apps/kuraa's release.ts: `kuraa server-device-process <id>`). Started by the server alone, over an IPC channel.
// First: libgit2's thread starts while the rest is evaluated (0358).
import '@kuraa-writer/host/early';
import { runServerDeviceProcess } from './serverDeviceProcess.js';

process.exit(await runServerDeviceProcess());
