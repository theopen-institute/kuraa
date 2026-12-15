<script setup lang="ts">
// The dialogs and the menus of what can be done to the workspace's files (0087): New file…, Rename…, Move to…, and the
// menus for a file, a folder or the top level, and ＋, drawn from the state the file actions give them (fileOps.ts),
// which do what is chosen in them.
import { onBeforeUnmount } from 'vue';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import type { FeatureMenuItem } from '@kuraa-writer/page-kit';
import type { HostApi, TreeFile } from './api.js';
import { fileDialogs, fileOperations, type FileOpsOptions, type MoveElsewhere } from './fileOps.js';
import NewFileDialog from './NewFileDialog.vue';
import RenameDialog from './RenameDialog.vue';
import MoveDialog from './MoveDialog.vue';
import ContextMenu, { type ContextItem } from './ContextMenu.vue';

const props = defineProps<{
  api: HostApi;
  files: TreeFile[];
  /** The files the panes show (0178, 0192), the selected one among them: one is left once none shows it. */
  shown?: string[];
  /** The document types this client opens; offered when creating a file. */
  registry: TypeRegistry;
  /** The workspace is shared with other people's devices: a folder's Permissions… is offered (0066, 0067), and New private file (0687). */
  shared?: boolean;
  /** This person owns the workspace (0110): New private file says nothing first, as it is theirs alone (0687). */
  youOwn?: boolean;
  /** Sealed (0073, step 5): a private file is yours alone, unless the owner reads everything by the workspace's rule. */
  sealed?: { ownerReads: boolean } | null;
  /** What features add to a file's menu (0082), after its own items. */
  featureItems?: (path: string) => ContextItem[];
  /** What the navigation views add to ＋ (0087), after New file and New folder. */
  newItems?: () => FeatureMenuItem[];
  /** Folders' orders, as people arranged them (0093), by folder ('' the top). */
  orders?: Record<string, string[]>;
  /** One pane seen at a time (0343): a file is not offered beside, where it could not be seen. */
  narrow?: boolean;
  /** The host is on this computer and opens its files (`opensFiles`, 0301): shown in the Finder (File Explorer) (0768). */
  reveals?: boolean;
  /** Whether you may make a file in a folder (0508, mayMake.ts): New file and New folder say so where you may not. */
  mayMakeIn?: (folder: string) => Promise<boolean>;
  /** This workspace's name: Move to… calls its top level by it. */
  workspaceName?: string;
  /** The host's other workspaces, which Move to… offers too (0393), and this one's name: none where it has no others. */
  elsewhere?: MoveElsewhere;
  /** The files and folders chosen together in navigation and shown together (0150; a folder's ending in `/`). */
  chosen?: string[] | null;
}>();
const emit = defineEmits<{
  /** Open this file and its Document settings. */
  documentSettings: [path: string];
  /** Open this file to the side of the one open, in another pane (0178). */
  side: [path: string];
  /** A new document was made by New file: it opens with the cursor in its text (0303). */
  created: [path: string];
  /** A file or folder about to be deleted, asked and not yet done: shown gone at once (workspaceTree's removedAtOnce). */
  removing: [path: string];
  /** A new document opened with no file yet (0097): made when there is first something in it. */
  draft: [path: string];
  /** This folder's permissions: who can read it, and who can change it (0066, 0067; a file's are in its settings, 0766). */
  permissions: [path: string];
  /** Images from the computer to add to this folder ('' the top), chosen in the system's dialog (0209). */
  addFiles: [folder: string];
  /** A place to show: made or moved there (its folder opened), or a folder renamed from `from`. */
  reveal: [path: string, from?: string];
}>();

const options: FileOpsOptions = {
  api: () => props.api,
  files: () => props.files,
  shown: () => props.shown,
  registry: () => props.registry,
  shared: () => props.shared,
  youOwn: () => props.youOwn,
  sealed: () => props.sealed,
  featureItems: (path: string) => props.featureItems?.(path) ?? [],
  newItems: () => props.newItems?.() ?? [],
  orders: () => props.orders,
  narrow: () => props.narrow,
  reveals: () => props.reveals,
  mayMakeIn: async (folder: string) => !props.mayMakeIn || (await props.mayMakeIn(folder)),
  workspaceName: () => props.workspaceName,
  elsewhere: () => props.elsewhere,
  chosen: () => props.chosen,
  documentSettings: (p: string) => emit('documentSettings', p),
  side: (p: string) => emit('side', p),
  created: (p: string) => emit('created', p),
  removing: (p: string) => emit('removing', p),
  draft: (p: string) => emit('draft', p),
  permissions: (p: string) => emit('permissions', p),
  addFiles: (folder: string) => emit('addFiles', folder),
  reveal: (p: string, from?: string) => emit('reveal', p, from),
};
const dialogs = fileDialogs(options);
const { menu, creating, renaming, moving, typeChoices, newType, paths, typeOf, folders, foldersIn } = dialogs;
const ops = fileOperations(options, dialogs);
onBeforeUnmount(ops.stop);
const { menuList, menuClosed, made, renamed, movedTo } = ops;
/** A dialog let go of, nothing done. */
const cancel = (dialog: 'creating' | 'renaming' | 'moving') => (dialogs[dialog].value = null);

defineExpose({ create: ops.create, newFolder: ops.newFolder, rename: ops.rename, renameInPlace: ops.renameInPlace, remove: ops.remove, move: ops.move, place: ops.place, sortByName: ops.sortByName, fileMenu: ops.fileMenu, newMenu: ops.newMenu, newMenuOpen: ops.newMenuOpen, undo: ops.undo });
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
    @rename="renamed"
    @cancel="cancel('renaming')"
  />
  <MoveDialog
    v-if="moving"
    :from="moving.from"
    :name="moving.name"
    :folders="folders"
    :workspace="elsewhere?.workspace ?? workspaceName"
    :workspaces="elsewhere?.workspaces"
    :folders-in="elsewhere ? foldersIn : undefined"
    @chosen="movedTo"
    @cancel="cancel('moving')"
  />
</template>
