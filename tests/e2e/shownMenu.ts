// A file shown as it is (a PDF, a book), its passage selected right-clicked (0794): its menu, with what the view does
// (Copy) and what features do with the passage (Highlight, Comment, Quote, Code, Read Aloud).
import { expect, type Frame, type Page } from '@playwright/test';

/**
 * Right-click the passage selected, where it is, as a person would: in the page, or in a book's chapter's frame (its
 * place added), in the middle of its widest box, not at its edge. A menu open before is closed first.
 */
export async function rightClickSelection(page: Page, frame?: Frame): Promise<void> {
  if (await page.getByTestId('context-menu').isVisible()) await page.keyboard.press('Escape');
  const f = frame ?? page.mainFrame();
  const at = await f.evaluate(() => {
    const s = document.getSelection();
    // The middle of its widest box, well within it: WebKit gives an empty box first where the passage starts at the end
    // of a text (a word highlighted by find starts a text of its own), and the next may be a space; a right-click at the
    // passage's edge is outside it, so that WebKit selects the word under it instead (or nothing, on a space).
    const boxes = s && s.rangeCount ? [...s.getRangeAt(0).getClientRects()].filter((r) => r.width >= 2 && r.height > 0) : [];
    const b = boxes.reduce<DOMRect | null>((w, r) => (!w || r.width > w.width ? r : w), null);
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
  });
  if (!at) throw new Error('nothing is selected to right-click');
  const off = frame ? await (await frame.frameElement()).boundingBox() : null;
  await page.mouse.click(at.x + (off?.x ?? 0), at.y + (off?.y ?? 0), { button: 'right' });
}

/** The passage selected right-clicked, and the file's menu then open. */
export async function menuOnSelection(page: Page, frame?: Frame): Promise<void> {
  await rightClickSelection(page, frame);
  await expect(page.getByTestId('context-menu')).toBeVisible();
}
