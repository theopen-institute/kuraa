<script setup lang="ts">
// Your settings: name, email, cursor colour, and the host and its access code
// (unless the shell runs it). `part` shows some of them: the menu keeps the
// host and access code in a panel of their own, apart from the rest.
// With `autosave` (the menu's name, email and colour), each field is saved as
// it is changed (on leaving it, or Enter; the colour as it is picked), and what
// is still being typed when the form goes away (the menu closed), with no
// button. Your name alone asks first (0292: it is the name everyone in your
// workspaces knows you by): changed, it waits for Change name (or Enter), and
// is let go if the form goes away first. A name left empty goes back to the
// saved one; an email that is not one is not saved. With `deferred` (the host and access code, in Settings),
// there is no button either: the window asks what changed as it closes
// (pending), and uses it then.
import { computed, onBeforeUnmount, reactive, ref, useId, useTemplateRef, watch } from 'vue';
import DeviceOverride from './DeviceOverride.vue';
import { suggestDeviceName } from './deviceName.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import type { DeviceOverrides } from './you.js';
import { vFocus } from './vue.js';

const props = withDefaults(defineProps<{
  initial: Settings;
  shell: Shell;
  part?: 'all' | 'profile' | 'connection';
  cancellable?: boolean;
  autoFocus?: boolean;
  /** What the save button says, if not the usual. */
  submitLabel?: string;
  /** Save each field as it is changed, with no save button. */
  autosave?: boolean;
  /** No save button: whoever shows it asks what changed (pending), as it closes. */
  deferred?: boolean;
  /**
   * Your settings kept in step among your computers (0205): which are set differently on this device (0201, step 2,
   * as 0241 shows it), and setting one so or giving that up. Absent where they are this device's alone anyway.
   */
  here?: DeviceOverrides | null;
  /**
   * This device's name asked too (0332: Kuraa's first start on it), under yours, a suggestion made from your name and
   * the device's kind until it is changed; given with the settings saved.
   */
  askDevice?: boolean;
}>(), { part: 'all' });
/** `change` (autosave): your name, email and colour, alone, as the rest may have changed since the form was shown. */
const emit = defineEmits<{ save: [settings: Settings, deviceName?: string]; change: [profile: Profile]; cancel: [] }>();
type Profile = Pick<Settings, 'name' | 'email' | 'color'>;

const s = reactive({ ...props.initial });
const id = useId();

// Your name, email or colour changed from elsewhere (set differently here given up, or another computer of yours):
// shown, unless that field is being typed in.
watch(() => [props.initial.name, props.initial.email, props.initial.color] as const, ([name, email, color], [wasName, wasEmail, wasColor]) => {
  const typing = (field: string) => document.activeElement === form.value?.elements.namedItem(field);
  if (name !== wasName && !typing('name')) s.name = name;
  if (email !== wasEmail && !typing('email')) s.email = email;
  if (color !== wasColor) s.color = color;
});

/** A field set differently on this device: focused, to be changed. */
function focusField(field: string) {
  const el = form.value?.elements.namedItem(field);
  if (el instanceof HTMLInputElement) el.focus();
}

const cleaned = (): Settings => ({ ...s, name: s.name.trim(), email: s.email.trim(), hostUrl: s.hostUrl.trim().replace(/\/$/, ''), token: s.token.trim() });

/** This device's name as typed (askDevice); null while it is the suggestion, which follows your name. */
const typedDevice = ref<string | null>(null);
const deviceName = computed({
  get: () => typedDevice.value ?? suggestDeviceName(s.name),
  set: (v: string) => (typedDevice.value = v),
});

function submit() {
  const device = deviceName.value.trim();
  if (props.askDevice) emit('save', cleaned(), device || suggestDeviceName(s.name));
  else emit('save', cleaned());
}

const emailInput = useTemplateRef<HTMLInputElement>('emailInput');

/** Your name changed and not yet confirmed (autosave, 0292): Change name or Cancel shown under it. */
const nameEdited = computed(() => !!props.autosave && !!s.name.trim() && s.name.trim() !== props.initial.name);

/**
 * Your name, email and colour as they would be saved (autosave): each field that is not valid as it was saved, and
 * your name as saved unless it is being confirmed (`withName`); null if nothing differs.
 */
function edited(withName = false): Profile | null {
  const was = props.initial;
  const next = { name: (withName && s.name.trim()) || was.name, email: emailInput.value?.validity.valid === false ? was.email : s.email.trim(), color: s.color };
  return next.name === was.name && next.email === was.email && next.color === was.color ? null : next;
}

/** A field changed, or Enter in one (autosave): saved, or, if it is not valid, said why. */
function saveField(event: Event) {
  if (!props.autosave) return;
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.name === 'name' && !s.name.trim()) {
    s.name = props.initial.name;
    return;
  }
  // Your name: only by Change name, or Enter in it (0292); leaving the field keeps what is typed, unsaved.
  if (input.name === 'name') {
    if (event.type === 'keydown') confirmName();
    return;
  }
  if (!input.checkValidity()) {
    input.reportValidity();
    return;
  }
  const next = edited();
  if (next) emit('change', next);
}

