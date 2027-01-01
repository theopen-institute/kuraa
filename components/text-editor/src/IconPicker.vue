<script setup lang="ts">
// A document's icon chosen (0413), or a folder's (1131): an emoji (emoji-picker-element, its data in the app, so it works
// offline, found by the words of the page's language: emojiWords.ts), one of
// the app's icons (Lucide's, searched by name and by what each means: 1155), or none. Says what was chosen, as the header writes it, or null for
// none; closing it says nothing. Drawn in a dialog of the window's (`ctx.window.dialog`, 0423 step 4: its box the
// `.modal.icon-picker`), which pickIcon.ts opens, closed by Escape, a press around it, or Close.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { icons, loadIcons, type NamedIcon } from '@kuraa-writer/feature-ui/icons';
import { emojiWords } from './emojiWords.js';
import { S } from './strings.js';

defineProps<{ has: boolean }>();
const emit = defineEmits<{ chosen: [icon: string | null]; close: [] }>();

const tab = ref<'emoji' | 'icons'>('emoji');
const query = ref('');
/** The most icons drawn at once: the rest are found by typing. */
const MOST = 240;

const emojiHost = useTemplateRef<HTMLDivElement>('emojiHost');
let picker: HTMLElement | null = null;
const onEmoji = (e: Event) => {
  const unicode = (e as CustomEvent<{ unicode?: string }>).detail?.unicode;
  if (unicode) emit('chosen', unicode);
};
onMounted(async () => {
  const [{ Picker }, words] = await Promise.all([import('emoji-picker-element'), emojiWords(document.documentElement.lang || 'en')]);
  if (!emojiHost.value) return;
  picker = new Picker(words) as unknown as HTMLElement;
  picker.classList.add('editor-icon-picker-emoji');
  picker.addEventListener('emoji-click', onEmoji);
  emojiHost.value.append(picker);
});
onBeforeUnmount(() => picker?.removeEventListener('emoji-click', onEmoji));

/** What each icon means, by its name, as Lucide says it (dev/scripts/lucide-tags.mjs): read when icons are first shown. */
const meanings = shallowRef<Readonly<Record<string, string>>>({});
async function showIcons() {
  tab.value = 'icons';
  void loadIcons();
  meanings.value = (await import('./lucide-tags.json')).default;
}
/** The icons every word typed is found in, those whose name has them all first. */
const all = computed<NamedIcon[]>(() => {
  const list = icons.value?.list ?? [];
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const named = list.filter((i) => words.every((w) => i.name.includes(w)));
  const meant = list.filter((i) => !named.includes(i) && words.every((w) => i.name.includes(w) || meanings.value[i.name]?.includes(w)));
  return [...named, ...meant];
});
const found = computed(() => all.value.slice(0, MOST));
const more = computed(() => all.value.length - found.value.length);
</script>

<template>
      <div class="editor-icon-picker-head">
        <h2 id="icon-picker-title">{{ S.overTitle.pickerTitle }}</h2>
        <div class="editor-icon-picker-tabs" role="tablist">
          <button type="button" role="tab" :aria-selected="tab === 'emoji'" data-testid="icon-tab-emoji" @click="tab = 'emoji'">{{ S.overTitle.emoji }}</button>
          <button type="button" role="tab" :aria-selected="tab === 'icons'" data-testid="icon-tab-icons" @click="showIcons">{{ S.overTitle.icons }}</button>
        </div>
        <button v-if="has" type="button" class="editor-icon-picker-remove" data-testid="icon-remove" @click="emit('chosen', null)">{{ S.common.remove }}</button>
      </div>
      <div v-show="tab === 'emoji'" ref="emojiHost" class="editor-icon-picker-emoji-host" />
      <div v-show="tab === 'icons'" class="editor-icon-picker-icons">
        <input v-model="query" type="search" class="editor-icon-picker-search" :placeholder="S.overTitle.searchIcons" :aria-label="S.overTitle.searchIcons" spellcheck="false" data-testid="icon-search">
        <p v-if="!icons" class="muted">{{ S.overTitle.loading }}</p>
        <p v-else-if="!found.length" class="muted">{{ S.overTitle.noIcons }}</p>
        <ul v-else class="editor-icon-picker-grid">
          <li v-for="i in found" :key="i.name">
            <button type="button" :title="i.name" :aria-label="i.name" :data-testid="`icon:${i.name}`" @click="emit('chosen', i.name)">
              <svg class="file-icon editor-icon-picker-glyph" viewBox="0 0 24 24" style="stroke-width: 1.65" aria-hidden="true" focusable="false">
                <component :is="tag" v-for="([tag, attrs], n) in i.node" :key="n" v-bind="attrs" />
              </svg>
            </button>
          </li>
        </ul>
        <p v-if="more" class="muted editor-icon-picker-more">{{ S.overTitle.moreIcons(more) }}</p>
      </div>
      <div class="modal-actions">
        <button type="button" @click="emit('close')">{{ S.common.close }}</button>
      </div>
</template>
