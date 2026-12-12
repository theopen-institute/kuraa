// The manifests of the features that ship with Kuraa (0403): each package's `kuraa`, read as JSON alone, so that a host
// knows what each of Kuraa's own features requires, uses, provides and may do without loading their code (as it knows
// Kuraa's formats, @kuraa-writer/formats). A component from elsewhere brings its own, read as it is loaded.
import textEditorPackage from '@kuraa-writer/text-editor/package.json' with { type: 'json' };
import sidebarPackage from '@kuraa-writer/sidebar/package.json' with { type: 'json' };
import filesPackage from '@kuraa-writer/files/package.json' with { type: 'json' };
import compilePackage from '@kuraa-writer/compile/package.json' with { type: 'json' };
import compositionPackage from '@kuraa-writer/composition/package.json' with { type: 'json' };
import importPackage from '@kuraa-writer/import/package.json' with { type: 'json' };
import importNotionPackage from '@kuraa-writer/import-notion/package.json' with { type: 'json' };
import importObsidianPackage from '@kuraa-writer/import-obsidian/package.json' with { type: 'json' };
import previewPackage from '@kuraa-writer/preview/package.json' with { type: 'json' };
import searchPackage from '@kuraa-writer/search/package.json' with { type: 'json' };
import quickopenPackage from '@kuraa-writer/quickopen/package.json' with { type: 'json' };
import outlinePackage from '@kuraa-writer/outline/package.json' with { type: 'json' };
import findPackage from '@kuraa-writer/find/package.json' with { type: 'json' };
import historyPackage from '@kuraa-writer/history/package.json' with { type: 'json' };
import publishPackage from '@kuraa-writer/publish/package.json' with { type: 'json' };
import menuBarPackage from '@kuraa-writer/menu-bar/package.json' with { type: 'json' };
import popupMenusPackage from '@kuraa-writer/popup-menus/package.json' with { type: 'json' };
import hapticsPackage from '@kuraa-writer/haptics/package.json' with { type: 'json' };
import notificationsPackage from '@kuraa-writer/notifications/package.json' with { type: 'json' };
import systemSearchPackage from '@kuraa-writer/system-search/package.json' with { type: 'json' };
import wordsPackage from '@kuraa-writer/words/package.json' with { type: 'json' };
import detailsPackage from '@kuraa-writer/details/package.json' with { type: 'json' };
import inspectorPackage from '@kuraa-writer/inspector/package.json' with { type: 'json' };
import corkboardPackage from '@kuraa-writer/corkboard/package.json' with { type: 'json' };
import graphPackage from '@kuraa-writer/graph/package.json' with { type: 'json' };
import shapesPackage from '@kuraa-writer/shapes/package.json' with { type: 'json' };
import setsPackage from '@kuraa-writer/sets/package.json' with { type: 'json' };
import subdocumentsPackage from '@kuraa-writer/subdocuments/package.json' with { type: 'json' };
import templatesPackage from '@kuraa-writer/templates/package.json' with { type: 'json' };
import sectionsPackage from '@kuraa-writer/sections/package.json' with { type: 'json' };
import onetextPackage from '@kuraa-writer/onetext/package.json' with { type: 'json' };
import annotationsPackage from '@kuraa-writer/annotations/package.json' with { type: 'json' };
import commentsPackage from '@kuraa-writer/comments/package.json' with { type: 'json' };
import codingPackage from '@kuraa-writer/coding/package.json' with { type: 'json' };
import khaaniPackage from '@kuraa-writer/khaani/package.json' with { type: 'json' };
import codePackage from '@kuraa-writer/code/package.json' with { type: 'json' };
import referencesPackage from '@kuraa-writer/references/package.json' with { type: 'json' };
import libraryPackage from '@kuraa-writer/library/package.json' with { type: 'json' };
import linksPackage from '@kuraa-writer/links/package.json' with { type: 'json' };
import devicesPackage from '@kuraa-writer/devices/package.json' with { type: 'json' };
import themeEditorPackage from '@kuraa-writer/theme-editor/package.json' with { type: 'json' };
import readAloudPackage from '@kuraa-writer/read-aloud/package.json' with { type: 'json' };
import coverPackage from '@kuraa-writer/cover/package.json' with { type: 'json' };
import syncGitPackage from '@kuraa-writer/sync-git/package.json' with { type: 'json' };
/**
 * The manifests (each package's `kuraa`, 0403), in the list's order: what each brings, requires, uses, provides and may
 * do, for the host to read as it reads any component's, and to give each feature only what its manifest names.
 */
export const standardManifests: readonly { readonly id: string }[] = [textEditorPackage.kuraa, sidebarPackage.kuraa, filesPackage.kuraa, compositionPackage.kuraa, importPackage.kuraa, importNotionPackage.kuraa, importObsidianPackage.kuraa, compilePackage.kuraa, previewPackage.kuraa, searchPackage.kuraa, quickopenPackage.kuraa, outlinePackage.kuraa, findPackage.kuraa, historyPackage.kuraa, publishPackage.kuraa, menuBarPackage.kuraa, popupMenusPackage.kuraa, hapticsPackage.kuraa, notificationsPackage.kuraa, systemSearchPackage.kuraa, wordsPackage.kuraa, detailsPackage.kuraa, inspectorPackage.kuraa, corkboardPackage.kuraa, graphPackage.kuraa, setsPackage.kuraa, sectionsPackage.kuraa, shapesPackage.kuraa, subdocumentsPackage.kuraa, templatesPackage.kuraa, onetextPackage.kuraa, annotationsPackage.kuraa, commentsPackage.kuraa, codingPackage.kuraa, khaaniPackage.kuraa, codePackage.kuraa, referencesPackage.kuraa, libraryPackage.kuraa, linksPackage.kuraa, devicesPackage.kuraa, themeEditorPackage.kuraa, readAloudPackage.kuraa, coverPackage.kuraa, syncGitPackage.kuraa];
