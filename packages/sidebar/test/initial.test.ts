import { describe, expect, it } from 'vitest';
import { workspaceInitial } from '../src/initial.js';

describe("the workspace's tile (0183): its initial", () => {
  it('is the first letter, in capitals', () => {
    expect(workspaceInitial('thesis')).toBe('T');
    expect(workspaceInitial('  Field notes')).toBe('F');
    expect(workspaceInitial('2026 essays')).toBe('2');
  });
  it('passes over a leading mark to the first letter or digit', () => {
    expect(workspaceInitial('_drafts')).toBe('D');
    expect(workspaceInitial('(old) thesis')).toBe('O');
  });
  it('keeps a character as one sees it, in any script', () => {
    expect(workspaceInitial('éloge')).toBe('É');
    expect(workspaceInitial('éloge')).toBe('É');
    expect(workspaceInitial('नमस्ते')).toBe('न');
    expect(workspaceInitial('論文')).toBe('論');
    expect(workspaceInitial('🌊 tides')).toBe('T');
    expect(workspaceInitial('🌊')).toBe('🌊');
  });
  it('is nothing for a name of nothing', () => {
    expect(workspaceInitial('')).toBe('');
    expect(workspaceInitial('   ')).toBe('');
  });
});
