// Kuraa's own English, a language component built in (docs/decisions/0269-languages-as-components.md). Laid out as any
// language component is (its package.json's `kuraa.languages`, a pack beside it), and passed to the host by the
// programs that start one, as @kuraa-writer/features is: the host imports none.
//
// Its pack, en.json, is written from the English in the code (each component's strings.ts: `pnpm english`), and a test
// keeps the two the same. The page needs no pack for English: what it falls back to is that same English, in its code.
// The host offers it so that English is listed as the languages are, and a translator starts from it: a copy, its
// `locale` and `label` changed, each message put in their language.
import type { LanguagePack, NamedLanguagePack } from '@kuraa-writer/feature-kit/language';
import pack from '../en.json' with { type: 'json' };

/** Its id, as a component's. */
export const ENGLISH_ID = 'language-en';

/** Kuraa's own English, as the host is given a language pack. */
export const english: NamedLanguagePack = { id: ENGLISH_ID, pack: pack as LanguagePack };

/** The languages that ship with Kuraa, for the programs that start a host. */
export const standardLanguages: NamedLanguagePack[] = [english];
