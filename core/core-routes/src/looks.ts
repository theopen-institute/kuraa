// How the app looks and speaks, as the host's owner added to it (0831 R10e): themes (0196, step 4) and the fonts they
// bring (0212, step 3), styles (0212, step 4) and language packs (0269), each person choosing among them. The host's
// http.ts answers them (its featureRoutes), the page's hostApi.ts asks them.
import type { NamedStyle, NamedTheme } from '@kuraa-writer/theme-kit';
import type { LanguagePack } from '@kuraa-writer/language-kit';
import { BYTES, coreRoute, wire } from './route.js';

/** A language pack the host offers (0269), by language: Kuraa's own English, and those its owner added. */
export interface OfferedLanguage {
  /** The component that brings it: `language-en` for Kuraa's own English. */
  id: string;
  locale: string;
  label: string;
  description?: string;
}

/** A theme's, a style's or a language pack's id in a path. */
const ID = '[a-z0-9.-]{1,90}';

export const THEMES = {
  /** The themes the host's owner added, for each person to choose from: data only, checked. */
  list: coreRoute({ method: 'GET', path: '/api/themes', reply: wire<{ themes: NamedTheme[] }>() }),
  /** A font one of them brings, by its place in its `fontFiles`: its bytes, read and checked as the host started. */
  font: coreRoute({ method: 'GET', path: '/api/themes/:id/fonts/:n', params: { id: ID, n: '\\d{1,2}' }, reply: BYTES }),
} as const;

export const STYLES = {
  /** The styles the host's owner added: CSS, full access, shown only to those who choose one. */
  list: coreRoute({ method: 'GET', path: '/api/styles', reply: wire<{ styles: NamedStyle[] }>() }),
  /** A style's CSS. */
  css: coreRoute({ method: 'GET', path: '/api/styles/:id', params: { id: ID }, reply: BYTES }),
} as const;

export const LANGUAGES = {
  /** The language packs the host offers, by language. */
  list: coreRoute({ method: 'GET', path: '/api/languages', reply: wire<{ languages: OfferedLanguage[] }>() }),
  /** One of them, whole: its messages, checked again by the page as it uses them. */
  pack: coreRoute({ method: 'GET', path: '/api/languages/:id/:locale', params: { id: ID, locale: '[A-Za-z0-9-]{1,35}' }, reply: wire<LanguagePack>() }),
} as const;
