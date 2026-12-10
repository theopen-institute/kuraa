<script setup lang="ts">
// What is left to tidy in a Khaani project, at the foot of its dashboard, folded away and there only where there is
// something (0606): the project's own steps (kinds moved to `khaani-type`, copied from an import's field, observations
// dated from one) and its documents of no kind yet, each given one here; kinds copied from another field (an import's),
// each of its values given a kind.
import { computed, ref } from 'vue';
import StepList from './StepList.vue';
import { guessKind, KIND, KINDS, kindFields, kindFrom, stepKind, type Kind, type KindsFrom } from './method.js';
import type { ProjectView } from './project.js';
import { COPY_KINDS } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView }>();
const p = props.p;
const { ctx, data } = p;

/** The project's own steps: about no document, nor making one. */
const steps = computed(() => p.everyStep.value.filter((s) => stepKind(s, p.kindOf) === null));
const unkinded = computed(() => data.value?.unkinded ?? []);
const count = computed(() => steps.value.length + unkinded.value.length);

// Kinds copied from another field: the field chosen (the project's, where it said one, else the likeliest), each of its
// values given the kind it seems to name, or the project's file said.
const copying = ref(false);
const copyField = ref('');
const copyValues = ref<Record<string, Kind | ''>>({});
const offered = computed(() => kindFields(unkinded.value));
function pickField(field: string) {
  copyField.value = field;
  const saved = data.value?.project?.kindsFrom;
  const values = offered.value.find((o) => o.field === field)?.values ?? [];
  copyValues.value = Object.fromEntries(values.map((v) => [v.value, (saved?.field === field ? saved.values[v.value] : undefined) ?? guessKind(v.value) ?? '']));
}
function startCopy() {
  const saved = data.value?.project?.kindsFrom;
  pickField(saved && offered.value.some((o) => o.field === saved.field) ? saved.field : (offered.value[0]?.field ?? ''));
  copying.value = true;
}
const chosen = computed((): KindsFrom => ({ field: copyField.value, values: Object.fromEntries(Object.entries(copyValues.value).filter(([, k]) => k)) as Record<string, Kind> }));
const copyCount = computed(() => unkinded.value.filter((u) => kindFrom(u.fields, chosen.value)).length);
async function copyKinds(from: KindsFrom) {
  try {
    const r = await ctx.route(COPY_KINDS, { body: { folder: p.folder, from } });
    copying.value = false;
    ctx.notify(S.copied(r.copied, from.field));
    void p.load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
/** The copy step done: kinds copied as the project's file says. */
function copySaved() {
  const saved = data.value?.project?.kindsFrom;
  if (saved) void copyKinds(saved);
}
</script>

<template>
  <details v-if="count" class="khaani-tidy" data-testid="khaani-tidy">
    <summary>{{ S.tidy }} <span class="khaani-count">{{ count }}</span></summary>
    <StepList v-if="steps.length" :p="p" :steps="steps" :copy="copySaved" title="" all />
    <section v-if="unkinded.length" class="khaani-unkinded" data-testid="khaani-unkinded">
      <h3>{{ S.unkinded }} <span class="khaani-count">{{ unkinded.length }}</span></h3>
      <p class="khaani-muted">{{ S.unkindedAbout }}</p>
      <div v-if="copying" class="khaani-copy" data-testid="khaani-copy">
        <label class="khaani-copy-field">
          {{ S.copyField }}
          <select class="khaani-kind-choice" :value="copyField" data-testid="khaani-copy-field" @change="pickField(($event.target as HTMLSelectElement).value)">
            <option v-for="o in offered" :key="o.field" :value="o.field">{{ S.fieldOption(o.field, o.documents) }}</option>
          </select>
        </label>
        <table class="khaani-copy-values">
          <thead><tr><th>{{ S.valueHead }}</th><th>{{ S.kindHead }}</th></tr></thead>
          <tbody>
            <tr v-for="v in offered.find((o) => o.field === copyField)?.values ?? []" :key="v.value">
              <td>{{ v.value }} <span class="khaani-count">{{ v.documents }}</span></td>
              <td>
                <select v-model="copyValues[v.value]" class="khaani-kind-choice" :aria-label="S.kindOf(v.value)" :data-testid="`khaani-copy-value:${v.value}`">
                  <option value="">{{ S.noKind }}</option>
                  <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="khaani-copy-do">
          <button type="button" class="khaani-step-do" :disabled="!copyCount" data-testid="khaani-copy-go" @click="copyKinds(chosen)">{{ S.copyInto(copyCount) }}</button>
          <button type="button" class="khaani-link" @click="copying = false">{{ S.cancel }}</button>
        </div>
      </div>
      <button v-else-if="offered.length" type="button" class="khaani-link" data-testid="khaani-copy-start" @click="startCopy">{{ S.copyFrom }}</button>
      <ul>
        <li v-for="u in unkinded" :key="u.path">
          <button type="button" class="khaani-link" @click="p.open(u.path, $event)">{{ u.title }}</button>
          <select class="khaani-kind-choice" :aria-label="S.chooseKind" @change="p.setKind(u.path, ($event.target as HTMLSelectElement).value)">
            <option value="">{{ S.chooseKind }}</option>
            <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
          </select>
        </li>
      </ul>
    </section>
  </details>
</template>
