<script setup lang="ts">
// A device's component's options (1000 M1: an engine's images; 1109: a format's), on its page in Settings › Components, under This
// computer: its owner's alone, drawn from what its manifest says of each (a word, a number, true or false, one of a few,
// a list of words one per line), each kept as it is changed (0947); one given where Kuraa started shown, not changed
// here. What each is for behind a (?), where its manifest says. Drawn only: hostSettings.ts keeps them.
import { reactive } from 'vue';
import type { ComponentOption, ComponentOptionValue } from './hubDevice.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  id: string;
  options: Record<string, ComponentOption>;
  set: Record<string, ComponentOptionValue>;
  given: Record<string, ComponentOptionValue>;
  /** Set one, or (null) unset it: why it was refused, or null. */
  setOption: (name: string, value: ComponentOptionValue | null) => Promise<string | null>;
}>();

/** Why each was refused, by name, until it is set again. */
const refused = reactive(new Map<string, string>());
const shown = (name: string): ComponentOptionValue | undefined => props.given[name] ?? props.set[name];
const text = (name: string): string => {
  const v = shown(name);
  return Array.isArray(v) ? v.join('\n') : v === undefined ? '' : String(v);
};
const placeholder = (o: ComponentOption) => (o.default === undefined ? '' : Array.isArray(o.default) ? o.default.join('\n') : String(o.default));

/** What a field says, as its option takes it: empty is unset. */
function valueOf(o: ComponentOption, raw: string | boolean): ComponentOptionValue | null {
  if (typeof raw === 'boolean') return raw;
  if (o.type === 'array') {
    const words = raw.split('\n').map((w) => w.trim()).filter(Boolean);
    return words.length ? words : null;
  }
  if (!raw.trim()) return null;
  if (o.type === 'number' || o.type === 'integer') return Number.isFinite(Number(raw)) ? Number(raw) : raw;
  // One of a few numbers keeps its kind.
  return o.enum?.some((e) => typeof e === 'number' && String(e) === raw) ? Number(raw) : raw;
}

async function change(name: string, raw: string | boolean) {
  const o = props.options[name]!;
  const why = await props.setOption(name, valueOf(o, raw));
  if (why) refused.set(name, why);
  else refused.delete(name);
}
const target = (e: Event) => e.target as HTMLInputElement;
</script>

<template>
  <div class="component-options" :data-testid="`component-options-${id}`">
    <div v-for="(o, name) in options" :key="name" class="component-option" :data-testid="`component-option-${id}.${name}`">
      <label v-if="o.type === 'boolean'" class="pref-check">
        <input type="checkbox" :checked="(shown(name) ?? o.default) === true" :disabled="name in given" @change="change(name, target($event).checked)">
        {{ o.title ?? name }}<HelpTip v-if="o.description" :text="o.description" :about="o.title ?? name" />
      </label>
      <label v-else class="field">
        <span>{{ o.title ?? name }}<HelpTip v-if="o.description" :text="o.description" :about="o.title ?? name" /></span>
        <select v-if="o.enum" :value="text(name)" :disabled="name in given" @change="change(name, target($event).value)">
          <option value="">{{ placeholder(o) }}</option>
          <option v-for="e in o.enum" :key="String(e)" :value="String(e)">{{ e }}</option>
        </select>
        <textarea v-else-if="o.type === 'array'" :value="text(name)" :disabled="name in given" :placeholder="placeholder(o)" spellcheck="false" @change="change(name, target($event).value)" />
        <input v-else :type="o.type === 'string' ? 'text' : 'number'" :value="text(name)" :disabled="name in given" :placeholder="placeholder(o)" :min="o.minimum" :max="o.maximum" :step="o.type === 'integer' ? 1 : 'any'" spellcheck="false" @change="change(name, target($event).value)">
      </label>
      <span v-if="name in given" class="pref-hint flag">{{ S.preferences.fromFlag(`--option ${id}.${name}`) }}</span>
      <span v-if="refused.get(name)" class="pref-hint warn" role="alert">{{ refused.get(name) }}</span>
    </div>
  </div>
</template>
