// The page's points the core reads (0417 step 4c): a feature's own contributions to the editor's points, the sidebar's
// views and file marks, where its manifest names the point, beside what its feature 4 members are as contributions
// (feature4Editor.ts), each closing over its own context; one not named, or of another major, refused and said.
import { describe, expect, it } from 'vitest';
import { contribute, defineClientFeature, extensionPoint, KURAA_FILE_MARKS, type FeatureClientContext, type FeaturePoints, type FeatureStatus, type FileMarks } from '@kuraa/feature-kit/client';
import { EDITOR_FOOTER, EDITOR_PLUGINS, type EditorDocument, type FooterDocument } from '@kuraa/editor/contract';
import { SIDEBAR_VIEWS, type ViewNavigation } from '@kuraa/sidebar/contract';
import { contributedTo, contributes, pointRefusals } from '../src/pointsInUse.js';
import type { ActiveFeature } from '../src/features.js';

const points = (p: Partial<FeaturePoints> = {}): FeaturePoints => ({ requires: {}, uses: {}, provides: {}, may: [], ...p });
const status = (id: string, p?: FeaturePoints): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, ...(p ? { points: p } : {}) });
const active = (feature: ReturnType<typeof defineClientFeature>, p?: FeaturePoints, ctx: Partial<FeatureClientContext> = {}): ActiveFeature =>
  ({ feature, status: status(feature.id, p), ctx: ctx as FeatureClientContext });

describe('the points the core reads', () => {
  it('take a feature’s own contributions where its manifest names the point, and its feature 4 members beside them', () => {
    const own = active(defineClientFeature({ id: 'labels', contributes: [contribute(KURAA_FILE_MARKS, { mark: (p) => (p === 'a.md' ? { label: 'Draft' } : null) })] }), points({ uses: { 'kuraa.file-marks': '1.0' } }));
    const old = active(defineClientFeature({ id: 'compile', marks: (p, ctx) => (p === 'a.md' ? { label: `In ${(ctx as unknown as { book: string }).book}` } : null) }), points(), { book: 'the book' } as never);
    const marks = contributedTo([own, old], KURAA_FILE_MARKS).map(({ active: a, value }) => [a.feature.id, value.mark('a.md')?.label ?? null]);
    // The feature 4 member closes over its own context, as a page part's contribution does.
    expect(marks).toEqual([['labels', 'Draft'], ['compile', 'In the book']]);
    expect(contributes(old, KURAA_FILE_MARKS)).toBe(true);
    expect(contributes(old, EDITOR_FOOTER)).toBe(false);
  });

  it('refuse a feature’s own contributions its manifest does not name, or of another major, and say so', () => {
    const unnamed = active(defineClientFeature({ id: 'quiet', contributes: [contribute(KURAA_FILE_MARKS, { mark: () => ({ label: 'x' }) })] }), points());
    const other = active(defineClientFeature({ id: 'later', contributes: [contribute(extensionPoint<FileMarks>('kuraa.file-marks', 2), { mark: () => ({ label: 'x' }) })] }), points({ uses: { 'kuraa.file-marks': '2.0' } }));
    expect(contributedTo([unnamed, other], KURAA_FILE_MARKS)).toEqual([]);
    expect(pointRefusals([unnamed, other]).map((r) => [r.feature, r.text])).toEqual([
      ['quiet', expect.stringContaining('its manifest does not name it')],
      ['later', expect.stringContaining('written for kuraa.file-marks@2')],
    ]);
    // Before the host has said a manifest (navigation as the page starts), a feature's own are taken.
    expect(contributedTo([active(unnamed.feature)], KURAA_FILE_MARKS)).toHaveLength(1);
  });

  it('give a feature 4 page half’s editor, foot and views their old contexts: the point’s own and the feature’s together', () => {
    const seen: string[] = [];
    const feature = defineClientFeature({
      id: 'words',
      editor: (ctx) => {
        seen.push(`editor ${ctx.path} ${String((ctx as unknown as { mine: boolean }).mine)}`);
        return { plugins: () => [] };
      },
      documentFooter: (ctx) => ({ text: `${ctx.path} ${ctx.source ? 'source' : 'rich'}` }),
      views: [{ id: 'list', label: 'List', keys: 'Mod-Shift-l', mount: (_el, ctx) => {
        seen.push(`view ${ctx.workspaceName()} ${String((ctx as unknown as { mine: boolean }).mine)}`);
        return () => undefined;
      } }],
    });
    const a = active(feature, points(), { mine: true } as never);
    const [plugins] = contributedTo([a], EDITOR_PLUGINS);
    plugins!.value.open({ path: 'a.md' } as EditorDocument);
    const [foot] = contributedTo([a], EDITOR_FOOTER);
    expect(foot!.value.line({ path: 'a.md', source: true } as FooterDocument)).toEqual({ text: 'a.md source' });
    const [view] = contributedTo([a], SIDEBAR_VIEWS);
    expect([view!.value.id, view!.value.label, view!.value.keys]).toEqual(['list', 'List', 'Mod-Shift-l']);
    view!.value.mount({} as HTMLElement, { workspaceName: () => 'Notes' } as ViewNavigation);
    expect(seen).toEqual(['editor a.md true', 'view Notes true']);
    // Made once for the feature in use: the same contributions each time they are read.
    expect(contributedTo([a], SIDEBAR_VIEWS)[0]!.value).toBe(view!.value);
  });
});
