// Headless room clients for integration tests, their documents ProseMirror's of a schema (0627): the session's
// headless client with ProseMirror's binding given.
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { connectHeadless as connect, type HeadlessClient as Client } from '@kuraa-writer/session/testing';
import type { PresenceUser } from '@kuraa-writer/session/model';
import { roomContent } from './index.js';

export { featureUpdate } from '@kuraa-writer/session/testing';

export type HeadlessClient = Client<PMNode>;

export function connectHeadless(opts: { url: string; room: string; token: string; user: PresenceUser; schema: Schema }): HeadlessClient {
  const { schema, ...rest } = opts;
  return connect({ ...rest, content: roomContent(schema) });
}
