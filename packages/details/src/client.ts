// Document details' client half (0094, 0210): its parts of the inspector (a
// document's synopsis; its label, status and keywords, keywords as coloured
// tags; the workspace's own fields), a label's colour by each document in the
// file tree (its label and status said on pointing: a file mark, `kuraa.file-marks`,
// 0417 §6), and its settings: the workspace's statuses, fields and keywords' colours.
import { createApp, type Component } from 'vue';
import { contribute, defineClientFeature, KURAA_FILE_MARKS, type FeatureClientContext, type FileMark } from '@kuraa/feature-kit/client';
import { SECTIONS, type InspectorHere, type InspectorSection } from '@kuraa/inspector/contract';
import DetailsSection from './DetailsSection.vue';
import DetailsSettings from './DetailsSettings.vue';
import FieldsSection from './FieldsSection.vue';
import { hasDetails, labelColour } from './details.js';
import { forget, known, load } from './store.js';
import { S } from './strings.js';

/** This component's context while it is in use, for its sections of the inspector. */
let active: FeatureClientContext | null = null;

/** A section drawn by a Vue component of its own, given this component's context and where it is. */
const drawn = (component: Component, more: Record<string, unknown> = {}) => (element: HTMLElement, here: InspectorHere) => {
  if (!active) return () => {};
  const app = createApp(component, { ctx: active, here, ...more });
  app.mount(element);
  return () => app.unmount();
};
/** A document whose type keeps a header (0123), the only ones with details. */
const shows = (path: string) => hasDetails(active?.typeOf(path));

const sections: InspectorSection[] = [
  { id: 'synopsis', label: S.synopsisSection, about: 'document', order: 10, shows, mount: drawn(DetailsSection, { part: 'synopsis' }) },
  { id: 'details', label: S.detailsSection, about: 'document', order: 20, shows, mount: drawn(DetailsSection, { part: 'details' }) },
  { id: 'fields', label: S.fieldsSection, about: 'document', order: 30, shows, mount: drawn(FieldsSection) },
];

export const detailsClient = defineClientFeature({
  id: 'details',
  // A document's header set by its path (0136): what was typed in a section for a document no longer the open one.
  contributes: [
    ...sections.map((s) => contribute(SECTIONS, s)),
    // A document's label, as a fact about its file (0417 §6): its colour, its label and status in words.
    contribute(KURAA_FILE_MARKS, {
      mark(path): FileMark | null {
        const d = known.value[path];
        if (!d?.label) return null;
        return { label: S.mark(d.label, d.status), color: labelColour(d.label), testid: `mark:label:${path}` };
      },
    }),
  ],
  activate(ctx) {
    active = ctx;
    forget();
    void load(ctx);
    const stop = ctx.onMessage(() => void load(ctx));
    return () => {
      stop();
      forget();
      if (active === ctx) active = null;
    };
  },
  settings: { workspace: { label: S.settings, inline: true, mount: mountSettings } },
});

/** The workspace's statuses, fields and keywords' colours, in Settings. */
function mountSettings(root: HTMLElement, ctx: FeatureClientContext): () => void {
  const app = createApp(DetailsSettings, { ctx });
  app.mount(root);
  return () => app.unmount();
}

// Its manifest's client module (0333): the feature's client half.
export default detailsClient;
