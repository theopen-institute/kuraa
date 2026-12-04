// Choosing files as a person does (0369, step 4): the button pressed, the system's picker answered. The page makes
// its picker as it is asked (the platform's `pick`), so there is no input of the page's own to set files on.
import type { FileChooser, Locator } from '@playwright/test';

/** Press `button` and choose `files` in the picker it opens (a folder's path, for a folder's files). */
export async function chooseFiles(button: Locator, files: Parameters<FileChooser['setFiles']>[0]): Promise<void> {
  const [chooser] = await Promise.all([button.page().waitForEvent('filechooser'), button.click()]);
  await chooser.setFiles(files);
}
