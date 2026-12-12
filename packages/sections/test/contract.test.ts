// Sections' contract (0685): which file makes its folder a section, and what it says.
import { describe, expect, it } from 'vitest';
import { saysSection, SECTION_TEXT, sectionFileOf, sectionFolderOf } from '../src/contract.js';

describe('a section’s file', () => {
  it('names its folder, never the top level', () => {
    expect(sectionFolderOf('Sociology/.kuraa-section.yml')).toBe('Sociology');
    expect(sectionFolderOf('A/B/.kuraa-section.yml')).toBe('A/B');
    expect(sectionFolderOf('.kuraa-section.yml')).toBeNull();
    expect(sectionFolderOf('Sociology/notes.md')).toBeNull();
    expect(sectionFileOf('Sociology')).toBe('Sociology/.kuraa-section.yml');
  });
  it('makes its folder a section, unless it says otherwise', () => {
    expect(saysSection(SECTION_TEXT)).toBe(true);
    expect(saysSection('')).toBe(true);
    expect(saysSection('section: false\n')).toBe(false);
  });
});
