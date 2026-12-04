// The theme editor's host half (0212): nothing it does is the host's. It is here so that the host lists the theme
// editor among its components, on by default, where a person may hide it (Settings › Components, You). Its part is in
// ./client: Settings › You › Theme's New theme… and Edit…
import { defineFeature } from '@kuraa/feature-kit/host';
import { S } from './strings.js';

export const themeEditorFeature = defineFeature({
  id: 'theme-editor',
  label: S.label,
  description: S.description,
  onByDefault: true,
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default themeEditorFeature;
