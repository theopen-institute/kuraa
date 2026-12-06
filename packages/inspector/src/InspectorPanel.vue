<script setup lang="ts">
// The inspector (0210): the sections components contribute (`inspector.sections`)
// and its own, one under another, each opened and shut by its heading and left so
// on this device. A document's sections are drawn again for each document
// opened; the workspace's stay as they are.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { browserStorage, type PageContext, type SurfaceDocument } from '@kuraa-writer/feature-kit/client';
import { SECTIONS, type InspectorHere, type InspectorSection } from './contract.js';
import { SectionMount } from './mount.js';
import { isOpen, shownSections, type Placed } from './sections.js';
import { historySection, notesSection, projectNotesSection } from './own.js';
import { S } from './strings.js';

// Its feature's context, and the open document as its surface's frame has it.
const props = defineProps<{ ctx: PageContext; doc: SurfaceDocument }>();
const { ctx, doc } = props;

const OPEN_KEY = 'kuraa:inspector-sections';

const own: InspectorSection[] = [notesSection(ctx), historySection(ctx, doc), projectNotesSection(ctx)];
const contributed = shallowRef(ctx.contributions(SECTIONS));
const stopContributions = ctx.onContributions(() => (contributed.value = ctx.contributions(SECTIONS)));

const path = ref(doc.path());
const stopDocument = doc.onChange(() => {
  if (doc.path() !== path.value) path.value = doc.path();
});
onBeforeUnmount(() => {
  stopContributions();
  stopDocument();
});

const here: InspectorHere = {
  path: () => doc.path(),
  header: () => doc.header(),
  view: () => doc.view(),
  onDocument: (fn) => doc.onChange(fn),
};

const all = computed<Placed[]>(() => [
  ...contributed.value.map((c) => ({ key: `${c.from}:${c.value.id}`, from: c.from, section: c.value })),
  ...own.map((s) => ({ key: `inspector:${s.id}`, from: 'inspector', section: s })),
]);
const shown = computed(() => shownSections(all.value, path.value, (p, e) => console.error(`[kuraa] the inspector's section ${p.key} failed to say where it shows`, e)));

function readLeft(): Record<string, boolean> {
  try {
    const v = JSON.parse(browserStorage().local.get(OPEN_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}
const left = ref(readLeft());
function toggle(p: Placed) {
  left.value = { ...left.value, [p.key]: !isOpen(left.value, p) };
  browserStorage().local.set(OPEN_KEY, JSON.stringify(left.value));
}
const mountOf = (p: Placed) => (el: HTMLElement) => p.section.mount(el, here);
</script>

<template>
  <div class="inspector" data-testid="inspector">
    <p v-if="!path" class="inspector-about">{{ S.noDocument }}</p>
    <section
      v-for="p in shown"
      :key="p.key"
      :class="['inspector-section', { shut: !isOpen(left, p) }]"
      :data-testid="`inspector-section-${p.key}`"
    >
      <button
        type="button"
        class="inspector-heading"
        :aria-expanded="isOpen(left, p)"
        :title="isOpen(left, p) ? S.shut(p.section.label) : S.open(p.section.label)"
        :data-testid="`inspector-heading-${p.key}`"
        @click="toggle(p)"
      >
        <svg class="inspector-chevron" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3" /></svg>
        <span>{{ p.section.label }}</span>
      </button>
      <SectionMount
        v-if="isOpen(left, p)"
        :key="p.section.about === 'document' ? `${p.key}@${path}` : p.key"
        :name="p.key"
        :mount="mountOf(p)"
      />
    </section>
  </div>
</template>

<style>
.inspector { display: flex; flex-direction: column; padding: 0 0 var(--sp-16); font-size: var(--fs-13); }
.inspector-about { margin: 4px 12px 8px; color: var(--muted); font-size: var(--fs-12); }
.inspector-section { border-top: 1px solid var(--border); }
.inspector-section:first-of-type { border-top: 0; }
.inspector-heading {
  display: flex; align-items: center; gap: var(--sp-6); width: 100%; padding: var(--sp-7) var(--sp-12); border: 0; border-radius: 0;
  background: none; color: var(--muted); font-size: var(--fs-11); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; text-align: left;
}
.inspector-heading:hover { color: var(--text); }
.inspector-chevron { width: 10px; height: 10px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.4; transform: rotate(90deg); transition: transform 120ms ease; }
.inspector-section.shut .inspector-chevron { transform: none; }
@media (prefers-reduced-motion: reduce) { .inspector-chevron { transition: none; } }
.inspector-section-body { padding: 0 var(--sp-12) var(--sp-12); display: grid; gap: var(--sp-10); }
/* What sections share: a field's name above it, a quiet line about it. */
.inspector-field { display: grid; gap: var(--sp-3); }
.inspector-field > span:first-child { color: var(--muted); font-size: var(--fs-12); }
.inspector-field input, .inspector-field select, .inspector-field textarea { font: inherit; min-width: 0; }
.inspector-field textarea { resize: vertical; }
.inspector-quiet { margin: 0; color: var(--muted); font-size: var(--fs-12); }
.inspector-link { border: 0; background: none; padding: 0; color: var(--accent); font: inherit; font-size: var(--fs-12); text-align: left; cursor: pointer; }
.inspector-link:hover { text-decoration: underline; }
</style>
