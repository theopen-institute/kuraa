// The manifests of the features that ship with Kuraa (0403): each package's `kuraa`, read as JSON alone, so that a host
// knows what each of Kuraa's own features requires, uses, provides and may do without loading their code (as it knows
// Kuraa's formats, @kuraa/formats). A component from elsewhere brings its own, read as it is loaded.
import sidebarPackage from '@kuraa/sidebar/package.json' with { type: 'json' };
import filesPackage from '@kuraa/files/package.json' with { type: 'json' };
import compilePackage from '@kuraa/compile/package.json' with { type: 'json' };
import compositionPackage from '@kuraa/composition/package.json' with { type: 'json' };
import importPackage from '@kuraa/import/package.json' with { type: 'json' };
import importNotionPackage from '@kuraa/import-notion/package.json' with { type: 'json' };
import importObsidianPackage from '@kuraa/import-obsidian/package.json' with { type: 'json' };
import previewPackage from '@kuraa/preview/package.json' with { type: 'json' };
import searchPackage from '@kuraa/search/package.json' with { type: 'json' };
import quickopenPackage from '@kuraa/quickopen/package.json' with { type: 'json' };
import outlinePackage from '@kuraa/outline/package.json' with { type: 'json' };
import findPackage from '@kuraa/find/package.json' with { type: 'json' };
import historyPackage from '@kuraa/history/package.json' with { type: 'json' };
import publishPackage from '@kuraa/publish/package.json' with { type: 'json' };
import menuBarPackage from '@kuraa/menu-bar/package.json' with { type: 'json' };
import popupMenusPackage from '@kuraa/popup-menus/package.json' with { type: 'json' };
import hapticsPackage from '@kuraa/haptics/package.json' with { type: 'json' };
import notificationsPackage from '@kuraa/notifications/package.json' with { type: 'json' };
import wordsPackage from '@kuraa/words/package.json' with { type: 'json' };
import detailsPackage from '@kuraa/details/package.json' with { type: 'json' };
import inspectorPackage from '@kuraa/inspector/package.json' with { type: 'json' };
import corkboardPackage from '@kuraa/corkboard/package.json' with { type: 'json' };
import setsPackage from '@kuraa/sets/package.json' with { type: 'json' };
import subdocumentsPackage from '@kuraa/subdocuments/package.json' with { type: 'json' };
import templatesPackage from '@kuraa/templates/package.json' with { type: 'json' };
import onetextPackage from '@kuraa/onetext/package.json' with { type: 'json' };
import annotationsPackage from '@kuraa/annotations/package.json' with { type: 'json' };
import commentsPackage from '@kuraa/comments/package.json' with { type: 'json' };
import codingPackage from '@kuraa/coding/package.json' with { type: 'json' };
import codePackage from '@kuraa/code/package.json' with { type: 'json' };
import libraryPackage from '@kuraa/library/package.json' with { type: 'json' };
import linksPackage from '@kuraa/links/package.json' with { type: 'json' };
import devicesPackage from '@kuraa/devices/package.json' with { type: 'json' };
import themeEditorPackage from '@kuraa/theme-editor/package.json' with { type: 'json' };
import readAloudPackage from '@kuraa/read-aloud/package.json' with { type: 'json' };
import coverPackage from '@kuraa/cover/package.json' with { type: 'json' };
import syncGitPackage from '@kuraa/sync-git/package.json' with { type: 'json' };
/**
 * The manifests (each package's `kuraa`, 0403), in the list's order: what each brings, requires, uses, provides and may
 * do, for the host to read as it reads any component's, and to give each feature only what its manifest names.
 */
export const standardManifests: readonly { readonly id: string }[] = [sidebarPackage.kuraa, filesPackage.kuraa, compilePackage.kuraa, compositionPackage.kuraa, importPackage.kuraa, importNotionPackage.kuraa, importObsidianPackage.kuraa, previewPackage.kuraa, searchPackage.kuraa, quickopenPackage.kuraa, outlinePackage.kuraa, findPackage.kuraa, historyPackage.kuraa, publishPackage.kuraa, menuBarPackage.kuraa, popupMenusPackage.kuraa, hapticsPackage.kuraa, notificationsPackage.kuraa, wordsPackage.kuraa, detailsPackage.kuraa, inspectorPackage.kuraa, corkboardPackage.kuraa, setsPackage.kuraa, subdocumentsPackage.kuraa, templatesPackage.kuraa, onetextPackage.kuraa, annotationsPackage.kuraa, commentsPackage.kuraa, codingPackage.kuraa, codePackage.kuraa, libraryPackage.kuraa, linksPackage.kuraa, devicesPackage.kuraa, themeEditorPackage.kuraa, readAloudPackage.kuraa, coverPackage.kuraa, syncGitPackage.kuraa];
