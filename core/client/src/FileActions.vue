<script setup lang="ts">
// The dialogs and the menus of what can be done to the workspace's files (0087): New file…, Rename…, Move to…, a
// document's own files (1109), and the
// menus for a file, a folder or the top level, and ＋, drawn from the state the window's file actions give them
// (fileOps.ts, through the window's shared state, 0635), which do what is chosen in them.
import type { TypeRegistry } from '@kuraa-writer/kernel';
import { useShellState } from './shellState.js';
import NewFileDialog from './NewFileDialog.vue';
import RenameDialog from './RenameDialog.vue';
import MoveDialog from './MoveDialog.vue';
import OwnFilesDialog from './OwnFilesDialog.vue';
import ContextMenu from './ContextMenu.vue';
import { ownFilesOf } from './tree.js';

defineProps<{ readOnly: boolean; registry: TypeRegistry }>();
const state = useShellState();
const ops = state.fileOps();
const { menu, creating, renaming, moving, ownFiles, typeChoices, newType, paths, typeOf, folders, notInto, foldersIn, elsewhere, workspaceName, namedByFile } = ops.dialogs;
const { menuList, menuClosed, made, renamed, movedTo } = ops;
/** A dialog let go of, nothing done. */
const cancel = (dialog: 'creating' | 'renaming' | 'moving' | 'ownFiles') => (ops.dialogs[dialog].value = null);
</script>

<template>
  <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" :items="menuList" @close="menuClosed" />
  <NewFileDialog
    v-if="creating !== null"
    :folder="creating"
    :types="typeChoices"
    :default-type="newType"
    :paths="paths"
    :type-of="typeOf"
    :named-by-file="namedByFile"
    @create="made"
    @cancel="cancel('creating')"
  />
  <RenameDialog
    v-if="renaming"
    :path="renaming.path"
    :title="renaming.title ?? null"
    :paths="paths"
    :types="typeChoices"
    :type="renaming.type!"
    :type-of="typeOf"
    :named-by-file="namedByFile"
    @rename="renamed"
    @cancel="cancel('renaming')"
  />
  <MoveDialog
    v-if="moving"
    :from="moving.from"
    :name="moving.name"
    :folders="folders"
    :not-into="notInto"
    :workspace="elsewhere?.workspace ?? workspaceName"
    :workspaces="elsewhere?.workspaces"
    :folders-in="elsewhere ? foldersIn : undefined"
    @chosen="movedTo"
    @cancel="cancel('moving')"
  />
  <OwnFilesDialog
    v-if="ownFiles"
    :path="ownFiles"
    :name="state.fileByPath.value.get(ownFiles)?.title || ownFiles"
    :files="ownFilesOf(ownFiles, state.fileByPath.value, registry)"
    :may-remove="!readOnly"
    :remove="ops.remove"
    :undo="ops.undo"
    @open="(p) => { cancel('ownFiles'); state.select(p); }"
    @close="cancel('ownFiles')"
  />
</template>