/** Your new name, confirmed (0292): saved, and with it the name your workspaces know you by. */
function confirmName() {
  if (!nameEdited.value) return;
  const next = edited(true);
  if (next) emit('change', next);
}

const form = useTemplateRef<HTMLFormElement>('form');

/**
 * What changed, for whoever shows it to use as it closes (deferred): the host
 * and access code to use, null if neither changed, or 'invalid' if a field is
 * not valid (said at it). Those two alone: the rest of this form's copy is as
 * it was when it was shown, and your name, email and colour may have been
 * changed since (in the profile's form beside it), here or on another computer
 * of yours (0205).
 */
function pending(): Pick<Settings, 'hostUrl' | 'token'> | null | 'invalid' {
  const { hostUrl, token } = cleaned();
  const was = props.initial;
  if (hostUrl === was.hostUrl && token === was.token) return null;
  if (form.value && !form.value.reportValidity()) return 'invalid';
  return { hostUrl, token };
}
defineExpose({ pending });

// The menu closed (Escape, a click outside) with a field still being typed in: it changes no more, so it is kept; but
// a name not confirmed, which is let go (0292).
onBeforeUnmount(() => {
  if (!props.autosave) return;
  const next = edited();
  if (next) emit('change', next);
});
</script>

<template>
  <form ref="form" class="settings-form" @submit.prevent="autosave || deferred ? undefined : submit()" @change="saveField" @keydown.enter="autosave && saveField($event)">
    <template v-if="part !== 'connection'">
      <div class="field you-setting">
        <div class="field-head">
          <label :for="`${id}-name`">{{ S.settings.name }}</label>
        </div>
        <input :id="`${id}-name`" v-model="s.name" v-focus="autoFocus" name="name" autocomplete="name" :aria-describedby="`${id}-name-about`" required>
        <!-- Who sees it and where it goes (0640), and the email's reason beneath it. -->
        <p :id="`${id}-name-about`" class="field-about">{{ S.settings.nameAbout }}</p>
        <!-- Your name changed (0292): saved only when you say so, as everyone in your workspaces will see it. -->
        <div v-if="nameEdited" class="name-confirm" data-testid="name-confirm">
          <p class="menu-facts">{{ S.settings.nameChangeAbout }}</p>
          <div class="name-confirm-buttons">
            <button type="button" class="primary" data-testid="confirm-name" @click="confirmName">{{ S.settings.changeName }}</button>
            <button type="button" data-testid="cancel-name" @click="s.name = initial.name">{{ S.common.cancel }}</button>
          </div>
        </div>
        <DeviceOverride v-if="here" setting="name" :overrides="here" part="note" />
      </div>
      <div class="field you-setting">
        <div class="field-head">
          <label :for="`${id}-email`">{{ S.settings.email }}</label>
          <DeviceOverride v-if="here" setting="email" :overrides="here" part="offer" offered @set="focusField('email')" />
        </div>
        <input :id="`${id}-email`" ref="emailInput" v-model="s.email" name="email" type="email" autocomplete="email" :aria-describedby="`${id}-email-about`">
        <p :id="`${id}-email-about`" class="field-about">{{ S.settings.emailAbout }}</p>
        <DeviceOverride v-if="here" setting="email" :overrides="here" part="note" />
      </div>
      <div class="field you-setting">
        <div class="field-head">
          <label :for="`${id}-color`">{{ S.settings.colour }}</label>
        </div>
        <input :id="`${id}-color`" v-model="s.color" name="color" type="color">
        <DeviceOverride v-if="here" setting="color" :overrides="here" part="note" kind="colour" />
      </div>
      <div v-if="askDevice" class="field">
        <div class="field-head">
          <label :for="`${id}-device`">{{ S.device.label }}</label>
        </div>
        <input :id="`${id}-device`" v-model="deviceName" name="deviceName" autocomplete="off" maxlength="60" :aria-describedby="`${id}-device-about`" data-testid="device-name">
        <p :id="`${id}-device-about`" class="field-about">{{ S.device.about }}</p>
      </div>
    </template>
    <template v-if="part !== 'profile' && !shell.managesHost">
      <label class="field">
        <span>{{ S.settings.host }}</span>
        <input v-model="s.hostUrl" name="hostUrl" type="url" required>
      </label>
      <label class="field">
        <span>{{ S.settings.code }}</span>
        <input v-model="s.token" name="token" type="password" autocomplete="off" required>
      </label>
    </template>
    <div v-if="!autosave && !deferred" class="modal-actions">
      <button v-if="cancellable" type="button" @click="emit('cancel')">{{ S.common.cancel }}</button>
      <button type="submit" class="primary">{{ submitLabel ?? (part === 'connection' ? S.settings.saveConnection : S.settings.save) }}</button>
    </div>
  </form>
</template>
