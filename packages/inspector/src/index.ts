// The inspector (docs/decisions/0210-the-inspector.md): a column beside the
// document, open until closed, of sections components contribute (its point,
// `inspector.sections`), and its own: the document's notes, the workspace's,
// and when the document was made and last changed. Its host half makes a notes
// file when one is first written in; after that, a notes file is a document as
// any other, edited live, kept and moved with its document (0109).
//
//   its routes   GET notes?document=   whether the document's notes (or, with none, the workspace's) are there
//                POST notes            { document? }: the file made, empty, where there is none
import { defineFeature, type FeatureContext, type FeatureRequest, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { notesOf, PROJECT_NOTES } from './contract.js';

export { notesOf, PROJECT_NOTES } from './contract.js';

class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const answer = async (fn: () => Promise<Json>): Promise<FeatureResponse> => {
  try {
    return { body: await fn() };
  } catch (e) {
    if (e instanceof Refused) return { status: e.status, body: { message: e.message } };
    throw e;
  }
};

/** The notes a request names: a document's (`document`, one the workspace has, with a header), or the workspace's. */
async function notesFor(ctx: FeatureContext, document: unknown): Promise<{ path: string; of: string | null }> {
  if (document === undefined || document === null || document === '') return { path: PROJECT_NOTES, of: null };
  if (typeof document !== 'string' || document.split('/').some((s) => s === '..' || s === '.' || s === '')) throw new Refused(400, 'document: a document of the workspace');
  if (!(await ctx.list()).includes(document) || ctx.belongsTo(document) !== null) throw new Refused(404, `There is no document ${document}`);
  if (!ctx.typeOf(document)) throw new Refused(400, `${document} is not a document`);
  return { path: notesOf(document), of: document };
}

export const inspectorFeature = defineFeature({
  id: 'inspector',
  label: 'Inspector',
  description: 'A column beside the document of its synopsis, details, fields, words, notes, bookmarks and history, open until closed.',
  onByDefault: true,
  open(ctx: FeatureContext) {
    return {
      routes: [
        {
          method: 'GET',
          path: 'notes',
          handle: (req: FeatureRequest) => answer(async () => {
            const { path } = await notesFor(ctx, req.query.get('document'));
            return { path, there: (await ctx.read(path)) !== null };
          }),
        },
        {
          method: 'POST',
          path: 'notes',
          handle: (req: FeatureRequest) => answer(async () => {
            const body = (req.body ?? {}) as Record<string, unknown>;
            const { path, of } = await notesFor(ctx, body.document);
            if ((await ctx.read(path)) !== null) return { path, made: false };
            const made = await ctx.create([{ path, text: '' }], { message: of ? `Notes for ${of}` : 'Notes for the workspace', by: req.person });
            if (!made.created.length) throw new Refused(403, made.skipped[0]?.why ?? `${path} could not be made`);
            return { path, made: true };
          }),
        },
      ],
    };
  },
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default inspectorFeature;
