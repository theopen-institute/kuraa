<script setup lang="ts">
// Recovering your identity with its recovery key (decision 0753, step 2): one panel wherever it is asked for, as one
// operation does it on the host (recovery.ts). The key pasted (or filled in where it is still on this device); Next shows
// whose it is and the keys to keep, ticked as the host suggests (0708: those vouched for by a key this device never knew
// as yours are not), and the keys the replaced identity key revoked, to take back (0454); then Recover. Nothing changes
// before Recover: a wrong key, or another's, is refused at Next.
import { ref, shallowRef, watch } from 'vue';
import { S } from './strings.js';

/** What a recovery would keep (the host's preview). */
export interface RecoveryChoiceShown {
  id: string;
  name: string;
  keys: string[];
  suggested?: string[];
  vouched?: { key: string; by: string; at: number }[];
  revoked?: { key: string; names: string[] }[];
}

const props = withDefaults(defineProps<{
  /** Whose and which keys a recovery with `line` keeps; a string where it is refused. */
  preview: (line: string) => Promise<RecoveryChoiceShown | string>;
  /** The recovery itself: null once done, else why not. */
  recover: (line: string, keep: string[], undo: string[]) => Promise<string | null>;
  /** The recovery key, where it is on this device still: filled in. */
  line?: string | null;
  /** A key's device, where it is known here. */
  keyName?: (key: string) => string | null;
  /** The identity it must be (the one here): another's is refused at Next. */
  identity?: string | null;
  /** What the last button says (Recover, Sign in…). */
  action?: string;
  /** The test ids' stem: `${tid}-line`, `-check`, `-confirm`, `-undo:…`, `-go`, `-error`. */
  tid?: string;
}>(), { line: null, keyName: () => null, identity: null, action: undefined, tid: 'recover' });
const emit = defineEmits<{ recovered: [] }>();

const typed = ref(props.line ?? '');
watch(() => props.line, (l) => {
  if (l && !typed.value.trim()) typed.value = l;
});
const choice = shallowRef<RecoveryChoiceShown | null>(null);
const keep = ref<string[]>([]);
const undo = ref<string[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

async function check() {
  const line = typed.value.trim();
  if (!line || busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const r = await props.preview(line);
    if (typeof r === 'string') return void (error.value = r);
    if (props.identity && r.id !== props.identity) return void (error.value = S.account.recoverNotYours);
    choice.value = r;
    // Ticked at first only those the host suggests (0708): whoever had the key may have vouched for their own.
    keep.value = [...(r.suggested ?? r.keys)];
    undo.value = [];
  } finally {
    busy.value = false;
  }
}

async function go() {
  const c = choice.value;
  if (!c || busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    // The keys ticked, and those alone (0708): one not shown is never kept.
    const why = await props.recover(typed.value.trim(), c.keys.filter((k) => keep.value.includes(k)), undo.value);
    if (why) return void (error.value = why);
    choice.value = null;
    typed.value = '';
    emit('recovered');
  } finally {
    busy.value = false;
  }
}

const short = (k: string) => `${k.slice(0, 8)}…`;
/** When a key to keep was vouched for (0702, H3), as a date; null where not known. */
const vouchedOn = (k: string) => {
  const at = choice.value?.vouched?.find((v) => v.key === k)?.at;
  return at ? new Date(at).toLocaleDateString() : null;
};
</script>

<template>
  <form class="pref-group subpanel-group recovery-panel" :data-testid="`${tid}-panel`" @submit.prevent="choice ? go() : check()">
    <div class="person-row">
      <input
        v-model="typed"
        :placeholder="S.person.recoverPlaceholder"
        :aria-label="S.person.recoverLabel"
        :disabled="busy"
        spellcheck="false"
        autocapitalize="off"
        autocorrect="off"
        autocomplete="off"
        :data-testid="`${tid}-line`"
        @input="choice = null; error = null"
      >
      <button v-if="!choice" type="submit" :disabled="!typed.trim() || busy" :data-testid="`${tid}-check`">{{ S.person.recoverCheck }}</button>
    </div>
    <div v-if="choice" :data-testid="`${tid}-confirm`">
      <p class="menu-facts">{{ choice.keys.length ? S.person.recoverWhose(choice.name) : S.person.recoverNoKeys }}</p>
      <ul v-if="choice.keys.length" class="person-keys">
        <li v-for="k in choice.keys" :key="k">
          <label><input v-model="keep" type="checkbox" :value="k"> {{ keyName(k) ?? '' }} <code :title="k">{{ short(k) }}</code><span v-if="vouchedOn(k)" class="menu-facts"> · {{ S.person.vouchedOn(vouchedOn(k)!) }}</span></label>
        </li>
      </ul>
      <!-- Removed by the key this recovery replaces (0454): taken back where ticked. -->
      <template v-if="choice.revoked?.length">
        <p class="menu-facts">{{ S.person.recoverRevoked }}</p>
        <ul class="person-keys">
          <li v-for="r in choice.revoked" :key="r.key">
            <label><input v-model="undo" type="checkbox" :value="r.key" :data-testid="`${tid}-undo:${r.key.slice(0, 8)}`"> {{ r.names.join(', ') }} <code :title="r.key">{{ short(r.key) }}</code></label>
          </li>
        </ul>
      </template>
      <div class="menu-actions">
        <button type="submit" class="danger" :disabled="busy" :data-testid="`${tid}-go`">{{ busy ? S.account.recovering : (action ?? S.person.recover) }}</button>
      </div>
    </div>
    <p v-if="error" class="menu-facts person-error" role="status" :data-testid="`${tid}-error`">{{ error }}</p>
  </form>
</template>
