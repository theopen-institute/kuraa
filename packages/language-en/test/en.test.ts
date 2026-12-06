// Kuraa's own English, a language component built in (0269): its pack the same as the English in the code, and a
// component as any language component is.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { languagePackProblem } from '@kuraa-writer/feature-kit/language';
import { english } from '../src/index.js';
import { englishPack, sourceFiles } from '../src/sources.js';

const ROOT = join(import.meta.dirname, '../../..');

describe('Kuraa’s own English', () => {
  it('is the English in the code: run `pnpm english` after changing a translated table', async () => {
    expect(JSON.parse(readFileSync(join(import.meta.dirname, '../en.json'), 'utf8'))).toEqual(await englishPack(ROOT));
  });

  it('is a language pack like any other, from every translated table', () => {
    expect(languagePackProblem(english.pack)).toBeNull();
    expect(english.id).toBe('language-en');
    expect(sourceFiles(ROOT)).toEqual(expect.arrayContaining(['packages/client/src/strings.ts', 'packages/words/src/strings.ts', 'packages/theme-editor/src/strings.ts']));
    expect(Object.keys(english.pack.messages)).toEqual(expect.arrayContaining(['core', 'words', 'theme-editor']));
  });

  it('says so in its manifest, as a component from elsewhere would', () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as { kuraa: { id: string; languages: string[] } };
    expect(pkg.kuraa).toMatchObject({ id: 'language-en', languages: ['./en.json'] });
  });
});
