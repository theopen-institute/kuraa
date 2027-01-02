// Document details' page part (0094, 0210; 0417 §3): its parts of the inspector (a document's synopsis; its label,
// status and keywords, keywords as coloured tags; the workspace's own fields), a label's colour by each document in the
// file tree (its label and status said on pointing: a file mark, `kuraa.file-marks`, 0417 §6), the details of documents
// chosen together, all at once (1159, on their menu), and its settings
// (`shell.settings`): the label's and the status's names, the workspace's statuses, fields and colours. What those
// settings say of the fields it gives other components too (`details.fields`, 1118).
//
// Sealed (0426): it imports only what the page shares (the kit, the inspector's and sets' contracts, feature-ui, Vue) and
// its own files; its look is its own (`styles`, from styles.css, every class it draws starting "details-"), the classes
// its sections share its own too (`details-section-field`, `-quiet`, `-link`, with the inspector's rules for its own).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It reads a document's
// details from its header, as its type reads it (`header.read`), never its nodes.
import { createApp, defineAsyncComponent, watch, type Component } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, offer, SHELL_MENUS_2, SHELL_SETTINGS, type FileMark, type PageContext } from '@kuraa-writer/page-kit';
import { SECTIONS, type InspectorHere, type InspectorSection } from '@kuraa-writer/inspector/contract';
import DetailsSection from './DetailsSection.vue';
import FieldsSection from './FieldsSection.vue';
import { DETAILS_FIELDS } from './contract.js';
import { hasDetails } from './details.js';
import { detailsFields, forget, known, labelColours, load, namesOf } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const DetailsSettings = defineAsyncComponent(() => import('./DetailsSettings.vue'));
const SeveralDetails = defineAsyncComponent(() => import('./SeveralDetails.vue'));

/** A section drawn by a Vue component of its own, given this component's context and where it is. */
const drawn = (ctx: PageContext, component: Component, more: Record<string, unknown> = {}) => (element: HTMLElement, here: InspectorHere) => {
  const app = createApp(component, { ctx, here, ...more });
  app.mount(element);
  return () => app.unmount();
};

/** The details of several documents, in a dialog of their own (1159). */
function showSeveral(ctx: PageContext, paths: readonly string[]): void {
  ctx.window.dialog((element, shown) => {
    const app = createApp(SeveralDetails, { ctx, paths, onClose: () => shown.close() });
    app.mount(element);
    return () => app.unmount();
  }, { label: S.several(paths.length), testid: 'details-several', className: 'details-several', away: true });
}

/** Its sections of the inspector, each about a document whose type keeps a header (0123), the only ones with details. */
function sections(ctx: PageContext): InspectorSection[] {
  const shows = (path: string) => hasDetails(ctx.files.typeOf(path));
  return [
    { id: 'synopsis', label: S.synopsisSection, about: 'document', order: 10, shows, mount: drawn(ctx, DetailsSection, { part: 'synopsis' }) },
    { id: 'details', label: S.detailsSection, about: 'document', order: 20, shows, mount: drawn(ctx, DetailsSection, { part: 'details' }) },
    { id: 'fields', label: S.fieldsSection, about: 'document', order: 30, shows, mount: drawn(ctx, FieldsSection) },
  ];
}

export const detailsPage = definePage('details', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  const fields = detailsFields(ctx);
  // The marks say a label by its name and its colour, which the workspace's settings may change (1118).
  const stopMarks = watch(() => JSON.stringify([namesOf(ctx), labelColours(ctx)]), () => ctx.files.marksChanged());
  return {
    // A document's header set by its path (0136): what was typed in a section for a document no longer the open one.
    contributes: [
      ...sections(ctx).map((s) => contribute(SECTIONS, s)),
      // A document's label, as a fact about its file (0417 §6): its colour, its label and status in words.
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          const d = known.value[path];
          if (!d?.label) return null;
          return { label: S.mark(namesOf(ctx), d.label, d.status), color: fields.labelColour(d.label), testid: `mark:label:${path}` };
        },
      }),
      // Documents chosen together (1159): their details, all at once.
      contribute(SHELL_MENUS_2, {
        fileMenu: (_path, together) => (together?.every((p) => hasDetails(ctx.files.typeOf(p)))
          ? [{ label: S.severalMenu(together.length), testid: 'context:details', run: () => showSeveral(ctx, together) }]
          : []),
      }),
      // The fields' names, the workspace's statuses, fields and colours, in Settings.
      contribute(SHELL_SETTINGS, {
        place: 'workspace',
        label: S.settings,
        inline: true,
        mount(root) {
          const app = createApp(DetailsSettings, { ctx });
          app.mount(root);
          return () => app.unmount();
        },
      }),
    ],
    services: [offer(DETAILS_FIELDS, fields)],
    styles: STYLES,
    close() {
      stopMarks();
      forget();
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default detailsPage;
