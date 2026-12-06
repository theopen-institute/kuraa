<script setup lang="ts">
// Settings › You › Language (0269): the language of the app's words, chosen in this browser for this person alone.
// Kuraa's own English (built in), the packs the host's owner added, and this person's own, added from a file and kept
// in this browser. Every pack is checked before it is kept (languagePackProblem), and each translation as it is used:
// one that does not keep the English's values is not used, and is listed here, so a translator sees what to mend.
// Choosing a language loads the page again, in it.
import { computed, onMounted, ref, shallowRef } from 'vue';
import { coverage, refusedMessages, SOURCE_LOCALE } from '@kuraa-writer/feature-kit/language';
import type { HostApi } from './api.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { fileOf, usePlatform } from './webPlatform.js';
import { addOwnLanguageFile, chooseLanguage, chosenLanguage, ENGLISH_ID, languageOptions, ownLanguages, removeOwnLanguage, type LanguageOption, type OfferedLanguage } from './language.js';

const props = defineProps<{ api: HostApi }>();

const offered = shallowRef<OfferedLanguage[]>([]);
const own = shallowRef(ownLanguages());
const chosen = chosenLanguage();
const problem = ref<string | null>(null);
const reloading = ref(false);

onMounted(async () => {
  try {
    offered.value = await props.api.languages();
  } catch {
    offered.value = [];
  }
});

const options = computed(() => languageOptions(offered.value, own.value));
/** The choice as the select shows it: '' for English, else the language's tag. */
const value = chosen && chosen !== SOURCE_LOCALE ? chosen : '';
const option = computed(() => options.value.find((o) => o.locale === (value || SOURCE_LOCALE)) ?? null);
const labelOf = (o: LanguageOption) => (o.own.length ? S.language.yours(o.label) : o.locale === SOURCE_LOCALE || o.host.some((h) => h.id === ENGLISH_ID) ? S.language.builtIn(o.label) : o.label);
/** How much of what is loaded the language shown gives, and what it gives that is not used: for a language other than English. */
const covered = chosen ? coverage() : null;
const refused = chosen ? refusedMessages() : [];

async function choose(locale: string): Promise<void> {
  problem.value = null;
  reloading.value = true;
  await chooseLanguage(locale || null, props.api);
  location.reload();
}

const platform = usePlatform();
/** A language's file, chosen with the system's picker (0369). */
async function add(): Promise<void> {
  const [picked] = (await platform().get('pick')?.files({ accept: ['.json', 'application/json'] })) ?? [];
  if (!picked) return;
  const result = await addOwnLanguageFile(await fileOf(picked));
  if ('problem' in result) {
    problem.value = S.language.notAdded(result.problem);
    return;
  }
  own.value = ownLanguages();
  await choose(result.pack.locale);
}

async function remove(): Promise<void> {
  for (const l of option.value?.own ?? []) removeOwnLanguage(l.id);
  own.value = ownLanguages();
  await choose(value);
}
</script>

<template>
  <fieldset class="pref-group" data-testid="settings-language">
    <legend>{{ S.language.legend }}<HelpTip :text="S.language.about" :about="S.language.legend" /></legend>
    <label class="language-choice">
      <span class="sr-only">{{ S.language.label }}</span>
      <select :value="value" :disabled="reloading" data-testid="language-choice" @change="choose(($event.target as HTMLSelectElement).value)">
        <option v-for="o in options" :key="o.locale" :value="o.locale === SOURCE_LOCALE ? '' : o.locale" :lang="o.locale">{{ labelOf(o) }}</option>
      </select>
    </label>
    <p v-if="option?.description" class="menu-facts" data-testid="language-description">{{ option.description }}</p>
    <p v-if="reloading" class="menu-facts" role="status">{{ S.language.reloading }}</p>
    <p v-if="covered" class="menu-facts" data-testid="language-coverage">{{ S.language.coverage(covered.translated, covered.total) }}</p>
    <details v-if="refused.length" class="language-refused" data-testid="language-refused">
      <summary>{{ S.language.refused(refused.length) }}</summary>
      <ul>
        <li v-for="r in refused" :key="`${r.component} ${r.key}`">{{ S.language.refusedItem(r.component, r.key, r.problem) }}</li>
      </ul>
    </details>
    <p v-if="problem" class="language-problem" role="alert" data-testid="language-problem">{{ problem }}</p>
    <div class="menu-actions">
      <button type="button" data-testid="language-add" :disabled="reloading" @click="add">{{ S.language.add }}</button>
      <button v-if="option?.own.length" type="button" data-testid="language-remove" :disabled="reloading" @click="remove">{{ S.language.remove }}</button>
    </div>
  </fieldset>
</template>

<style scoped>
.language-choice select { max-width: 100%; }
.language-problem { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
.language-refused { font-size: var(--fs-13); color: var(--muted); }
.language-refused ul { margin: var(--sp-4) 0 0; padding-inline-start: var(--sp-16); overflow-wrap: anywhere; }
</style>
