// Kuraa's own English as a pack, from the English in the code (0269): every component's `strings.ts` that makes its
// words with `messages()`, loaded, and what they registered written out. For `pnpm english`, which writes en.json, and
// the test that keeps en.json the same as the code. Node only: not part of the package's exports.
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourcePack, type LanguagePack } from '@kuraa-writer/feature-kit/language';

/** The repository's tables of words that are translated: each `strings.ts` that makes its words with `messages()`. */
export function sourceFiles(root: string): string[] {
  return globSync('packages/*/src/strings.ts', { cwd: root })
    .map((f) => f.split('\\').join('/'))
    .filter((f) => /\bmessages\(/.test(readFileSync(join(root, f), 'utf8')))
    .sort();
}

/** Kuraa's own English, as a language pack: every translated table's messages, by component and key, in order. */
export async function englishPack(root: string): Promise<LanguagePack> {
  for (const f of sourceFiles(root)) await import(pathToFileURL(join(root, f)).href);
  const { messages } = sourcePack();
  return { locale: 'en', label: 'English', description: 'Kuraa’s own words, built in.', messages };
}
