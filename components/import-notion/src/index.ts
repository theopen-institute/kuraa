// Notion import (docs/decisions/0194-importing-from-notion.md, 0200): a Notion
// export, as HTML or as Markdown & CSV, made into a folder of the workspace, its
// pages documents, its pages with pages in them folders with their own text,
// its databases document sets, and the links between its pages Kuraa's. A
// component built on Import (0146): its page half says which of what is dropped
// or chosen is a Notion export (./client, SOURCES); this, its host half, plans
// the folder from what is sent (PLANS), which Import writes and adds at once.
// Nothing without Import.
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { PLANS } from '@kuraa-writer/import/contract';
import { exportKind } from './export.js';
import { planNotion } from './plan.js';
import { planMarkdownExport } from './plan-md.js';

export { planNotion, keyFor, columnType, setFile } from './plan.js';
export { planMarkdownExport } from './plan-md.js';
export { splitPage, pageText, readCsv, guessType, cellValue, valueWords } from './md.js';
export { readPage, pageBody, target, withTokens } from './page.js';
export { day, asDays, toldOrder, dateOrders, localeOrder, dateQuestion, DATES_QUESTION, type DateOrder } from './dates.js';
export { notionId, stripId, idInUrl, exportKind, withoutExportRoot } from './export.js';

export const notionImportFeature = defineHost({
  id: 'import-notion',
  contributes: [contribute(PLANS, {
    // Its HTML where it is that (each property's kind said), else its Markdown & CSV (each guessed).
    plan: (input) => (exportKind([...input.files.keys()]) === 'markdown' ? planMarkdownExport(input) : planNotion(input)),
  })],
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default notionImportFeature;
