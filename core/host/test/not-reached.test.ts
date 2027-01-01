// Which failures of a try mean the device is on and only the way to it is shut (1157): those HyperDHT gives once it has answered.
import { EventEmitter } from 'node:events';
import { expect, it } from 'vitest';
import { whenNotReached } from '../src/peers/pair-diagnosis.js';

it('tells of a device that answered and no connection got through to, not of one that is not there', () => {
  const told = (code: string) => {
    let n = 0;
    const socket = new EventEmitter();
    whenNotReached(socket, () => n++);
    socket.emit('error', Object.assign(new Error(code), { code }));
    return n;
  };
  expect(['HOLEPUNCH_ABORTED', 'HOLEPUNCH_DOUBLE_RANDOMIZED_NATS', 'CANNOT_HOLEPUNCH'].map(told)).toEqual([1, 1, 1]);
  // A notice it left behind, or none: it may well be off.
  expect(['PEER_NOT_FOUND', 'PEER_CONNECTION_FAILED', 'SUSPENDED'].map(told)).toEqual([0, 0, 0]);
});
