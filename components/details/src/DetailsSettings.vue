<script setup lang="ts">
// Document details' settings for the workspace (0094, 0210), for everyone in it:
// what the label and the status are called (1118); its statuses; its own fields,
// every document's (a name, a kind, a choice's choices, a default), kept as a set's
// properties are (0142); and the colours of its labels and its keywords. Each saved
// as it is changed.
import { computed, ref } from 'vue';
import type { PageContext, FeatureSettings } from '@kuraa-writer/page-kit';
import { coerce, keyFor, PROPERTY_TYPES, type Property, type PropertyType } from '@kuraa-writer/sets/contract';
import { COLOURS, colourOf } from './details.js';
import { RENAMED, chosenNames, reservedField } from './settings.js';
import { fieldsOf, keywordColours, labelColours, namesOf, statusesOf, used } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext }>();
const ctx = props.ctx;
const mayChange = computed(() => ctx.status().mayChange);

async function save(change: FeatureSettings) {
  try {
    await ctx.settings.save({ ...ctx.status().settings, ...change });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

// What the label and the status are called: an empty name, their own. Their fields in the header stay `label` and `status`.
const names = computed(() => namesOf(ctx));
const named = computed(() => chosenNames(ctx.status().settings));
function rename(key: (typeof RENAMED)[number], name: string) {
  const all = { ...named.value, [key]: name.trim() };
  const kept = Object.fromEntries(Object.entries(all).filter(([k, n]) => n && n !== S[k as typeof key]));
  void save({ names: Object.keys(kept).length ? kept : null });
}

// Statuses: a line, separated by commas.
const own = ctx.status().settings.statuses;
const statuses = ref(Array.isArray(own) ? own.join(', ') : '');
const statusesShown = computed(() => statusesOf(ctx).join(', '));
function saveStatuses() {
  const list = statuses.value.split(',').map((s) => s.trim()).filter(Boolean);
  void save({ statuses: list.length ? list : null });
}

// Fields: as the settings keep them (a set's properties' shape), written back whole.
const fields = computed(() => fieldsOf(ctx));
const written = (p: Property) => ({
  key: p.key,
  name: p.name,
  type: p.type,
  ...(p.options.length ? { options: p.options } : {}),
  ...(p.default !== null ? { default: p.default } : {}),
});
const saveFields = (list: Property[]) => save({ fields: list.length ? list.map(written) : null });
function change(p: Property, part: Partial<Property>) {
  void saveFields(fields.value.map((f) => (f.key === p.key ? { ...f, ...part } : f)));
}
function setKind(p: Property, type: PropertyType) {
  change(p, { type, default: p.default === null ? null : coerce(p.default, type) });
}
function setDefault(p: Property, text: string) {
  change(p, { default: text.trim() ? coerce(p.type === 'number' ? Number(text) : text, p.type) : null });
}
const newName = ref('');
function add() {
  const name = newName.value.trim();
  const key = keyFor(name);
  if (!key) return;
  if (reservedField(key) || fields.value.some((f) => f.key === key)) {
    ctx.notify(S.fieldTaken(key), 'warn');
    return;
  }
  newName.value = '';
  void saveFields([...fields.value, { key, name, type: 'text', default: null, options: [], finishes: false }]);
}
const remove = (p: Property) => void saveFields(fields.value.filter((f) => f.key !== p.key));
const defaultText = (p: Property) => (p.default === null ? '' : Array.isArray(p.default) ? p.default.join(', ') : String(p.default));

// Labels and keywords: those used, each in its colour.
const coloured = computed(() => [
  { key: 'labelColours' as const, testid: 'details-labels-setting', heading: S.labelsSetting(names.value.label), none: S.noLabels(names.value.label), used: used((d) => [d.label]), chosen: labelColours(ctx) },
  { key: 'keywordColours' as const, testid: 'details-keywords-setting', heading: S.keywordsSetting, none: S.noKeywords, used: used((d) => d.keywords), chosen: keywordColours(ctx) },
]);
function colour(of: (typeof coloured.value)[number], name: string, c: string) {
  const all = { ...of.chosen };
  if (c) all[name] = c;
  else delete all[name];
  void save({ [of.key]: Object.keys(all).length ? all : null });
}
</script>

<template>
  <div class="details-settings">
    <div class="details-setting" data-testid="details-names-setting">
      <span>{{ S.namesSetting }}</span>
      <div class="details-names">
        <input
          v-for="k in RENAMED"
          :key="k"
          :value="named[k] ?? ''"
          type="text"
          :placeholder="S[k]"
          :aria-label="S.nameOf(S[k])"
          :disabled="!mayChange"
          :data-testid="`details-name-${k}`"
          @change="rename(k, ($event.target as HTMLInputElement).value)"
        />
      </div>
    </div>

    <label class="details-setting">
      <span>{{ S.statusesSetting(names.status) }}</span>
      <input v-model="statuses" type="text" data-testid="details-statuses" :placeholder="statusesShown" :disabled="!mayChange" @change="saveStatuses" />
    </label>

    <div class="details-setting" data-testid="details-fields-setting">
      <span>{{ S.fieldsSetting }}</span>
      <div v-for="p in fields" :key="p.key" class="details-field-row" :data-testid="`details-field-row-${p.key}`">
        <input :value="p.name" type="text" :aria-label="S.fieldName" :disabled="!mayChange" @change="change(p, { name: ($event.target as HTMLInputElement).value.trim() || p.key })" />
        <select :value="p.type" :aria-label="S.fieldKind" :disabled="!mayChange" :data-testid="`details-field-kind-${p.key}`" @change="setKind(p, ($event.target as HTMLSelectElement).value as PropertyType)">
          <option v-for="t in PROPERTY_TYPES" :key="t" :value="t">{{ S.kinds[t] }}</option>
        </select>
        <input
          v-if="p.type === 'select'"
          :value="p.options.join(', ')"
          type="text"
          :aria-label="S.fieldOptions"
          :placeholder="S.fieldOptionsPlaceholder"
          :disabled="!mayChange"
          :data-testid="`details-field-options-${p.key}`"
          @change="change(p, { options: [...new Set(($event.target as HTMLInputElement).value.split(',').map((s) => s.trim()).filter(Boolean))] })"
        />
        <input
          v-if="p.type !== 'tags' && p.type !== 'checkbox'"
          :value="defaultText(p)"
          :type="p.type === 'date' ? 'date' : 'text'"
          :aria-label="S.fieldDefaultSetting"
          :placeholder="S.fieldDefaultSetting"
          :disabled="!mayChange"
          @change="setDefault(p, ($event.target as HTMLInputElement).value)"
        />
        <label v-else-if="p.type === 'checkbox'" class="details-field-check">
          <input type="checkbox" :checked="p.default === true" :disabled="!mayChange" @change="change(p, { default: ($event.target as HTMLInputElement).checked || null })" />
          {{ S.fieldDefaultSetting }}
        </label>
        <button type="button" :title="S.removeField(p.name)" :aria-label="S.removeField(p.name)" :disabled="!mayChange" @click="remove(p)">×</button>
      </div>
      <form class="details-field-add" @submit.prevent="add">
        <input v-model="newName" type="text" :placeholder="S.fieldName" :disabled="!mayChange" data-testid="details-field-new" />
        <button type="submit" :disabled="!mayChange || !newName.trim()" data-testid="details-field-add">{{ S.addField }}</button>
      </form>
    </div>

    <div v-for="of in coloured" :key="of.key" class="details-setting" :data-testid="of.testid">
      <span>{{ of.heading }}</span>
      <p v-if="!of.used.length" class="details-setting-about">{{ of.none }}</p>
      <div v-for="k in of.used" :key="k" class="details-colour-row">
        <span class="details-colour-dot" :style="{ backgroundColor: colourOf(k, of.chosen) }" />
        <span class="details-colour-name">{{ k }}</span>
        <select :value="of.chosen[k] ?? ''" :aria-label="S.colourOf(k)" :disabled="!mayChange" @change="colour(of, k, ($event.target as HTMLSelectElement).value)">
          <option value="">{{ S.colourAuto }}</option>
          <option v-for="c in COLOURS" :key="c" :value="c" :style="{ color: c }">● {{ c }}</option>
        </select>
      </div>
    </div>
  </div>
</template>
