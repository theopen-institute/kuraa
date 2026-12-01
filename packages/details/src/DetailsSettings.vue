<script setup lang="ts">
// Document details' settings for the workspace (0094, 0204), for everyone in it:
// its statuses; its own fields, every document's (a name, a kind, a choice's
// choices, a default), kept as a set's properties are (0142); and the colours of
// its keywords. Each saved as it is changed.
import { computed, ref } from 'vue';
import type { FeatureClientContext, FeatureSettings } from '@kuraa/feature-kit/client';
import { coerce, keyFor, PROPERTY_TYPES, type Property, type PropertyType } from '@kuraa/sets/contract';
import { COLOURS, keywordColourOf } from './details.js';
import { fieldsOf, keywordColours, statusesOf, used } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeatureClientContext }>();
const ctx = props.ctx;
const mayChange = computed(() => ctx.status().mayChange);

async function save(change: FeatureSettings) {
  try {
    await ctx.saveSettings({ ...ctx.status().settings, ...change });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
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
const RESERVED = ['title', 'synopsis', 'label', 'status', 'keywords', 'target-words', 'document-id', 'bookmarks'];
const newName = ref('');
function add() {
  const name = newName.value.trim();
  const key = keyFor(name);
  if (!key) return;
  if (RESERVED.includes(key) || fields.value.some((f) => f.key === key)) {
    ctx.notify(S.fieldTaken(key), 'warn');
    return;
  }
  newName.value = '';
  void saveFields([...fields.value, { key, name, type: 'text', default: null, options: [], finishes: false }]);
}
const remove = (p: Property) => void saveFields(fields.value.filter((f) => f.key !== p.key));
const defaultText = (p: Property) => (p.default === null ? '' : Array.isArray(p.default) ? p.default.join(', ') : String(p.default));

// Keywords: those used, each in its colour.
const keywords = computed(() => used((d) => d.keywords));
const chosen = computed(() => keywordColours(ctx));
function colour(k: string, c: string) {
  const all = { ...chosen.value };
  if (c) all[k] = c;
  else delete all[k];
  void save({ keywordColours: Object.keys(all).length ? all : null });
}
</script>

<template>
  <div class="details-settings">
    <label class="details-setting">
      <span>{{ S.statusesSetting }}</span>
      <input v-model="statuses" type="text" data-testid="details-statuses" :placeholder="statusesShown" :disabled="!mayChange" @change="saveStatuses" />
      <span class="details-setting-about">{{ S.statusesAbout }}</span>
    </label>

    <div class="details-setting" data-testid="details-fields-setting">
      <span>{{ S.fieldsSetting }}</span>
      <span class="details-setting-about">{{ S.fieldsAbout }}</span>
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

    <div class="details-setting" data-testid="details-keywords-setting">
      <span>{{ S.keywordsSetting }}</span>
      <span class="details-setting-about">{{ S.keywordsSettingAbout }}</span>
      <p v-if="!keywords.length" class="details-setting-about">{{ S.noKeywords }}</p>
      <div v-for="k in keywords" :key="k" class="details-keyword-row">
        <span class="details-keyword-dot" :style="{ background: keywordColourOf(k, chosen) }" />
        <span class="details-keyword-name">{{ k }}</span>
        <select :value="chosen[k] ?? ''" :aria-label="S.colourOf(k)" :disabled="!mayChange" @change="colour(k, ($event.target as HTMLSelectElement).value)">
          <option value="">{{ S.colourAuto }}</option>
          <option v-for="c in COLOURS" :key="c" :value="c" :style="{ color: c }">● {{ c }}</option>
        </select>
      </div>
    </div>
  </div>
</template>

<style>
.details-settings { display: grid; gap: 16px; }
.details-setting { display: grid; gap: 4px; }
.details-setting > span:first-child { font-size: 12px; }
.details-setting-about { color: var(--muted); font-size: 12px; margin: 0; }
.details-field-row { display: grid; grid-template-columns: minmax(0, 1.4fr) auto minmax(0, 1fr) auto; gap: 4px; align-items: center; }
.details-field-row:has(> input:nth-of-type(3)) { grid-template-columns: minmax(0, 1.2fr) auto minmax(0, 1fr) minmax(0, 1fr) auto; }
.details-field-row input, .details-field-row select { font: inherit; min-width: 0; }
.details-field-check { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
.details-field-add { display: flex; gap: 4px; }
.details-field-add input { flex: 1; min-width: 0; font: inherit; }
.details-keyword-row { display: flex; align-items: center; gap: 6px; }
.details-keyword-dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.details-keyword-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
</style>
