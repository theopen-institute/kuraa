// An Office file as kept when it is added (0683): its theme's system colours made the colours they stand for.
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fixedColours, keptOffice } from '../src/kept.js';
import { officeFile } from '../src/index.js';

const THEME = '<a:theme><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2></a:clrScheme></a:theme>';
const docx = (theme: string) => zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': strToU8('<w:document/>'), 'word/theme/theme1.xml': strToU8(theme) });

describe('an Office file kept as it is added (0683)', () => {
  it('makes the theme’s system colours the colours they stand for, the rest as it was', () => {
    expect(fixedColours(THEME)).toBe('<a:theme><a:clrScheme name="Office"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2></a:clrScheme></a:theme>');
    // With what changes it kept, and with no last colour said: what it stands for.
    expect(fixedColours('<a:sysClr val="windowText" lastClr="1f1f1f"><a:lumMod val="50000"/></a:sysClr>')).toBe('<a:srgbClr val="1F1F1F"><a:lumMod val="50000"/></a:srgbClr>');
    expect(fixedColours('<a:sysClr val="window"/>')).toBe('<a:srgbClr val="FFFFFF"/>');
    // One it cannot tell: left.
    expect(fixedColours('<a:sysClr val="highlight"/>')).toBe('<a:sysClr val="highlight"/>');
  });

  it('rewrites only a file with system colours, its other parts as they were; none, or not a zip, kept as given', async () => {
    const kept = await officeFile.kept!(docx(THEME));
    expect(kept).not.toBeNull();
    const parts = unzipSync(kept!);
    expect(Object.keys(parts)[0]).toBe('[Content_Types].xml');
    expect(strFromU8(parts['word/theme/theme1.xml']!)).not.toContain('sysClr');
    expect(strFromU8(parts['word/document.xml']!)).toBe('<w:document/>');
    // Kept again: nothing to change.
    expect(await officeFile.kept!(kept!)).toBeNull();
    expect(keptOffice(strToU8('not a zip'))).toBeNull();
  });
});
