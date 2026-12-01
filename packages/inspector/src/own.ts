// The inspector's own sections (0200): the document's notes, its history, and the workspace's notes.
import { createApp, type Component } from 'vue';
import type { FeaturePanelContext } from '@kuraa/feature-kit/client';
import type { InspectorHere, InspectorSection } from './contract.js';
import HistorySection from './HistorySection.vue';
import NotesSection from './NotesSection.vue';
import { S } from './strings.js';

/** A section drawn by a Vue component of its own, given the inspector's context, where it is, and `props`. */
const drawn = (component: Component, ctx: FeaturePanelContext, props: (here: InspectorHere) => Record<string, unknown>) =>
  (element: HTMLElement, here: InspectorHere) => {
    const app = createApp(component, { ctx, here, ...props(here) });
    app.mount(element);
    return () => app.unmount();
  };

export const notesSection = (ctx: FeaturePanelContext): InspectorSection => ({
  id: 'notes',
  label: S.notes,
  about: 'document',
  order: 40,
  mount: drawn(NotesSection, ctx, (here) => ({ document: here.path() })),
});

export const historySection = (ctx: FeaturePanelContext): InspectorSection => ({
  id: 'history',
  label: S.history,
  about: 'document',
  order: 80,
  shut: true,
  mount: drawn(HistorySection, ctx, (here) => ({ path: here.path() })),
});

export const projectNotesSection = (ctx: FeaturePanelContext): InspectorSection => ({
  id: 'project-notes',
  label: S.projectNotes,
  about: 'workspace',
  order: 90,
  shut: true,
  mount: drawn(NotesSection, ctx, () => ({ document: null })),
});
