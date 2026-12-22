<script setup lang="ts">
// Who else has the open document open, at a phone's width (1000 C2), where the window's lower right (0564) is the
// formatting bar's and the keyboard's: in the pane's top band before ⋯, the first one's monogram and how many more there
// are (+2); pressed, their names, each with their monogram. Reka UI's popover: closed by a press elsewhere, Escape or
// the button again. Not drawn where nobody else is (PaneGroup.vue).
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import { initialOf, inkOn } from './monogram.js';
import { S } from './strings.js';

defineProps<{ others: readonly { name: string; color: string }[] }>();
</script>

<template>
  <PopoverRoot>
    <PopoverTrigger class="others-here" :title="S.app.hereNow(others.map((o) => o.name))" :aria-label="S.app.hereNow(others.map((o) => o.name))" data-testid="others-here">
      <span class="window-monogram" :style="{ backgroundColor: others[0]!.color, color: inkOn(others[0]!.color) }" aria-hidden="true">{{ initialOf(others[0]!.name) }}</span>
      <span v-if="others.length > 1" class="others-here-more" aria-hidden="true">+{{ others.length - 1 }}</span>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="others-here-list" side="bottom" align="end" :side-offset="4" :collision-padding="8" :aria-label="S.app.hereNowHeading" data-testid="others-here-list">
        <h2>{{ S.app.hereNowHeading }}</h2>
        <ul>
          <li v-for="(o, i) in others" :key="i">
            <span class="window-monogram" :style="{ backgroundColor: o.color, color: inkOn(o.color) }" aria-hidden="true">{{ initialOf(o.name) }}</span>
            <span class="others-here-name">{{ o.name }}</span>
          </li>
        </ul>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
