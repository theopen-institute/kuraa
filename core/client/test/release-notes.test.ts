// An update's release notes as the app shows them (releaseNotes.ts, 0262): Markdown from latest.json, which is not
// signed, made HTML safe to put in a page.
import { describe, expect, it } from 'vitest';
import { NOTES_MAX, releaseNotesHtml } from '../src/releaseNotes.js';

describe('release notes shown in the app', () => {
  it('shows the Markdown pnpm release had written: headings, lists, emphasis, code and https links', () => {
    const html = releaseNotesHtml('## Update every device\n\n**Devices on 0.19** don’t see each other.\n\n- Kept in the [menu bar](https://example.org/0244)\n- `KURAA_GIT`\n');
    expect(html).toContain('<h2>Update every device</h2>');
    expect(html).toContain('<strong>Devices on 0.19</strong>');
    expect(html).toContain('<li>Kept in the <a href="https://example.org/0244">menu bar</a></li>');
    expect(html).toContain('<code>KURAA_GIT</code>');
  });

  it('shows HTML of their own as text, an image as its description, and makes links of https addresses alone', () => {
    const html = releaseNotesHtml('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n![a picture](https://example.org/p.png)\n\n[js](javascript:alert(1)) [plain](http://example.org) [file](file:///etc/passwd)\n');
    expect(html).not.toMatch(/<script|<img|href="(javascript|http:|file)/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<p>a picture</p>');
    expect(html).not.toContain('<a ');
  });

  it('shows at most so much of them', () => {
    expect(releaseNotesHtml('a'.repeat(NOTES_MAX + 500)).length).toBeLessThan(NOTES_MAX + 50);
  });
});
